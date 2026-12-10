import json

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from fastapi.concurrency import run_in_threadpool
from pydantic import ValidationError

from schemas.chat import (
    ConversationsListEvent,
    HistoryRequestEvent,
    ReadReceiptEvent,
    SendMessageEvent,
    TypingEvent,
)
from services import chat_service
from services.chat_service import ChatServiceError
from services.ws_manager import ws_manager


router = APIRouter(prefix="/api/v1", tags=["chat"])


# Read the JWT token from the WebSocket query parameter or Bearer authorization header.
def extract_ws_token(websocket: WebSocket) -> str | None:
    query_token = websocket.query_params.get("token")
    if query_token:
        return query_token.strip()

    auth_header = websocket.headers.get("authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return None


# Send a structured JSON error message back to the connected WebSocket client.
async def send_ws_error(websocket: WebSocket, detail: str) -> None:
    await websocket.send_json({"type": "error", "detail": detail})


# Save an outgoing chat message, send an acknowledgement, and deliver it in real time.
async def process_message_send(
    websocket: WebSocket,
    user_id: int,
    raw_data: dict,
) -> None:
    event = SendMessageEvent.model_validate(raw_data)
    result = await run_in_threadpool(
        chat_service.handle_send_message,
        websocket.app,
        user_id,
        event,
    )

    await websocket.send_json(
        {
            "type": "message.ack",
            "conversation_id": result["conversation_id"],
            "message_id": result["message"]["message_id"],
            "sent_at": result["message"]["sent_at"],
            "client_msg_id": result["client_msg_id"],
        }
    )

    delivered = await ws_manager.send_to_user(
        result["recipient_id"],
        {
            "type": "message.new",
            "message": result["message"],
        },
    )
    if delivered:
        await run_in_threadpool(
            chat_service.record_delivery,
            websocket.app,
            result["message"]["message_id"],
        )
    else:
        await run_in_threadpool(
            chat_service.record_offline_notification,
            websocket.app,
            result["recipient_id"],
            result["conversation_id"],
            result["message"]["body"],
        )


# Mark messages as read in the database and notify the other participant in real time.
async def process_message_read(
    websocket: WebSocket,
    user_id: int,
    raw_data: dict,
) -> None:
    event = ReadReceiptEvent.model_validate(raw_data)
    result = await run_in_threadpool(
        chat_service.handle_mark_read,
        websocket.app,
        user_id,
        event,
    )

    await websocket.send_json(
        {
            "type": "message.read.ack",
            "conversation_id": result["conversation_id"],
            "up_to_message_id": result["up_to_message_id"],
            "updated_count": result["updated_count"],
        }
    )

    await ws_manager.send_to_user(
        result["other_user_id"],
        {
            "type": "message.read",
            "conversation_id": result["conversation_id"],
            "up_to_message_id": result["up_to_message_id"],
            "read_by": result["read_by"],
            "read_at": result["read_at"],
        },
    )


# Forward a live typing indicator to the other participant in the conversation.
async def process_typing(
    websocket: WebSocket,
    user_id: int,
    raw_data: dict,
) -> None:
    event = TypingEvent.model_validate(raw_data)
    other_user_id = await run_in_threadpool(
        chat_service.handle_typing,
        websocket.app,
        user_id,
        event,
    )
    await ws_manager.send_to_user(
        other_user_id,
        {
            "type": "typing",
            "conversation_id": event.conversation_id,
            "sender_id": user_id,
        },
    )


# Fetch saved messages for a conversation and return them to the requesting client.
async def process_message_history(
    websocket: WebSocket,
    user_id: int,
    raw_data: dict,
) -> None:
    event = HistoryRequestEvent.model_validate(raw_data)
    payload = await run_in_threadpool(
        chat_service.handle_get_history,
        websocket.app,
        user_id,
        event,
    )
    await websocket.send_json(payload)


# Fetch the current user's conversations and unread counts over the WebSocket.
async def process_conversations_list(
    websocket: WebSocket,
    user_id: int,
    raw_data: dict,
) -> None:
    ConversationsListEvent.model_validate(raw_data)
    payload = await run_in_threadpool(
        chat_service.handle_list_conversations,
        websocket.app,
        user_id,
    )
    await websocket.send_json(payload)


EVENT_HANDLERS = {
    "message.send": process_message_send,
    "message.read": process_message_read,
    "typing": process_typing,
    "message.history": process_message_history,
    "conversations.list": process_conversations_list,
}


# Validate the event type and run the matching chat event handler safely.
async def dispatch_ws_event(
    websocket: WebSocket,
    user_id: int,
    raw_data: object,
) -> None:
    if not isinstance(raw_data, dict):
        await send_ws_error(websocket, "Payload must be a JSON object.")
        return

    event_type = raw_data.get("type")
    handler = EVENT_HANDLERS.get(event_type) if isinstance(event_type, str) else None
    if handler is None:
        await send_ws_error(websocket, "Unsupported event type.")
        return

    try:
        await handler(websocket, user_id, raw_data)
    except ValidationError as exc:
        first_error = exc.errors()[0]["msg"] if exc.errors() else "Invalid event payload."
        await send_ws_error(websocket, first_error)
    except ChatServiceError as exc:
        await send_ws_error(websocket, str(exc))


# Handle WebSocket authentication, connection lifecycle, and real-time chat messages.
@router.websocket("/ws")
async def websocket_chat_endpoint(websocket: WebSocket) -> None:
    token = extract_ws_token(websocket)
    user_id = await run_in_threadpool(
        chat_service.authenticate_websocket_token,
        websocket.app,
        token,
    )
    if user_id is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await ws_manager.connect(user_id, websocket)
    try:
        await websocket.send_json({"type": "connected", "user_id": user_id})
        while True:
            raw_text = await websocket.receive_text()
            try:
                raw_data = json.loads(raw_text)
            except json.JSONDecodeError:
                await send_ws_error(websocket, "Invalid JSON payload.")
                continue
            await dispatch_ws_event(websocket, user_id, raw_data)
    except WebSocketDisconnect:
        pass
    finally:
        ws_manager.disconnect(user_id, websocket)

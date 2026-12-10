from contextlib import contextmanager
from datetime import datetime, timezone

import jwt
from sqlalchemy.orm import Session

from Models.Conversation import Conversation
from Models.Message import Message
from Models.User import User
from core.security import decode_access_token, is_allowed_university_email
from db.database import get_db
from repositories import chat_repo
from schemas.chat import (
    ConversationSummary,
    HistoryRequestEvent,
    MessageData,
    ReadReceiptEvent,
    SendMessageEvent,
    TypingEvent,
)


class ChatServiceError(Exception):
    pass


# Open a short-lived database session using get_db or its active test override.
def open_db_session(app):
    db_provider = app.dependency_overrides.get(get_db, get_db)
    return contextmanager(db_provider)()


# Return the current UTC time without timezone info for SQL Server DATETIME2 columns.
def utcnow_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


# Convert a database datetime into an ISO-8601 UTC string ending with Z.
def format_utc_timestamp(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


# Check that a user exists, is active, has a verified email, and uses the university domain.
def is_user_eligible_for_chat(user: User | None) -> bool:
    if user is None:
        return False
    if not user.is_active:
        return False
    if not user.is_email_verified:
        return False
    return is_allowed_university_email(user.email)


# Check whether two users are allowed to start a chat conversation together.
def can_start_conversation(db: Session, sender_id: int, recipient_id: int) -> bool:
    if sender_id == recipient_id:
        return False
    sender = chat_repo.get_user_by_id(db, sender_id)
    recipient = chat_repo.get_user_by_id(db, recipient_id)
    return is_user_eligible_for_chat(sender) and is_user_eligible_for_chat(recipient)


# Validate a WebSocket JWT access token and return the user ID if allowed to connect.
def authenticate_websocket_token(app, token: str | None) -> int | None:
    if not token:
        return None
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None

    with open_db_session(app) as db:
        user = chat_repo.get_user_by_id(db, user_id)
        if not is_user_eligible_for_chat(user):
            return None
        return user.user_id


# Verify the user belongs to the conversation and return the thread plus the other user ID.
def get_authorized_conversation(
    db: Session,
    conversation_id: int,
    user_id: int,
) -> tuple[Conversation, int]:
    conversation = chat_repo.get_conversation_by_id(db, conversation_id)
    if conversation is None:
        raise ChatServiceError("Conversation not found.")
    if user_id == conversation.user_low_id:
        return conversation, conversation.user_high_id
    if user_id == conversation.user_high_id:
        return conversation, conversation.user_low_id
    raise ChatServiceError("You are not a participant in this conversation.")


# Find or create the target conversation for an outgoing chat message.
def resolve_conversation_for_send(
    db: Session,
    sender_id: int,
    event: SendMessageEvent,
) -> tuple[Conversation, int]:
    if event.conversation_id is not None:
        conversation, other_user_id = get_authorized_conversation(
            db,
            event.conversation_id,
            sender_id,
        )
        if event.recipient_id is not None and event.recipient_id != other_user_id:
            raise ChatServiceError("Recipient does not match this conversation.")
        return conversation, other_user_id

    recipient_id = event.recipient_id
    if recipient_id is None or recipient_id == sender_id:
        raise ChatServiceError("You cannot send messages to yourself.")
    if not can_start_conversation(db, sender_id, recipient_id):
        raise ChatServiceError("Recipient is not available for chat.")

    low_id = min(sender_id, recipient_id)
    high_id = max(sender_id, recipient_id)
    existing = chat_repo.get_conversation_by_pair(db, low_id, high_id)
    if existing is not None:
        return existing, recipient_id

    if event.ride_id is not None and chat_repo.get_ride_by_id(db, event.ride_id) is None:
        raise ChatServiceError("Ride not found.")

    conversation = chat_repo.create_conversation(db, low_id, high_id, event.ride_id)
    return conversation, recipient_id


# Convert a Message ORM model into a plain JSON-ready dictionary.
def serialize_message(message: Message) -> dict:
    return MessageData(
        message_id=message.message_id,
        conversation_id=message.conversation_id,
        sender_id=message.sender_id,
        body=message.body,
        sent_at=format_utc_timestamp(message.sent_at) or "",
        delivered_at=format_utc_timestamp(message.delivered_at),
        read_at=format_utc_timestamp(message.read_at),
    ).model_dump()


# Save a new chat message to the database and return delivery metadata.
def handle_send_message(app, sender_id: int, event: SendMessageEvent) -> dict:
    with open_db_session(app) as db:
        conversation, recipient_id = resolve_conversation_for_send(db, sender_id, event)
        message = chat_repo.create_message(
            db,
            conversation=conversation,
            sender_id=sender_id,
            body=event.body,
            sent_at=utcnow_naive(),
        )
        return {
            "recipient_id": recipient_id,
            "conversation_id": conversation.conversation_id,
            "message": serialize_message(message),
            "client_msg_id": event.client_msg_id,
        }


# Save the delivery timestamp after pushing a message to an online recipient's socket.
def record_delivery(app, message_id: int) -> None:
    with open_db_session(app) as db:
        chat_repo.mark_message_delivered(db, message_id, utcnow_naive())


# Store a NewMessage notification when the recipient is offline at send time.
def record_offline_notification(
    app,
    recipient_id: int,
    conversation_id: int,
    body: str,
) -> None:
    with open_db_session(app) as db:
        chat_repo.create_new_message_notification(db, recipient_id, conversation_id, body)


# Mark unread messages as read in the database and return data for the read receipt event.
def handle_mark_read(app, reader_id: int, event: ReadReceiptEvent) -> dict:
    with open_db_session(app) as db:
        conversation, other_user_id = get_authorized_conversation(
            db,
            event.conversation_id,
            reader_id,
        )
        read_at = utcnow_naive()
        updated_count = chat_repo.mark_messages_read(
            db,
            conversation_id=conversation.conversation_id,
            reader_id=reader_id,
            up_to_message_id=event.up_to_message_id,
            read_at=read_at,
        )
        return {
            "other_user_id": other_user_id,
            "conversation_id": conversation.conversation_id,
            "up_to_message_id": event.up_to_message_id,
            "read_by": reader_id,
            "read_at": format_utc_timestamp(read_at),
            "updated_count": updated_count,
        }


# Verify conversation membership for a typing indicator and return the recipient user ID.
def handle_typing(app, sender_id: int, event: TypingEvent) -> int:
    with open_db_session(app) as db:
        _, other_user_id = get_authorized_conversation(
            db,
            event.conversation_id,
            sender_id,
        )
        return other_user_id


# Load persisted messages in a conversation for an authorized participant.
def handle_get_history(app, user_id: int, event: HistoryRequestEvent) -> dict:
    with open_db_session(app) as db:
        conversation, _ = get_authorized_conversation(
            db,
            event.conversation_id,
            user_id,
        )
        rows = chat_repo.get_conversation_messages(
            db,
            conversation_id=conversation.conversation_id,
            before_id=event.before_id,
            after_id=event.after_id,
            limit=event.limit,
        )
        return {
            "type": "message.history",
            "conversation_id": conversation.conversation_id,
            "messages": [serialize_message(row) for row in rows],
        }


# Load all conversations and unread message counts for the authenticated user.
def handle_list_conversations(app, user_id: int) -> dict:
    with open_db_session(app) as db:
        rows = chat_repo.list_user_conversations(db, user_id)
        conversations = [
            ConversationSummary(
                conversation_id=row["conversation_id"],
                other_user_id=row["other_user_id"],
                other_user_name=row["other_user_name"],
                ride_id=row["ride_id"],
                last_message_at=format_utc_timestamp(row["last_message_at"]),
                unread_count=row["unread_count"],
            ).model_dump()
            for row in rows
        ]
        return {
            "type": "conversations.list",
            "conversations": conversations,
        }

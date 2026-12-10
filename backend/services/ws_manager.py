from fastapi import WebSocket


class ConnectionManager:
    # Set up an empty dictionary to track open WebSocket connections for each user.
    def __init__(self) -> None:
        self.active_connections: dict[int, set[WebSocket]] = {}

    # Accept an incoming WebSocket connection and store it under the user's ID.
    async def connect(self, user_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)

    # Remove a closed WebSocket connection and clean up the user entry if no tabs remain.
    def disconnect(self, user_id: int, websocket: WebSocket) -> None:
        sockets = self.active_connections.get(user_id)
        if not sockets:
            return
        sockets.discard(websocket)
        if not sockets:
            self.active_connections.pop(user_id, None)

    # Return True if the user currently has at least one active WebSocket connection.
    def is_online(self, user_id: int) -> bool:
        return bool(self.active_connections.get(user_id))

    # Send a JSON payload to every active WebSocket belonging to user_id and report delivery.
    async def send_to_user(self, user_id: int, payload: dict) -> bool:
        sockets = list(self.active_connections.get(user_id, set()))
        if not sockets:
            return False

        delivered = False
        for socket in sockets:
            try:
                await socket.send_json(payload)
                delivered = True
            except Exception:
                self.disconnect(user_id, socket)
        return delivered


ws_manager = ConnectionManager()

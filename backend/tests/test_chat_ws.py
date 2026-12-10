import os

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

import Models  # noqa: F401
from Models.Conversation import Conversation
from Models.Message import Message
from Models.Notification import Notification
from Models.University import University
from Models.User import User
from Models.UserProfile import UserProfile
from core.limiter import limiter
from core.security import create_access_token
from db.database import Base, get_db
from main import app


# Provision a clean SQL Server test database for WebSocket chat integration tests.
@pytest.fixture(scope="module")
def chat_session_factory():
    test_db_url_raw = os.getenv("TEST_DATABASE_URL")
    if test_db_url_raw:
        test_url = make_url(test_db_url_raw)
    else:
        base_url = make_url(os.getenv("DATABASE_URL", ""))
        master_engine = create_engine(
            base_url.set(database="master"),
            isolation_level="AUTOCOMMIT",
        )
        with master_engine.connect() as connection:
            connection.execute(
                text("IF DB_ID('CampusLift_Test') IS NULL CREATE DATABASE CampusLift_Test;")
            )
        master_engine.dispose()
        test_url = base_url.set(database="CampusLift_Test")

    engine = create_engine(test_url, pool_pre_ping=True)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)

    session_factory = sessionmaker(
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
        bind=engine,
    )
    yield session_factory

    Base.metadata.drop_all(engine)
    engine.dispose()


# Seed three verified users and one unverified user for chat WebSocket tests.
@pytest.fixture(scope="module")
def seeded_chat_users(chat_session_factory):
    session: Session = chat_session_factory()
    try:
        university = University(
            name="COMSATS University Islamabad, Lahore Campus",
            short_name="CUI Lahore",
            email_domain="cuilahore.edu.pk",
            city="Lahore",
            is_active=True,
        )
        session.add(university)
        session.flush()

        alice = User(
            university_id=university.university_id,
            email="alice_chat@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        bob = User(
            university_id=university.university_id,
            email="bob_chat@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        charlie = User(
            university_id=university.university_id,
            email="charlie_chat@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        unverified = User(
            university_id=university.university_id,
            email="unverified_chat@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=False,
        )
        session.add_all([alice, bob, charlie, unverified])
        session.flush()

        session.add_all(
            [
                UserProfile(user_id=alice.user_id, full_name="Alice Chat", can_drive=True),
                UserProfile(user_id=bob.user_id, full_name="Bob Chat", can_drive=False),
                UserProfile(user_id=charlie.user_id, full_name="Charlie Chat", can_drive=False),
                UserProfile(user_id=unverified.user_id, full_name="Unverified Chat", can_drive=False),
            ]
        )
        session.commit()
        session.expunge_all()
        return {
            "alice": alice,
            "bob": bob,
            "charlie": charlie,
            "unverified": unverified,
        }
    finally:
        session.close()


_active_session_factory = None


# Yield one test database session from the active test session factory and close it when done.
def override_get_db():
    db = _active_session_factory()
    try:
        yield db
    finally:
        db.close()


# Build a FastAPI TestClient wired to the SQL Server test session factory.
@pytest.fixture()
def chat_client(chat_session_factory):
    global _active_session_factory
    _active_session_factory = chat_session_factory
    limiter.enabled = False
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
    limiter.enabled = True
    _active_session_factory = None


# Create a valid JWT access token for a seeded User object.
def make_token_for_user(user: User) -> str:
    return create_access_token(
        user_id=user.user_id,
        role=user.role,
        can_drive=False,
        email=user.email,
    )


# Verify that missing, invalid, or unverified WebSocket tokens are rejected.
def test_websocket_rejects_invalid_and_unverified_tokens(chat_client, seeded_chat_users):
    with pytest.raises(Exception):
        with chat_client.websocket_connect("/api/v1/ws"):
            pass

    with pytest.raises(Exception):
        with chat_client.websocket_connect("/api/v1/ws?token=not-a-valid-jwt"):
            pass

    unverified_token = make_token_for_user(seeded_chat_users["unverified"])
    with pytest.raises(Exception):
        with chat_client.websocket_connect(f"/api/v1/ws?token={unverified_token}"):
            pass


# Verify real-time sending, receiving, database persistence, read receipts, and history.
def test_realtime_send_receive_persist_read_and_history(
    chat_client,
    chat_session_factory,
    seeded_chat_users,
):
    alice = seeded_chat_users["alice"]
    bob = seeded_chat_users["bob"]
    alice_token = make_token_for_user(alice)
    bob_token = make_token_for_user(bob)

    with (
        chat_client.websocket_connect(f"/api/v1/ws?token={alice_token}") as ws_alice,
        chat_client.websocket_connect(
            "/api/v1/ws",
            headers={"Authorization": f"Bearer {bob_token}"},
        ) as ws_bob,
    ):
        assert ws_alice.receive_json() == {"type": "connected", "user_id": alice.user_id}
        assert ws_bob.receive_json() == {"type": "connected", "user_id": bob.user_id}

        ws_alice.send_json(
            {
                "type": "message.send",
                "recipient_id": bob.user_id,
                "body": "  Salam, waiting at gate!  ",
                "client_msg_id": "msg-1",
            }
        )

        ack = ws_alice.receive_json()
        assert ack["type"] == "message.ack"
        assert ack["client_msg_id"] == "msg-1"
        conv_id = ack["conversation_id"]
        first_msg_id = ack["message_id"]

        pushed = ws_bob.receive_json()
        assert pushed["type"] == "message.new"
        assert pushed["message"]["message_id"] == first_msg_id
        assert pushed["message"]["conversation_id"] == conv_id
        assert pushed["message"]["sender_id"] == alice.user_id
        assert pushed["message"]["body"] == "Salam, waiting at gate!"

        ws_alice.send_json({"type": "typing", "conversation_id": conv_id})
        typing_event = ws_bob.receive_json()
        assert typing_event == {
            "type": "typing",
            "conversation_id": conv_id,
            "sender_id": alice.user_id,
        }

        ws_bob.send_json(
            {
                "type": "message.read",
                "conversation_id": conv_id,
                "up_to_message_id": first_msg_id,
            }
        )
        read_ack = ws_bob.receive_json()
        assert read_ack["type"] == "message.read.ack"
        assert read_ack["updated_count"] == 1

        read_push = ws_alice.receive_json()
        assert read_push["type"] == "message.read"
        assert read_push["conversation_id"] == conv_id
        assert read_push["up_to_message_id"] == first_msg_id
        assert read_push["read_by"] == bob.user_id

    db: Session = chat_session_factory()
    try:
        conv = db.query(Conversation).filter(Conversation.conversation_id == conv_id).first()
        assert conv is not None
        assert conv.user_low_id == min(alice.user_id, bob.user_id)
        assert conv.user_high_id == max(alice.user_id, bob.user_id)
        assert conv.last_message_at is not None

        msg = db.query(Message).filter(Message.message_id == first_msg_id).first()
        assert msg is not None
        assert msg.body == "Salam, waiting at gate!"
        assert msg.sent_at is not None
        assert msg.delivered_at is not None
        assert msg.read_at is not None
    finally:
        db.close()

    with chat_client.websocket_connect(f"/api/v1/ws?token={alice_token}") as ws_alice_only:
        ws_alice_only.receive_json()
        ws_alice_only.send_json(
            {
                "type": "message.send",
                "conversation_id": conv_id,
                "body": "Are you on the way?",
            }
        )
        offline_ack = ws_alice_only.receive_json()
        second_msg_id = offline_ack["message_id"]

    db_offline: Session = chat_session_factory()
    try:
        second_msg = db_offline.query(Message).filter(Message.message_id == second_msg_id).first()
        assert second_msg is not None
        assert second_msg.delivered_at is None

        notif = (
            db_offline.query(Notification)
            .filter(
                Notification.user_id == bob.user_id,
                Notification.type == "NewMessage",
                Notification.ref_id == conv_id,
            )
            .first()
        )
        assert notif is not None
    finally:
        db_offline.close()

    with chat_client.websocket_connect(f"/api/v1/ws?token={bob_token}") as ws_bob_reconnected:
        ws_bob_reconnected.receive_json()
        ws_bob_reconnected.send_json(
            {
                "type": "message.history",
                "conversation_id": conv_id,
                "after_id": first_msg_id,
                "limit": 30,
            }
        )
        history = ws_bob_reconnected.receive_json()
        assert history["type"] == "message.history"
        assert len(history["messages"]) == 1
        assert history["messages"][0]["body"] == "Are you on the way?"

        ws_bob_reconnected.send_json({"type": "conversations.list"})
        conv_list = ws_bob_reconnected.receive_json()
        assert conv_list["type"] == "conversations.list"
        assert len(conv_list["conversations"]) == 1
        assert conv_list["conversations"][0]["unread_count"] == 1


# Verify blank messages, self-chat, and unauthorized conversation access return errors cleanly.
def test_chat_validation_and_authorization_errors(
    chat_client,
    chat_session_factory,
    seeded_chat_users,
):
    alice = seeded_chat_users["alice"]
    bob = seeded_chat_users["bob"]
    charlie = seeded_chat_users["charlie"]
    alice_token = make_token_for_user(alice)
    charlie_token = make_token_for_user(charlie)

    with chat_client.websocket_connect(f"/api/v1/ws?token={alice_token}") as ws_alice:
        ws_alice.receive_json()

        ws_alice.send_text("not-json")
        assert ws_alice.receive_json()["type"] == "error"

        ws_alice.send_json({"type": "unknown.event"})
        assert ws_alice.receive_json()["type"] == "error"

        ws_alice.send_json(
            {
                "type": "message.send",
                "recipient_id": bob.user_id,
                "body": "   ",
            }
        )
        assert ws_alice.receive_json()["type"] == "error"

        ws_alice.send_json(
            {
                "type": "message.send",
                "recipient_id": alice.user_id,
                "body": "Hello myself",
            }
        )
        assert ws_alice.receive_json()["type"] == "error"

    db: Session = chat_session_factory()
    try:
        conv = (
            db.query(Conversation)
            .filter(
                Conversation.user_low_id == min(alice.user_id, bob.user_id),
                Conversation.user_high_id == max(alice.user_id, bob.user_id),
            )
            .first()
        )
        assert conv is not None
        conv_id = conv.conversation_id
    finally:
        db.close()

    with chat_client.websocket_connect(f"/api/v1/ws?token={charlie_token}") as ws_charlie:
        ws_charlie.receive_json()

        ws_charlie.send_json(
            {
                "type": "message.send",
                "conversation_id": conv_id,
                "body": "Sneaking in",
            }
        )
        assert ws_charlie.receive_json()["type"] == "error"

        ws_charlie.send_json(
            {
                "type": "message.history",
                "conversation_id": conv_id,
            }
        )
        assert ws_charlie.receive_json()["type"] == "error"

        ws_charlie.send_json(
            {
                "type": "message.read",
                "conversation_id": conv_id,
                "up_to_message_id": 1,
            }
        )
        assert ws_charlie.receive_json()["type"] == "error"

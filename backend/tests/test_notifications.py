import os
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

import Models  # noqa: F401
from Models.Notification import Notification
from Models.University import University
from Models.User import User
from Models.UserProfile import UserProfile
from core.deps import get_current_user
from core.limiter import limiter
from db.database import Base, get_db
from main import app


@pytest.fixture(scope="module")
def notifications_session_factory():
    """Provision a clean CampusLift_Test SQL Server database for notification tests."""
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


@pytest.fixture(scope="module")
def seeded_notifications(notifications_session_factory):
    """Seed two users and sample notifications for each."""
    session: Session = notifications_session_factory()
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

        user_a = User(
            university_id=university.university_id,
            email="notif_a@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        user_b = User(
            university_id=university.university_id,
            email="notif_b@cuilahore.edu.pk",
            password_hash="hashed",
            role="Student",
            is_active=True,
            is_email_verified=True,
        )
        session.add_all([user_a, user_b])
        session.flush()

        session.add_all(
            [
                UserProfile(user_id=user_a.user_id, full_name="Notif User A", can_drive=True),
                UserProfile(user_id=user_b.user_id, full_name="Notif User B", can_drive=False),
            ]
        )

        n1 = Notification(
            user_id=user_a.user_id,
            type="RequestReceived",
            title="New ride request",
            body="A passenger requested a seat on your ride.",
            ref_type="request",
            ref_id=11,
            is_read=False,
        )
        n2 = Notification(
            user_id=user_a.user_id,
            type="NewMessage",
            title="New chat message",
            body="Hey, I am at Gate 2.",
            ref_type="conversation",
            ref_id=22,
            is_read=False,
        )
        n3 = Notification(
            user_id=user_a.user_id,
            type="ReviewReceived",
            title="New review received",
            body="You received a 5-star rating.",
            ref_type="ride",
            ref_id=33,
            is_read=True,
        )
        n_other = Notification(
            user_id=user_b.user_id,
            type="RequestAccepted",
            title="Request accepted",
            body="Your ride request was accepted.",
            ref_type="ride",
            ref_id=44,
            is_read=False,
        )
        session.add_all([n1, n2, n3, n_other])
        session.commit()
        return {
            "user_a_id": user_a.user_id,
            "user_b_id": user_b.user_id,
            "n1_id": n1.notification_id,
            "n2_id": n2.notification_id,
            "n3_id": n3.notification_id,
            "n_other_id": n_other.notification_id,
        }
    finally:
        session.close()


@pytest.fixture
def make_client(notifications_session_factory):
    """Build a FastAPI TestClient authenticated as the requested user_id."""
    clients: list[TestClient] = []

    def _factory(acting_user_id: int) -> TestClient:
        def override_get_db():
            db = notifications_session_factory()
            try:
                yield db
            finally:
                db.close()

        def override_current_user():
            db = notifications_session_factory()
            try:
                return db.get(User, acting_user_id)
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_current_user] = override_current_user
        limiter.enabled = False
        client = TestClient(app)
        clients.append(client)
        return client

    yield _factory

    app.dependency_overrides.clear()
    limiter.enabled = True


def test_list_unread_count_and_mark_read(make_client, seeded_notifications):
    client = make_client(seeded_notifications["user_a_id"])

    # 1. List all notifications for user A
    res = client.get("/api/v1/notifications")
    assert res.status_code == 200
    data = res.json()
    assert data["total_count"] == 3
    assert data["unread_count"] == 2
    assert len(data["items"]) == 3

    # 2. List unread_only=true
    res_unread = client.get("/api/v1/notifications?unread_only=true")
    assert res_unread.status_code == 200
    unread_data = res_unread.json()
    assert unread_data["total_count"] == 2
    assert unread_data["unread_count"] == 2
    assert all(not item["is_read"] for item in unread_data["items"])

    # 3. Unread count endpoint
    res_count = client.get("/api/v1/notifications/unread-count")
    assert res_count.status_code == 200
    assert res_count.json()["unread_count"] == 2

    # 4. Cannot mark another user's notification as read
    res_other = client.post(
        f"/api/v1/notifications/{seeded_notifications['n_other_id']}/read"
    )
    assert res_other.status_code == 404

    # 5. Mark single notification as read
    res_mark = client.post(
        f"/api/v1/notifications/{seeded_notifications['n1_id']}/read"
    )
    assert res_mark.status_code == 200
    marked = res_mark.json()
    assert marked["is_read"] is True
    assert marked["read_at"] is not None

    # 6. Unread count drops to 1
    assert client.get("/api/v1/notifications/unread-count").json()["unread_count"] == 1

    # 7. Mark all remaining as read
    res_all = client.post("/api/v1/notifications/read-all")
    assert res_all.status_code == 200
    assert res_all.json()["marked_count"] == 1
    assert client.get("/api/v1/notifications/unread-count").json()["unread_count"] == 0

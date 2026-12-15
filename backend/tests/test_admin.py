import os
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

import Models  # noqa: F401
from Models.University import University
from Models.User import User
from Models.Vehicle import Vehicle
from core.limiter import limiter
from db.database import Base, get_db
from main import app
from services import auth_service


@pytest.fixture(scope="module")
def admin_session_factory():
    """Provision a clean CampusLift_Test SQL Server database for admin tests."""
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

    session_factory = sessionmaker(autoflush=False, autocommit=False, bind=engine)
    session: Session = session_factory()
    try:
        session.add(
            University(
                name="COMSATS University Islamabad, Lahore Campus",
                short_name="CUI Lahore",
                email_domain="cuilahore.edu.pk",
                city="Lahore",
                is_active=True,
            )
        )
        session.commit()
    finally:
        session.close()

    yield session_factory

    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture()
def admin_client(admin_session_factory, monkeypatch):
    """Create a TestClient with rate limits disabled and verification token capture."""
    tokens_by_email: dict[str, str] = {}

    def fake_send_verification(to_email: str, raw_token: str) -> None:
        tokens_by_email[to_email] = raw_token

    monkeypatch.setattr(auth_service, "send_verification_email", fake_send_verification)

    def override_get_db():
        db = admin_session_factory()
        try:
            yield db
        finally:
            db.close()

    limiter.enabled = False
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        client.verify_tokens = tokens_by_email  # type: ignore[attr-defined]
        yield client, admin_session_factory
    app.dependency_overrides.clear()
    limiter.enabled = True


def _register_and_login(
    client: TestClient,
    email: str,
    full_name: str,
    department: str = "CS",
) -> str:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "full_name": full_name,
            "department": department,
        },
    )
    assert reg.status_code == 201

    code = client.verify_tokens[email]  # type: ignore[attr-defined]
    verify = client.post("/api/v1/auth/verify-email", json={"email": email, "code": code})
    assert verify.status_code == 200

    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "StrongPassword123!"},
    )
    assert login.status_code == 200
    return login.json()["access_token"]


def _promote_to_admin(session_factory, email: str) -> int:
    db = session_factory()
    try:
        user = db.query(User).filter(User.email == email).first()
        assert user is not None
        user.role = "Admin"
        db.commit()
        return user.user_id
    finally:
        db.close()


def _add_active_vehicle(session_factory, user_id: int, plate: str) -> None:
    db = session_factory()
    try:
        db.add(
            Vehicle(
                owner_id=user_id,
                make_model="Honda Civic",
                color="White",
                plate_number=plate,
                passenger_seats=4,
                is_active=True,
            )
        )
        db.commit()
    finally:
        db.close()


def test_non_admin_gets_403_on_admin_endpoints(admin_client):
    client, _ = admin_client
    student_token = _register_and_login(
        client, "student.nonadmin@cuilahore.edu.pk", "Student User"
    )
    headers = {"Authorization": f"Bearer {student_token}"}

    assert client.get("/api/v1/admin/stats", headers=headers).status_code == 403
    assert client.get("/api/v1/admin/driver-requests", headers=headers).status_code == 403
    assert client.post("/api/v1/admin/driver-requests/1/approve", headers=headers).status_code == 403
    assert client.post("/api/v1/admin/driver-requests/1/reject", headers=headers).status_code == 403
    assert client.get("/api/v1/admin/users", headers=headers).status_code == 403
    assert client.post("/api/v1/admin/users/1/block", headers=headers).status_code == 403
    assert client.post("/api/v1/admin/users/1/unblock", headers=headers).status_code == 403
    assert client.delete("/api/v1/admin/users/1", headers=headers).status_code == 403


def test_driver_request_and_admin_panel_workflow(admin_client):
    client, session_factory = admin_client

    admin_token = _register_and_login(
        client, "admin.panel@cuilahore.edu.pk", "Admin User", "Administration"
    )
    admin_id = _promote_to_admin(session_factory, "admin.panel@cuilahore.edu.pk")
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    s1_token = _register_and_login(
        client, "driver.one@cuilahore.edu.pk", "Driver One", "SE"
    )
    s1_headers = {"Authorization": f"Bearer {s1_token}"}
    s1_id = client.get("/api/v1/users/me", headers=s1_headers).json()["user_id"]

    s2_token = _register_and_login(
        client, "driver.two@cuilahore.edu.pk", "Driver Two", "EE"
    )
    s2_headers = {"Authorization": f"Bearer {s2_token}"}
    s2_id = client.get("/api/v1/users/me", headers=s2_headers).json()["user_id"]

    # Cannot submit driver request without active vehicle
    no_vehicle_res = client.post(
        "/api/v1/users/me/driver-request",
        json={"note": "Please approve"},
        headers=s1_headers,
    )
    assert no_vehicle_res.status_code == 400

    # Add vehicles and submit requests
    _add_active_vehicle(session_factory, s1_id, "LEA-1001")
    _add_active_vehicle(session_factory, s2_id, "LEA-1002")

    req1 = client.post(
        "/api/v1/users/me/driver-request",
        json={"note": "Daily commuter"},
        headers=s1_headers,
    )
    assert req1.status_code == 201
    req1_data = req1.json()
    assert req1_data["status"] == "Pending"
    assert req1_data["note"] == "Daily commuter"
    assert req1_data["user_id"] == s1_id

    # Duplicate pending request blocked
    dup = client.post(
        "/api/v1/users/me/driver-request",
        json={"note": "Again"},
        headers=s1_headers,
    )
    assert dup.status_code == 400

    # GET /me/driver-request
    my_req = client.get("/api/v1/users/me/driver-request", headers=s1_headers)
    assert my_req.status_code == 200
    assert my_req.json()["request_id"] == req1_data["request_id"]

    req2 = client.post(
        "/api/v1/users/me/driver-request",
        json={"note": "Second driver"},
        headers=s2_headers,
    )
    assert req2.status_code == 201
    req2_id = req2.json()["request_id"]

    # Admin stats before review
    stats = client.get("/api/v1/admin/stats", headers=admin_headers)
    assert stats.status_code == 200
    assert stats.json()["pending_driver_requests"] == 2
    assert stats.json()["total_drivers"] == 0

    # List pending requests
    pending_list = client.get("/api/v1/admin/driver-requests?status=Pending", headers=admin_headers)
    assert pending_list.status_code == 200
    assert len(pending_list.json()) == 2

    # Approve req1
    approved = client.post(
        f"/api/v1/admin/driver-requests/{req1_data['request_id']}/approve",
        headers=admin_headers,
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "Approved"
    assert approved.json()["reviewed_at"] is not None

    # Verify s1 now has can_drive=True and cannot submit another request
    s1_me = client.get("/api/v1/users/me", headers=s1_headers)
    assert s1_me.json()["can_drive"] is True
    assert (
        client.post("/api/v1/users/me/driver-request", json={}, headers=s1_headers).status_code
        == 400
    )

    # Reject req2
    rejected = client.post(
        f"/api/v1/admin/driver-requests/{req2_id}/reject",
        headers=admin_headers,
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "Rejected"
    assert client.get("/api/v1/users/me", headers=s2_headers).json()["can_drive"] is False

    # Re-reviewing returns 400
    assert (
        client.post(
            f"/api/v1/admin/driver-requests/{req2_id}/approve",
            headers=admin_headers,
        ).status_code
        == 400
    )

    # Search users
    users_search = client.get("/api/v1/admin/users?search=driver.one", headers=admin_headers)
    assert users_search.status_code == 200
    assert len(users_search.json()) == 1
    assert users_search.json()[0]["email"] == "driver.one@cuilahore.edu.pk"

    # Block self -> 400
    assert (
        client.post(f"/api/v1/admin/users/{admin_id}/block", headers=admin_headers).status_code
        == 400
    )

    # Block s2
    blocked = client.post(f"/api/v1/admin/users/{s2_id}/block", headers=admin_headers)
    assert blocked.status_code == 200
    assert blocked.json()["is_active"] is False
    assert client.get("/api/v1/users/me", headers=s2_headers).status_code == 403

    # Stats reflect driver + blocked user
    stats_after = client.get("/api/v1/admin/stats", headers=admin_headers).json()
    assert stats_after["total_drivers"] == 1
    assert stats_after["blocked_users"] == 1
    assert stats_after["pending_driver_requests"] == 0

    # Unblock s2
    unblocked = client.post(f"/api/v1/admin/users/{s2_id}/unblock", headers=admin_headers)
    assert unblocked.status_code == 200
    assert unblocked.json()["is_active"] is True
    assert client.get("/api/v1/users/me", headers=s2_headers).status_code == 200

    # Delete self -> 400
    assert client.delete(f"/api/v1/admin/users/{admin_id}", headers=admin_headers).status_code == 400

    # Delete a user without rides/vehicles
    s3_token = _register_and_login(
        client, "delete.me@cuilahore.edu.pk", "Delete Me", "BBA"
    )
    s3_headers = {"Authorization": f"Bearer {s3_token}"}
    s3_id = client.get("/api/v1/users/me", headers=s3_headers).json()["user_id"]

    deleted = client.delete(f"/api/v1/admin/users/{s3_id}", headers=admin_headers)
    assert deleted.status_code == 200
    assert deleted.json()["message"] == "User deleted successfully."
    assert client.get("/api/v1/users/me", headers=s3_headers).status_code == 403


def test_lowercase_admin_role_is_normalized_and_accepted(admin_client):
    client, session_factory = admin_client
    token = _register_and_login(
        client, "lowercase.admin@cuilahore.edu.pk", "Lowercase Admin", "CS"
    )
    db = session_factory()
    try:
        user = db.query(User).filter(User.email == "lowercase.admin@cuilahore.edu.pk").first()
        assert user is not None
        user.role = "admin"
        db.commit()
    finally:
        db.close()

    headers = {"Authorization": f"Bearer {token}"}
    me = client.get("/api/v1/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["role"] == "Admin"

    stats = client.get("/api/v1/admin/stats", headers=headers)
    assert stats.status_code == 200

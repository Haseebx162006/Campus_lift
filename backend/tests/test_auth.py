import os
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

import Models  # noqa: F401
from Models.University import University
from Models.Vehicle import Vehicle
from core.deps import get_current_user, require_role
from core.limiter import limiter
from db.database import Base, get_db
from main import app
from services import auth_service


@pytest.fixture(scope="module")
def auth_session_factory():
    """Provision a clean CampusLift_Test SQL Server database for auth tests."""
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
def auth_client(auth_session_factory, monkeypatch):
    """Create a TestClient with rate limits disabled and email token capture."""
    sent_tokens: list[str] = []

    def fake_send_email(to_email: str, raw_token: str) -> None:
        sent_tokens.append(raw_token)

    monkeypatch.setattr(auth_service, "send_verification_email", fake_send_email)
    monkeypatch.setattr(auth_service, "send_password_reset_email", fake_send_email)

    def override_get_db():
        db = auth_session_factory()
        try:
            yield db
        finally:
            db.close()

    limiter.enabled = False
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client, sent_tokens
    app.dependency_overrides.clear()
    limiter.enabled = True


def test_non_cui_email_domains_are_rejected(auth_client):
    client, _ = auth_client
    for bad_email in ["student@gmail.com", "user@comsats.edu.pk", "user@fake-cuilahore.edu.pk"]:
        res = client.post(
            "/api/v1/auth/register",
            json={
                "email": bad_email,
                "password": "StrongPassword123!",
                "full_name": "Outside User",
            },
        )
        assert res.status_code == 422

        login_res = client.post(
            "/api/v1/auth/login",
            json={"email": bad_email, "password": "StrongPassword123!"},
        )
        assert login_res.status_code == 422


def test_register_verify_login_refresh_reuse_and_logout_flow(auth_client):
    client, sent_tokens = auth_client
    email = "sp23-bcs-001@cuilahore.edu.pk"
    password = "StrongPassword123!"

    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": password,
            "full_name": "Haseeb Ahmad",
            "department": "CS",
        },
    )
    assert reg_res.status_code == 201
    assert len(sent_tokens) == 1
    verify_code = sent_tokens.pop(0)
    assert len(verify_code) == 6 and verify_code.isdigit()

    # Unverified user cannot sign in before confirming their email.
    unverified_login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert unverified_login.status_code == 403

    # Wrong 6-digit code must fail and keep account unverified.
    wrong_code = "000000" if verify_code != "000000" else "999999"
    bad_verify_res = client.post(
        "/api/v1/auth/verify-email",
        json={"email": email, "code": wrong_code},
    )
    assert bad_verify_res.status_code == 400

    verify_res = client.post(
        "/api/v1/auth/verify-email",
        json={"email": email, "code": verify_code},
    )
    assert verify_res.status_code == 200

    # Verification code is one-time use.
    reuse_verify_res = client.post(
        "/api/v1/auth/verify-email",
        json={"email": email, "code": verify_code},
    )
    assert reuse_verify_res.status_code == 400

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login_res.status_code == 200
    access_token = login_res.json()["access_token"]
    old_refresh_cookie = login_res.cookies.get("refresh_token")
    assert old_refresh_cookie

    me_res = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["email"] == email

    unauth_matching = client.post(
        "/api/v1/matching/search",
        json={
            "pickup": {"latitude": 31.28, "longitude": 74.34},
            "dropoff": {"latitude": 31.401, "longitude": 74.2095},
            "desired_departure": "2026-12-10T07:05:00Z",
            "seats_requested": 1,
        },
    )
    assert unauth_matching.status_code == 401

    refresh_res = client.post(
        "/api/v1/auth/refresh",
        cookies={"refresh_token": old_refresh_cookie},
    )
    assert refresh_res.status_code == 200
    rotated_cookie = refresh_res.cookies.get("refresh_token")
    assert rotated_cookie and rotated_cookie != old_refresh_cookie

    # Replaying the already-rotated token should revoke the whole token family.
    reuse_res = client.post(
        "/api/v1/auth/refresh",
        cookies={"refresh_token": old_refresh_cookie},
    )
    assert reuse_res.status_code == 401

    revoked_family_res = client.post(
        "/api/v1/auth/refresh",
        cookies={"refresh_token": rotated_cookie},
    )
    assert revoked_family_res.status_code == 401


def test_lockout_and_driver_enablement_and_logout_all(auth_client, auth_session_factory):
    client, sent_tokens = auth_client
    email = "sp23-bcs-002@cuilahore.edu.pk"
    password = "AnotherStrongPassword123!"

    client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": "Ali Hassan"},
    )
    verify_res = client.post(
        "/api/v1/auth/verify-email",
        json={"email": email, "code": sent_tokens.pop(0)},
    )
    assert verify_res.status_code == 200

    for _ in range(5):
        wrong_res = client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "WrongPassword123!"},
        )
        assert wrong_res.status_code == 401

    locked_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert locked_res.status_code == 423

    # Clear lock in DB to test driver enablement and logout-all.
    session: Session = auth_session_factory()
    try:
        user_id = session.execute(
            text("SELECT user_id FROM dbo.users WHERE email = :email"),
            {"email": email},
        ).scalar_one()
        session.execute(
            text("UPDATE dbo.users SET locked_until = NULL, failed_login_count = 0 WHERE user_id = :uid"),
            {"uid": user_id},
        )
        session.commit()
    finally:
        session.close()

    login_res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert login_res.status_code == 200
    access_token = login_res.json()["access_token"]
    refresh_cookie = login_res.cookies.get("refresh_token")

    no_vehicle_res = client.post(
        "/api/v1/users/me/enable-driver",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert no_vehicle_res.status_code == 400

    session = auth_session_factory()
    try:
        session.add(
            Vehicle(
                owner_id=user_id,
                make_model="Suzuki Alto",
                plate_number="LEC-9988",
                passenger_seats=3,
                is_active=True,
            )
        )
        session.commit()
    finally:
        session.close()

    enable_res = client.post(
        "/api/v1/users/me/enable-driver",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert enable_res.status_code == 200
    assert enable_res.json()["can_drive"] is True

    logout_all_res = client.post(
        "/api/v1/auth/logout-all",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert logout_all_res.status_code == 200

    after_logout_refresh = client.post(
        "/api/v1/auth/refresh",
        cookies={"refresh_token": refresh_cookie},
    )
    assert after_logout_refresh.status_code == 401


def test_forgot_and_reset_password_flow(auth_client, auth_session_factory):
    client, sent_tokens = auth_client
    email = "sp23-bcs-003@cuilahore.edu.pk"
    old_password = "OldPassword123!"
    new_password = "NewPassword456!"

    # Non-CUI email rejected
    bad_domain = client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "student@gmail.com"},
    )
    assert bad_domain.status_code == 422

    # Unknown CUI email still returns generic 200 without creating a token
    unknown_res = client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "nobody@cuilahore.edu.pk"},
    )
    assert unknown_res.status_code == 200
    assert len(sent_tokens) == 0

    # Register user, verify email, and log in to obtain a refresh session
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": old_password, "full_name": "Reset Tester"},
    )
    assert reg.status_code == 201
    verify = client.post(
        "/api/v1/auth/verify-email",
        json={"email": email, "code": sent_tokens.pop(0)},
    )
    assert verify.status_code == 200
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": old_password},
    )
    assert login_res.status_code == 200
    refresh_cookie = login_res.cookies.get("refresh_token")
    assert refresh_cookie

    # Request password reset
    forgot_res = client.post(
        "/api/v1/auth/forgot-password",
        json={"email": email},
    )
    assert forgot_res.status_code == 200
    assert len(sent_tokens) == 1
    reset_token = sent_tokens[0]

    # Reset password
    reset_res = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": new_password},
    )
    assert reset_res.status_code == 200

    # Reusing the same token must fail
    reuse_res = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "AnotherPassword789!"},
    )
    assert reuse_res.status_code == 400

    # Old refresh session must be revoked
    refresh_after = client.post(
        "/api/v1/auth/refresh",
        cookies={"refresh_token": refresh_cookie},
    )
    assert refresh_after.status_code == 401

    # Old password fails, new password succeeds
    old_login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": old_password},
    )
    assert old_login.status_code == 401

    new_login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": new_password},
    )
    assert new_login.status_code == 200

    # Expired token test
    forgot_again = client.post(
        "/api/v1/auth/forgot-password",
        json={"email": email},
    )
    assert forgot_again.status_code == 200
    expired_token = sent_tokens[1]

    session: Session = auth_session_factory()
    try:
        session.execute(
            text(
                "UPDATE dbo.users SET password_reset_expires_at = DATEADD(MINUTE, -5, SYSUTCDATETIME()) "
                "WHERE email = :email"
            ),
            {"email": email},
        )
        session.commit()
    finally:
        session.close()

    expired_res = client.post(
        "/api/v1/auth/reset-password",
        json={"token": expired_token, "new_password": "ExpiredTestPassword123!"},
    )
    assert expired_res.status_code == 400

from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import logging
import smtplib
import uuid

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from core.config import get_settings
from core.security import (
    create_access_token,
    generate_random_token,
    hash_password,
    hash_token,
    is_allowed_university_email,
    normalize_email,
    verify_password,
)
from repositories import auth_repo
from schemas.auth import LoginRequest, RegisterRequest, TokenResponse


logger = logging.getLogger(__name__)


def utcnow_naive() -> datetime:
    """Return current UTC time without tzinfo for SQL Server DATETIME2 comparisons."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def send_verification_email(to_email: str, raw_token: str) -> None:
    """Send verification email via SMTP when configured, otherwise log the link."""
    settings = get_settings()
    verification_url = f"{settings.frontend_url.rstrip('/')}/verify-email?token={raw_token}"

    if not settings.smtp_host:
        logger.info("Verification link for %s: %s", to_email, verification_url)
        return

    message = EmailMessage()
    message["Subject"] = "Verify your CampusLift account"
    message["From"] = settings.smtp_from_email
    message["To"] = to_email
    message.set_content(
        f"Click the link below to verify your @cuilahore.edu.pk account:\n\n{verification_url}\n"
    )

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as client:
        client.starttls()
        if settings.smtp_user:
            client.login(settings.smtp_user, settings.smtp_password)
        client.send_message(message)


def register_user(db: Session, payload: RegisterRequest) -> str:
    """Register a new @cuilahore.edu.pk user and send an email verification token."""
    settings = get_settings()
    email = normalize_email(payload.email)
    if not is_allowed_university_email(email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only @cuilahore.edu.pk email addresses are allowed.",
        )

    university = auth_repo.get_active_university_by_domain(
        db,
        settings.allowed_email_domain.lower(),
    )
    if university is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="University domain is not active.",
        )

    if auth_repo.get_user_by_email(db, email) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    raw_token = generate_random_token()
    expires_at = utcnow_naive() + timedelta(hours=settings.verification_token_expire_hours)

    auth_repo.create_user_with_profile(
        db,
        university_id=university.university_id,
        email=email,
        password_hash=hash_password(payload.password),
        verification_token_hash=hash_token(raw_token),
        verification_expires_at=expires_at,
        full_name=payload.full_name,
        phone=payload.phone,
        university_id_number=payload.university_id_number,
        department=payload.department,
    )
    db.commit()
    send_verification_email(email, raw_token)
    return raw_token


def verify_email_token(db: Session, raw_token: str) -> None:
    """Verify a user's email address using the one-time verification token."""
    user = auth_repo.get_user_by_verification_token_hash(db, hash_token(raw_token))
    if user is None or user.verification_expires_at is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid verification token.",
        )

    if user.verification_expires_at < utcnow_naive():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification token has expired.",
        )

    user.is_email_verified = True
    user.verification_token_hash = None
    user.verification_expires_at = None
    user.updated_at = utcnow_naive()
    db.commit()


def resend_verification(db: Session, raw_email: str) -> None:
    """Generate and send a fresh verification token for an unverified @cuilahore.edu.pk user."""
    settings = get_settings()
    email = normalize_email(raw_email)
    if not is_allowed_university_email(email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only @cuilahore.edu.pk email addresses are allowed.",
        )

    user = auth_repo.get_user_by_email(db, email)
    if user is None or not user.is_active or user.is_email_verified:
        return

    raw_token = generate_random_token()
    user.verification_token_hash = hash_token(raw_token)
    user.verification_expires_at = utcnow_naive() + timedelta(
        hours=settings.verification_token_expire_hours
    )
    user.updated_at = utcnow_naive()
    db.commit()
    send_verification_email(email, raw_token)


def login_user(
    db: Session,
    payload: LoginRequest,
    user_agent: str | None,
    ip_address: str | None,
) -> tuple[TokenResponse, str]:
    """Authenticate a verified @cuilahore.edu.pk user and issue access + refresh tokens."""
    settings = get_settings()
    email = normalize_email(payload.email)
    if not is_allowed_university_email(email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only @cuilahore.edu.pk email addresses are allowed.",
        )

    user = auth_repo.get_user_by_email(db, email)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended or inactive.",
        )

    now = utcnow_naive()
    if user.locked_until is not None and user.locked_until > now:
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail="Account is temporarily locked due to too many failed login attempts.",
        )

    if not verify_password(payload.password, user.password_hash):
        user.failed_login_count = int(user.failed_login_count or 0) + 1
        if user.failed_login_count >= settings.max_failed_login_attempts:
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
        user.updated_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email before logging in.",
        )

    profile = auth_repo.get_user_profile(db, user.user_id)
    can_drive = bool(profile.can_drive) if profile else False

    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    user.updated_at = now

    raw_refresh_token = generate_random_token()
    auth_repo.create_refresh_token_row(
        db,
        user_id=user.user_id,
        token_hash=hash_token(raw_refresh_token),
        family_id=str(uuid.uuid4()),
        expires_at=now + timedelta(days=settings.refresh_token_expire_days),
        user_agent=user_agent,
        ip_address=ip_address,
    )
    db.commit()

    access_token = create_access_token(
        user_id=user.user_id,
        role=user.role,
        can_drive=can_drive,
        email=user.email,
    )
    return (
        TokenResponse(
            access_token=access_token,
            expires_in=settings.access_token_expire_minutes * 60,
        ),
        raw_refresh_token,
    )


def refresh_session(
    db: Session,
    raw_refresh_token: str | None,
    user_agent: str | None,
    ip_address: str | None,
) -> tuple[TokenResponse, str]:
    """Rotate a valid refresh token or revoke the whole family on token reuse."""
    if not raw_refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token missing.",
        )

    settings = get_settings()
    now = utcnow_naive()
    token_row = auth_repo.get_refresh_token_by_hash(db, hash_token(raw_refresh_token))
    if token_row is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token.",
        )

    # Reuse of an already-rotated token indicates theft; revoke the entire session family.
    if token_row.revoked_at is not None:
        auth_repo.revoke_refresh_token_family(db, str(token_row.family_id), now)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token reuse detected. Session revoked.",
        )

    if token_row.expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token expired.",
        )

    user = auth_repo.get_user_by_id(db, token_row.user_id)
    if (
        user is None
        or not user.is_active
        or not user.is_email_verified
        or not is_allowed_university_email(user.email)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is not permitted to access the system.",
        )

    profile = auth_repo.get_user_profile(db, user.user_id)
    can_drive = bool(profile.can_drive) if profile else False

    new_raw_token = generate_random_token()
    new_row = auth_repo.create_refresh_token_row(
        db,
        user_id=user.user_id,
        token_hash=hash_token(new_raw_token),
        family_id=str(token_row.family_id),
        expires_at=now + timedelta(days=settings.refresh_token_expire_days),
        user_agent=user_agent,
        ip_address=ip_address,
    )
    token_row.revoked_at = now
    token_row.replaced_by_id = new_row.refresh_token_id
    db.commit()

    access_token = create_access_token(
        user_id=user.user_id,
        role=user.role,
        can_drive=can_drive,
        email=user.email,
    )
    return (
        TokenResponse(
            access_token=access_token,
            expires_in=settings.access_token_expire_minutes * 60,
        ),
        new_raw_token,
    )


def logout_session(db: Session, raw_refresh_token: str | None) -> None:
    """Revoke the current refresh token if present."""
    if not raw_refresh_token:
        return
    token_row = auth_repo.get_refresh_token_by_hash(db, hash_token(raw_refresh_token))
    if token_row is not None and token_row.revoked_at is None:
        token_row.revoked_at = utcnow_naive()
        db.commit()


def logout_all_sessions(db: Session, user_id: int) -> None:
    """Revoke all active refresh tokens for user_id."""
    auth_repo.revoke_all_user_refresh_tokens(db, user_id, utcnow_naive())
    db.commit()

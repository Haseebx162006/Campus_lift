from datetime import datetime, timedelta, timezone
import hmac
import logging
import uuid

from fastapi import BackgroundTasks, HTTPException, status
from sqlalchemy.orm import Session

from core.config import get_settings
from core.security import (
    create_access_token,
    generate_random_token,
    generate_verification_code,
    hash_password,
    hash_token,
    hash_verification_code,
    is_allowed_university_email,
    needs_password_rehash,
    normalize_email,
    normalize_role,
    verify_password,
)
from repositories import auth_repo
from schemas.auth import LoginRequest, RegisterRequest, TokenResponse
from services import email_service


logger = logging.getLogger(__name__)


def utcnow_naive() -> datetime:
    """Return current UTC time without tzinfo for SQL Server DATETIME2 comparisons."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def send_verification_email(to_email: str, raw_token: str) -> None:
    """Send verification email via Gmail API when configured, otherwise log the link."""
    email_service.send_verification_email(to_email, raw_token)


def send_password_reset_email(to_email: str, raw_token: str) -> None:
    """Send password reset email via Gmail API when configured, otherwise log the link."""
    email_service.send_password_reset_email(to_email, raw_token)


def register_user(
    db: Session,
    payload: RegisterRequest,
    background_tasks: BackgroundTasks | None = None,
) -> str:
    """Register a new @cuilahore.edu.pk user and send an email verification link."""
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

    verification_code = generate_verification_code()
    verification_expires_at = utcnow_naive() + timedelta(
        minutes=settings.verification_code_expire_minutes
    )

    auth_repo.create_user_with_profile(
        db,
        university_id=university.university_id,
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        phone=payload.phone,
        university_id_number=payload.university_id_number,
        department=payload.department,
        is_email_verified=False,
        verification_token_hash=hash_verification_code(email, verification_code),
        verification_expires_at=verification_expires_at,
    )
    db.commit()
    if background_tasks is not None:
        background_tasks.add_task(send_verification_email, email, verification_code)
    else:
        send_verification_email(email, verification_code)
    return verification_code


def verify_email_code(db: Session, raw_email: str, raw_code: str) -> None:
    """Verify a user's email address using their 6-digit verification code."""
    email = normalize_email(raw_email)
    if not is_allowed_university_email(email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only @cuilahore.edu.pk email addresses are allowed.",
        )

    user = auth_repo.get_user_by_email(db, email)
    if (
        user is None
        or not user.is_active
        or user.verification_token_hash is None
        or user.verification_expires_at is None
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification code.",
        )

    now = utcnow_naive()
    if user.verification_expires_at < now:
        user.verification_token_hash = None
        user.verification_expires_at = None
        user.updated_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired. Please request a new code.",
        )

    expected_hash = hash_verification_code(email, raw_code)
    if not hmac.compare_digest(user.verification_token_hash, expected_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid verification code.",
        )

    user.is_email_verified = True
    user.verification_token_hash = None
    user.verification_expires_at = None
    user.updated_at = now
    db.commit()


def resend_verification(
    db: Session,
    raw_email: str,
    background_tasks: BackgroundTasks | None = None,
) -> None:
    """Generate and send a fresh 6-digit verification code for an unverified user."""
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

    verification_code = generate_verification_code()
    user.verification_token_hash = hash_verification_code(email, verification_code)
    user.verification_expires_at = utcnow_naive() + timedelta(
        minutes=settings.verification_code_expire_minutes
    )
    user.updated_at = utcnow_naive()
    db.commit()
    if background_tasks is not None:
        background_tasks.add_task(send_verification_email, email, verification_code)
    else:
        send_verification_email(email, verification_code)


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

    user_and_profile = auth_repo.get_user_and_profile_by_email(db, email)
    if user_and_profile is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    user, profile = user_and_profile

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
            detail="Email address is not verified. Please check your inbox or resend the verification email.",
        )

    can_drive = bool(profile.can_drive) if profile else False

    if needs_password_rehash(user.password_hash):
        user.password_hash = hash_password(payload.password)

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
        role=normalize_role(user.role),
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

    user_and_profile = auth_repo.get_user_and_profile_by_id(db, token_row.user_id)
    user, profile = user_and_profile if user_and_profile is not None else (None, None)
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
        role=normalize_role(user.role),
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


def request_password_reset(
    db: Session,
    raw_email: str,
    background_tasks: BackgroundTasks | None = None,
) -> None:
    """Generate and send a one-time password reset token for an active @cuilahore.edu.pk account."""
    settings = get_settings()
    email = normalize_email(raw_email)
    if not is_allowed_university_email(email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only @cuilahore.edu.pk email addresses are allowed.",
        )

    user = auth_repo.get_user_by_email(db, email)
    if user is None or not user.is_active:
        return

    now = utcnow_naive()
    raw_token = generate_random_token()
    user.password_reset_token_hash = hash_token(raw_token)
    user.password_reset_expires_at = now + timedelta(
        minutes=settings.password_reset_token_expire_minutes
    )
    user.updated_at = now
    db.commit()
    if background_tasks is not None:
        background_tasks.add_task(send_password_reset_email, email, raw_token)
    else:
        send_password_reset_email(email, raw_token)


def reset_password_with_token(db: Session, raw_token: str, new_password: str) -> None:
    """Reset a user's password with a valid one-time reset token and revoke active sessions."""
    user = auth_repo.get_user_by_password_reset_token_hash(
        db,
        hash_token(raw_token.strip()),
    )
    if user is None or user.password_reset_expires_at is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    now = utcnow_naive()
    if user.password_reset_expires_at < now:
        user.password_reset_token_hash = None
        user.password_reset_expires_at = None
        user.updated_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset token has expired.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended or inactive.",
        )

    user.password_hash = hash_password(new_password)
    user.password_reset_token_hash = None
    user.password_reset_expires_at = None
    user.failed_login_count = 0
    user.locked_until = None
    user.updated_at = now
    auth_repo.revoke_all_user_refresh_tokens(db, user.user_id, now)
    db.commit()

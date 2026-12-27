from datetime import datetime, timedelta, timezone
import hashlib
import secrets
import uuid

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
import jwt

from core.config import get_settings


password_hasher = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)


def normalize_email(email: str) -> str:
    """Trim whitespace and lowercase an email address."""
    return email.strip().lower()


_CANONICAL_ROLES = {
    "student": "Student",
    "staff": "Staff",
    "admin": "Admin",
}


def normalize_role(role: str | None) -> str:
    """Return canonical role casing ('Student', 'Staff', 'Admin') regardless of SQL collation."""
    cleaned = (role or "").strip()
    return _CANONICAL_ROLES.get(cleaned.lower(), cleaned)


def is_allowed_university_email(email: str) -> bool:
    """Return True only if the email domain matches the configured university domain."""
    normalized = normalize_email(email)
    if "@" not in normalized:
        return False
    _, domain = normalized.rsplit("@", 1)
    return domain == get_settings().allowed_email_domain.lower()


def hash_password(plain_password: str) -> str:
    """Hash a plain password using Argon2id."""
    return password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plain password against an Argon2id hash."""
    try:
        return password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def needs_password_rehash(password_hash: str) -> bool:
    """Return True if an existing Argon2id hash uses outdated parameters."""
    try:
        return password_hasher.check_needs_rehash(password_hash)
    except InvalidHashError:
        return False


def generate_random_token() -> str:
    """Generate a URL-safe 256-bit random token."""
    return secrets.token_urlsafe(32)


def generate_verification_code() -> str:
    """Generate a cryptographically random 6-digit numeric verification code."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_token(raw_token: str) -> str:
    """Return the SHA-256 hex digest of a token."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def hash_verification_code(email: str, code: str) -> str:
    """Bind a 6-digit verification code to its normalized email before SHA-256 hashing."""
    return hash_token(f"{normalize_email(email)}:{code.strip()}")


def create_access_token(user_id: int, role: str, can_drive: bool, email: str) -> str:
    """Create a short-lived HS256 JWT access token."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "can_drive": can_drive,
        "email": email,
        "jti": uuid.uuid4().hex,
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_expire_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    """Decode and validate a JWT access token."""
    settings = get_settings()
    return jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[settings.jwt_algorithm],
    )

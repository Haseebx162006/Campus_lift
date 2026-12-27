from datetime import datetime
from sqlalchemy.orm import Session

from Models.Refreshtoken import RefreshToken
from Models.University import University
from Models.User import User
from Models.UserProfile import UserProfile
from Models.Vehicle import Vehicle


def get_active_university_by_domain(db: Session, email_domain: str) -> University | None:
    """Return an active university matching email_domain."""
    return (
        db.query(University)
        .filter(University.email_domain == email_domain, University.is_active == True) 
        .first()
    )


def get_user_by_email(db: Session, email: str) -> User | None:
    """Return a user by normalized email address."""
    return db.query(User).filter(User.email == email).first()


def get_user_and_profile_by_email(db: Session, email: str) -> tuple[User, UserProfile | None] | None:
    """Return a (User, UserProfile) tuple for email in a single query."""
    row = (
        db.query(User, UserProfile)
        .outerjoin(UserProfile, UserProfile.user_id == User.user_id)
        .filter(User.email == email)
        .first()
    )
    if row is None:
        return None
    return row[0], row[1]


def get_user_by_id(db: Session, user_id: int) -> User | None:
    """Return a user by primary key."""
    return db.query(User).filter(User.user_id == user_id).first()


def get_user_and_profile_by_id(db: Session, user_id: int) -> tuple[User, UserProfile | None] | None:
    """Return a (User, UserProfile) tuple for user_id in a single query."""
    row = (
        db.query(User, UserProfile)
        .outerjoin(UserProfile, UserProfile.user_id == User.user_id)
        .filter(User.user_id == user_id)
        .first()
    )
    if row is None:
        return None
    return row[0], row[1]


def get_user_by_verification_token_hash(db: Session, token_hash: str) -> User | None:
    """Return a user matching a verification token SHA-256 hash."""
    return db.query(User).filter(User.verification_token_hash == token_hash).first()


def get_user_by_password_reset_token_hash(db: Session, token_hash: str) -> User | None:
    """Return a user matching a password reset token SHA-256 hash."""
    return db.query(User).filter(User.password_reset_token_hash == token_hash).first()


def get_user_profile(db: Session, user_id: int) -> UserProfile | None:
    """Return the profile for user_id."""
    return db.query(UserProfile).filter(UserProfile.user_id == user_id).first()


def user_has_active_vehicle(db: Session, user_id: int) -> bool:
    """Return True if the user owns at least one active vehicle."""
    return (
        db.query(Vehicle)
        .filter(Vehicle.owner_id == user_id, Vehicle.is_active == True)  # noqa: E712
        .first()
        is not None
    )


def create_user_with_profile(
    db: Session,
    *,
    university_id: int,
    email: str,
    password_hash: str,
    full_name: str,
    phone: str | None,
    university_id_number: str | None,
    department: str | None,
    is_email_verified: bool = True,
    verification_token_hash: str | None = None,
    verification_expires_at: datetime | None = None,
) -> User:
    """Insert a new User and UserProfile in the current transaction."""
    user = User(
        university_id=university_id,
        email=email,
        password_hash=password_hash,
        role="Student",
        is_email_verified=is_email_verified,
        verification_token_hash=verification_token_hash,
        verification_expires_at=verification_expires_at,
        is_active=True,
    )
    db.add(user)
    db.flush()

    profile = UserProfile(
        user_id=user.user_id,
        full_name=full_name,
        phone=phone,
        university_id_number=university_id_number,
        department=department,
        can_drive=False,
    )
    db.add(profile)
    return user


def create_refresh_token_row(
    db: Session,
    *,
    user_id: int,
    token_hash: str,
    family_id: str,
    expires_at: datetime,
    user_agent: str | None,
    ip_address: str | None,
) -> RefreshToken:
    """Create a new refresh token row."""
    row = RefreshToken(
        user_id=user_id,
        token_hash=token_hash,
        family_id=family_id,
        expires_at=expires_at,
        user_agent=user_agent[:200] if user_agent else None,
        ip_address=ip_address[:45] if ip_address else None,
    )
    db.add(row)
    db.flush()
    return row


def get_refresh_token_by_hash(db: Session, token_hash: str) -> RefreshToken | None:
    """Look up a refresh token row by SHA-256 hash."""
    return db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash).first()


def revoke_refresh_token_family(db: Session, family_id: str, revoked_at: datetime) -> None:
    """Revoke all unrevoked refresh tokens in a token family."""
    (
        db.query(RefreshToken)
        .filter(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
        .update({RefreshToken.revoked_at: revoked_at}, synchronize_session=False)
    )


def revoke_all_user_refresh_tokens(db: Session, user_id: int, revoked_at: datetime) -> None:
    """Revoke every active refresh token belonging to user_id."""
    (
        db.query(RefreshToken)
        .filter(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .update({RefreshToken.revoked_at: revoked_at}, synchronize_session=False)
    )

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session

from Models.User import User
from Models.UserProfile import UserProfile
from Models.Vehicle import Vehicle
from core.security import decode_access_token, is_allowed_university_email, normalize_role
from db.database import get_db


bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Authenticate Bearer JWT and ensure the user is active, verified, and @cuilahore.edu.pk."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.user_id == user_id).first()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive or not found.",
        )

    if not user.is_email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email address is not verified.",
        )

    if not is_allowed_university_email(user.email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access is restricted to @cuilahore.edu.pk accounts.",
        )

    return user


def require_role(*allowed_roles: str):
    """Return a dependency enforcing that the current user has one of allowed_roles."""
    normalized_allowed = {role.strip().lower() for role in allowed_roles}

    def role_dependency(current_user: User = Depends(get_current_user)) -> User:
        if normalize_role(current_user.role).lower() not in normalized_allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role permissions.",
            )
        return current_user

    return role_dependency


def require_driver(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """Ensure the current user has driver capability enabled and an active vehicle."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.user_id).first()
    if profile is None or not profile.can_drive:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Driver capability is not enabled on this account.",
        )

    has_active_vehicle = (
        db.query(Vehicle)
        .filter(Vehicle.owner_id == current_user.user_id, Vehicle.is_active == True)  # noqa: E712
        .first()
        is not None
    )
    if not has_active_vehicle:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="An active vehicle is required for driver actions.",
        )

    return current_user

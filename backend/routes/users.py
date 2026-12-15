from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from Models.DriverRequest import DriverRequest
from Models.User import User
from Models.UserProfile import UserProfile
from core.deps import get_current_user
from core.security import normalize_role
from db.database import get_db
from repositories import auth_repo
from schemas.admin import DriverRequestCreate, DriverRequestItem
from schemas.user import (
    PublicUserProfileResponse,
    UpdateProfileRequest,
    UserMeResponse,
)


router = APIRouter(prefix="/api/v1/users", tags=["users"])


@router.get("/me", response_model=UserMeResponse)
def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserMeResponse:
    """Return the authenticated user's account and profile details."""
    profile = auth_repo.get_user_profile(db, current_user.user_id)
    if profile is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")

    return UserMeResponse(
        user_id=current_user.user_id,
        university_id=current_user.university_id,
        email=current_user.email,
        role=normalize_role(current_user.role),
        is_email_verified=current_user.is_email_verified,
        full_name=profile.full_name,
        phone=profile.phone,
        university_id_number=profile.university_id_number,
        department=profile.department,
        bio=profile.bio,
        avatar_url=profile.avatar_url,
        can_drive=profile.can_drive,
        rating_avg=float(profile.rating_avg) if profile.rating_avg is not None else None,
        rating_count=profile.rating_count,
    )


@router.patch("/me", response_model=UserMeResponse)
def update_my_profile(
    payload: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserMeResponse:
    """Update editable profile fields for the authenticated user."""
    profile = auth_repo.get_user_profile(db, current_user.user_id)
    if profile is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")

    updates = payload.model_dump(exclude_unset=True)
    for field_name, value in updates.items():
        setattr(profile, field_name, value)
    db.commit()
    db.refresh(profile)

    return UserMeResponse(
        user_id=current_user.user_id,
        university_id=current_user.university_id,
        email=current_user.email,
        role=normalize_role(current_user.role),
        is_email_verified=current_user.is_email_verified,
        full_name=profile.full_name,
        phone=profile.phone,
        university_id_number=profile.university_id_number,
        department=profile.department,
        bio=profile.bio,
        avatar_url=profile.avatar_url,
        can_drive=profile.can_drive,
        rating_avg=float(profile.rating_avg) if profile.rating_avg is not None else None,
        rating_count=profile.rating_count,
    )


@router.post("/me/enable-driver", response_model=UserMeResponse)
def enable_driver_capability(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserMeResponse:
    """Enable driver mode once the user has at least one active vehicle."""
    if not auth_repo.user_has_active_vehicle(db, current_user.user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add an active vehicle before enabling driver mode.",
        )

    profile = auth_repo.get_user_profile(db, current_user.user_id)
    if profile is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")

    profile.can_drive = True
    db.commit()
    return get_my_profile(current_user=current_user, db=db)


def _driver_request_item(
    req: DriverRequest,
    user: User,
    profile: UserProfile,
) -> DriverRequestItem:
    return DriverRequestItem(
        request_id=req.request_id,
        user_id=req.user_id,
        full_name=profile.full_name,
        email=user.email,
        department=profile.department,
        status=req.status,
        note=req.note,
        created_at=req.created_at,
        reviewed_at=req.reviewed_at,
    )


@router.post("/me/driver-request", response_model=DriverRequestItem, status_code=status.HTTP_201_CREATED)
def submit_driver_request(
    payload: DriverRequestCreate | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DriverRequestItem:
    """Submit a driver verification request for admin approval."""
    if not auth_repo.user_has_active_vehicle(db, current_user.user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add an active vehicle before requesting driver access.",
        )

    profile = auth_repo.get_user_profile(db, current_user.user_id)
    if profile is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")

    if profile.can_drive:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Driver capability is already enabled on this account.",
        )

    existing_pending = (
        db.query(DriverRequest)
        .filter(
            DriverRequest.user_id == current_user.user_id,
            DriverRequest.status == "Pending",
        )
        .first()
    )
    if existing_pending is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A pending driver request already exists.",
        )

    driver_request = DriverRequest(
        user_id=current_user.user_id,
        note=payload.note if payload is not None else None,
        status="Pending",
    )
    db.add(driver_request)
    db.commit()
    db.refresh(driver_request)
    return _driver_request_item(driver_request, current_user, profile)


@router.get("/me/driver-request", response_model=DriverRequestItem)
def get_my_driver_request(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DriverRequestItem:
    """Return the authenticated user's latest driver request."""
    profile = auth_repo.get_user_profile(db, current_user.user_id)
    if profile is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")

    driver_request = (
        db.query(DriverRequest)
        .filter(DriverRequest.user_id == current_user.user_id)
        .order_by(DriverRequest.created_at.desc(), DriverRequest.request_id.desc())
        .first()
    )
    if driver_request is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No driver request found.",
        )

    return _driver_request_item(driver_request, current_user, profile)


@router.get("/{user_id}", response_model=PublicUserProfileResponse)
def get_public_user_profile(
    user_id: int,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PublicUserProfileResponse:
    """Return public profile and rating info for an active verified user."""
    user = auth_repo.get_user_by_id(db, user_id)
    profile = auth_repo.get_user_profile(db, user_id)
    if user is None or not user.is_active or profile is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    return PublicUserProfileResponse(
        user_id=user.user_id,
        full_name=profile.full_name,
        department=profile.department,
        bio=profile.bio,
        avatar_url=profile.avatar_url,
        can_drive=profile.can_drive,
        rating_avg=float(profile.rating_avg) if profile.rating_avg is not None else None,
        rating_count=profile.rating_count,
    )

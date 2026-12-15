from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from Models.DriverRequest import DriverRequest
from Models.Ride import Ride
from Models.User import User
from Models.UserProfile import UserProfile
from core.deps import require_role
from core.security import normalize_role
from db.database import get_db
from schemas.admin import (
    AdminStatsResponse,
    AdminUserItem,
    DriverRequestItem,
)
from schemas.auth import MessageResponse
from services import email_service


router = APIRouter(
    prefix="/api/v1/admin",
    tags=["admin"],
    dependencies=[Depends(require_role("Admin"))],
)


def _utcnow_naive() -> datetime:
    """Return current UTC datetime without tzinfo for SQL Server DATETIME2."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _to_driver_request_item(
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


def _to_admin_user_item(user: User, profile: UserProfile) -> AdminUserItem:
    return AdminUserItem(
        user_id=user.user_id,
        email=user.email,
        full_name=profile.full_name,
        role=normalize_role(user.role),
        department=profile.department,
        is_active=user.is_active,
        is_email_verified=user.is_email_verified,
        can_drive=profile.can_drive,
        created_at=user.created_at,
    )


def _get_user_with_profile(db: Session, user_id: int) -> tuple[User, UserProfile]:
    row = (
        db.query(User, UserProfile)
        .join(UserProfile, UserProfile.user_id == User.user_id)
        .filter(User.user_id == user_id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    return row[0], row[1]


def _review_driver_request(
    db: Session,
    request_id: int,
    admin_user: User,
    new_status: str,
    background_tasks: BackgroundTasks | None = None,
) -> DriverRequestItem:
    row = (
        db.query(DriverRequest, User, UserProfile)
        .join(User, User.user_id == DriverRequest.user_id)
        .join(UserProfile, UserProfile.user_id == DriverRequest.user_id)
        .filter(DriverRequest.request_id == request_id)
        .first()
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driver request not found.",
        )

    req, user, profile = row
    if req.status != "Pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Driver request has already been reviewed.",
        )

    req.status = new_status
    req.reviewed_at = _utcnow_naive()
    req.reviewed_by = admin_user.user_id
    if new_status == "Approved":
        profile.can_drive = True

    db.commit()
    db.refresh(req)
    if background_tasks is not None:
        background_tasks.add_task(
            email_service.send_driver_request_status_email,
            to_email=user.email,
            full_name=profile.full_name,
            status=new_status,
            note=req.note,
        )
    return _to_driver_request_item(req, user, profile)


@router.get("/stats", response_model=AdminStatsResponse)
def get_admin_stats(db: Session = Depends(get_db)) -> AdminStatsResponse:
    """Return high-level platform counts for the admin dashboard."""
    total_users = db.query(User).count()
    active_users = db.query(User).filter(User.is_active == True).count()  # noqa: E712
    blocked_users = db.query(User).filter(User.is_active == False).count()  # noqa: E712
    total_drivers = db.query(UserProfile).filter(UserProfile.can_drive == True).count()  # noqa: E712
    pending_driver_requests = (
        db.query(DriverRequest).filter(DriverRequest.status == "Pending").count()
    )
    total_rides = db.query(Ride).count()

    return AdminStatsResponse(
        total_users=total_users,
        active_users=active_users,
        blocked_users=blocked_users,
        total_drivers=total_drivers,
        pending_driver_requests=pending_driver_requests,
        total_rides=total_rides,
    )


@router.get("/driver-requests", response_model=list[DriverRequestItem])
def list_driver_requests(
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
) -> list[DriverRequestItem]:
    """List driver verification requests, optionally filtered by status."""
    query = (
        db.query(DriverRequest, User, UserProfile)
        .join(User, User.user_id == DriverRequest.user_id)
        .join(UserProfile, UserProfile.user_id == DriverRequest.user_id)
    )
    if status_filter:
        query = query.filter(DriverRequest.status == status_filter)

    rows = query.order_by(
        DriverRequest.created_at.desc(),
        DriverRequest.request_id.desc(),
    ).all()
    return [_to_driver_request_item(req, user, profile) for req, user, profile in rows]


@router.post("/driver-requests/{request_id}/approve", response_model=DriverRequestItem)
def approve_driver_request(
    request_id: int,
    background_tasks: BackgroundTasks,
    current_admin: User = Depends(require_role("Admin")),
    db: Session = Depends(get_db),
) -> DriverRequestItem:
    """Approve a pending driver request and enable can_drive on the user's profile."""
    return _review_driver_request(
        db,
        request_id,
        current_admin,
        "Approved",
        background_tasks=background_tasks,
    )


@router.post("/driver-requests/{request_id}/reject", response_model=DriverRequestItem)
def reject_driver_request(
    request_id: int,
    background_tasks: BackgroundTasks,
    current_admin: User = Depends(require_role("Admin")),
    db: Session = Depends(get_db),
) -> DriverRequestItem:
    """Reject a pending driver request."""
    return _review_driver_request(
        db,
        request_id,
        current_admin,
        "Rejected",
        background_tasks=background_tasks,
    )


@router.get("/users", response_model=list[AdminUserItem])
def list_users(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[AdminUserItem]:
    """List all users with optional search by email, full_name, or department."""
    query = db.query(User, UserProfile).join(
        UserProfile, UserProfile.user_id == User.user_id
    )
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                User.email.ilike(term),
                UserProfile.full_name.ilike(term),
                UserProfile.department.ilike(term),
            )
        )

    rows = query.order_by(User.created_at.desc(), User.user_id.desc()).all()
    return [_to_admin_user_item(user, profile) for user, profile in rows]


@router.post("/users/{user_id}/block", response_model=AdminUserItem)
def block_user(
    user_id: int,
    current_admin: User = Depends(require_role("Admin")),
    db: Session = Depends(get_db),
) -> AdminUserItem:
    """Deactivate a user account."""
    if user_id == current_admin.user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot block your own account.",
        )

    user, profile = _get_user_with_profile(db, user_id)
    user.is_active = False
    db.commit()
    db.refresh(user)
    return _to_admin_user_item(user, profile)


@router.post("/users/{user_id}/unblock", response_model=AdminUserItem)
def unblock_user(
    user_id: int,
    db: Session = Depends(get_db),
) -> AdminUserItem:
    """Reactivate a blocked user account."""
    user, profile = _get_user_with_profile(db, user_id)
    user.is_active = True
    db.commit()
    db.refresh(user)
    return _to_admin_user_item(user, profile)


@router.delete("/users/{user_id}", response_model=MessageResponse)
def delete_user(
    user_id: int,
    current_admin: User = Depends(require_role("Admin")),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Permanently delete a user account."""
    if user_id == current_admin.user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete your own account.",
        )

    user = db.query(User).filter(User.user_id == user_id).first()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    db.delete(user)
    db.commit()
    return MessageResponse(message="User deleted successfully.")

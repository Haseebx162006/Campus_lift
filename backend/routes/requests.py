from fastapi import APIRouter, BackgroundTasks, Depends, status
from sqlalchemy.orm import Session

from Models.User import User
from core.deps import get_current_user, require_driver
from db.database import get_db
from schemas.booking import (
    IncomingRequestItem,
    MyRequestItem,
    RideRequestCreate,
    RideRequestResponse,
)
from services import booking_service


router = APIRouter(prefix="/api/v1", tags=["requests"])


@router.post(
    "/rides/{ride_id}/requests",
    response_model=RideRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_ride_request(
    ride_id: int,
    payload: RideRequestCreate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RideRequestResponse:
    """Submit a passenger request to join a Scheduled ride."""
    return booking_service.create_ride_request(
        db,
        ride_id,
        current_user.user_id,
        payload,
        background_tasks=background_tasks,
    )


@router.get("/requests/incoming", response_model=list[IncomingRequestItem])
def list_incoming_requests(
    current_user: User = Depends(require_driver),
    db: Session = Depends(get_db),
) -> list[IncomingRequestItem]:
    """List pending requests across Scheduled rides owned by the driver."""
    return booking_service.get_incoming_requests(db, current_user.user_id)


@router.get("/requests/mine", response_model=list[MyRequestItem])
def list_my_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MyRequestItem]:
    """List ride requests submitted by the current user."""
    return booking_service.get_my_requests(db, current_user.user_id)


@router.post("/requests/{request_id}/accept", response_model=RideRequestResponse)
def accept_ride_request(
    request_id: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_driver),
    db: Session = Depends(get_db),
) -> RideRequestResponse:
    """Accept a pending request and atomically decrement available seats."""
    return booking_service.accept_ride_request(
        db,
        request_id,
        current_user.user_id,
        background_tasks=background_tasks,
    )


@router.post("/requests/{request_id}/reject", response_model=RideRequestResponse)
def reject_ride_request(
    request_id: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_driver),
    db: Session = Depends(get_db),
) -> RideRequestResponse:
    """Reject a pending request on a ride owned by the driver."""
    return booking_service.reject_ride_request(
        db,
        request_id,
        current_user.user_id,
        background_tasks=background_tasks,
    )


@router.post("/requests/{request_id}/cancel", response_model=RideRequestResponse)
def cancel_booking(
    request_id: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RideRequestResponse:
    """Cancel a pending request or confirmed booking as the passenger."""
    return booking_service.cancel_booking(
        db,
        request_id,
        current_user.user_id,
        background_tasks=background_tasks,
    )

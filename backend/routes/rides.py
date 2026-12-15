from datetime import datetime
from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy.orm import Session

from Models.User import User
from core.deps import get_current_user, require_driver
from db.database import get_db
from schemas.ride import (
    ConfirmedPassengerItem,
    MyRidesResponse,
    RideCreateRequest,
    RideDetailResponse,
    RideSummaryResponse,
    RideUpdateRequest,
)
from services import ride_service


router = APIRouter(prefix="/api/v1/rides", tags=["rides"])


@router.post("", response_model=RideDetailResponse, status_code=status.HTTP_201_CREATED)
def create_ride(
    payload: RideCreateRequest,
    current_user: User = Depends(require_driver),
    db: Session = Depends(get_db),
) -> RideDetailResponse:
    """Create a Scheduled ride with route polyline and ordered waypoints."""
    return ride_service.create_ride(db, current_user.user_id, payload)


@router.get("", response_model=list[RideSummaryResponse])
def list_rides(
    origin_lat: float | None = Query(default=None, ge=-90.0, le=90.0),
    origin_lon: float | None = Query(default=None, ge=-180.0, le=180.0),
    radius_m: int = Query(default=5000, ge=100, le=50000),
    toward_campus: bool = False,
    departure_after: datetime | None = None,
    departure_before: datetime | None = None,
    min_seats: int = Query(default=1, ge=1, le=8),
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[RideSummaryResponse]:
    """List scheduled rides with optional spatial origin and campus destination filters."""
    return ride_service.list_rides(
        db,
        viewer_id=current_user.user_id,
        origin_lat=origin_lat,
        origin_lon=origin_lon,
        radius_m=radius_m,
        toward_campus=toward_campus,
        university_id=current_user.university_id,
        departure_after=departure_after,
        departure_before=departure_before,
        min_seats=min_seats,
        limit=limit,
        offset=offset,
    )


@router.get("/mine", response_model=MyRidesResponse)
def get_my_rides(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MyRidesResponse:
    """Return the authenticated user's driver and passenger ride history."""
    return ride_service.get_my_rides(db, current_user.user_id)


@router.get("/{ride_id}", response_model=RideDetailResponse)
def get_ride(
    ride_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RideDetailResponse:
    """Return full details for a single ride."""
    return ride_service.get_ride_details(db, ride_id, viewer_id=current_user.user_id)


@router.patch("/{ride_id}", response_model=RideDetailResponse)
def update_ride(
    ride_id: int,
    payload: RideUpdateRequest,
    current_user: User = Depends(require_driver),
    db: Session = Depends(get_db),
) -> RideDetailResponse:
    """Edit departure time, price, or max detour while a ride is Scheduled."""
    return ride_service.update_ride(db, ride_id, current_user.user_id, payload)


@router.post("/{ride_id}/start", response_model=RideDetailResponse)
def start_ride(
    ride_id: int,
    current_user: User = Depends(require_driver),
    db: Session = Depends(get_db),
) -> RideDetailResponse:
    """Start a Scheduled ride."""
    return ride_service.start_ride(db, ride_id, current_user.user_id)


@router.post("/{ride_id}/complete", response_model=RideDetailResponse)
def complete_ride(
    ride_id: int,
    current_user: User = Depends(require_driver),
    db: Session = Depends(get_db),
) -> RideDetailResponse:
    """Mark an InProgress ride as Completed."""
    return ride_service.complete_ride(db, ride_id, current_user.user_id)


@router.post("/{ride_id}/cancel", response_model=RideDetailResponse)
def cancel_ride(
    ride_id: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_driver),
    db: Session = Depends(get_db),
) -> RideDetailResponse:
    """Cancel a Scheduled ride and notify affected passengers."""
    return ride_service.cancel_ride(
        db,
        ride_id,
        current_user.user_id,
        background_tasks=background_tasks,
    )


@router.get("/{ride_id}/passengers", response_model=list[ConfirmedPassengerItem])
def list_ride_passengers(
    ride_id: int,
    current_user: User = Depends(require_driver),
    db: Session = Depends(get_db),
) -> list[ConfirmedPassengerItem]:
    """List confirmed passengers on a ride owned by the current driver."""
    return ride_service.list_confirmed_passengers(db, ride_id, current_user.user_id)

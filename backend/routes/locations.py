from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from Models.User import User
from core.deps import get_current_user
from db.database import get_db
from schemas.auth import MessageResponse
from schemas.location import LocationCreateRequest, LocationResponse
from services import location_service


router = APIRouter(prefix="/api/v1/locations", tags=["locations"])


@router.get("", response_model=list[LocationResponse])
def search_locations(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lon: float = Query(..., ge=-180.0, le=180.0),
    radius: int = Query(default=5000, ge=100, le=50000),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[LocationResponse]:
    """Find saved public/campus and own locations within radius metres of (lat, lon)."""
    return location_service.find_nearby_locations(
        db,
        user_id=current_user.user_id,
        latitude=lat,
        longitude=lon,
        radius_m=radius,
    )


@router.get("/campuses", response_model=list[LocationResponse])
def list_campuses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[LocationResponse]:
    """List campus gate locations for the user's university."""
    return location_service.get_campus_locations(db, university_id=current_user.university_id)


@router.post("", response_model=LocationResponse, status_code=status.HTTP_201_CREATED)
def create_location(
    payload: LocationCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LocationResponse:
    """Create a reusable location owned by the current user."""
    return location_service.create_location(db, current_user.user_id, payload)


@router.delete("/{location_id}", response_model=MessageResponse)
def delete_location(
    location_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Delete an owned location that is not referenced by rides or requests."""
    location_service.delete_location(db, location_id, current_user.user_id)
    return MessageResponse(message="Location deleted.")

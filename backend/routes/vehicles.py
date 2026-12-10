from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from Models.User import User
from core.deps import get_current_user
from db.database import get_db
from schemas.vehicle import (
    VehicleCreateRequest,
    VehicleResponse,
    VehicleUpdateRequest,
)
from services import vehicle_service


router = APIRouter(prefix="/api/v1/vehicles", tags=["vehicles"])


@router.get("", response_model=list[VehicleResponse])
def list_vehicles(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[VehicleResponse]:
    """List all vehicles owned by the current user."""
    return vehicle_service.list_my_vehicles(db, current_user.user_id)


@router.post("", response_model=VehicleResponse, status_code=status.HTTP_201_CREATED)
def create_vehicle(
    payload: VehicleCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VehicleResponse:
    """Register a vehicle for the current user."""
    return vehicle_service.create_vehicle(db, current_user.user_id, payload)


@router.patch("/{vehicle_id}", response_model=VehicleResponse)
def update_vehicle(
    vehicle_id: int,
    payload: VehicleUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VehicleResponse:
    """Update an owned vehicle."""
    return vehicle_service.update_vehicle(db, vehicle_id, current_user.user_id, payload)


@router.delete("/{vehicle_id}", response_model=VehicleResponse)
def delete_vehicle(
    vehicle_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VehicleResponse:
    """Soft-deactivate an owned vehicle."""
    return vehicle_service.deactivate_vehicle(db, vehicle_id, current_user.user_id)

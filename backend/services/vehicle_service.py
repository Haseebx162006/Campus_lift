from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from Models.Vehicle import Vehicle
from repositories import vehicle_repo
from schemas.vehicle import (
    VehicleCreateRequest,
    VehicleResponse,
    VehicleUpdateRequest,
)


def to_vehicle_response(vehicle: Vehicle) -> VehicleResponse:
    """Convert a Vehicle ORM row into VehicleResponse."""
    return VehicleResponse(
        vehicle_id=vehicle.vehicle_id,
        owner_id=vehicle.owner_id,
        make_model=vehicle.make_model,
        color=vehicle.color,
        plate_number=vehicle.plate_number,
        passenger_seats=int(vehicle.passenger_seats),
        is_active=bool(vehicle.is_active),
    )


def get_owned_vehicle(db: Session, vehicle_id: int, owner_id: int) -> Vehicle:
    """Load a vehicle and verify ownership."""
    vehicle = vehicle_repo.get_vehicle_by_id(db, vehicle_id)
    if vehicle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")
    if vehicle.owner_id != owner_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your vehicle.")
    return vehicle


def list_my_vehicles(db: Session, owner_id: int) -> list[VehicleResponse]:
    """List all vehicles belonging to the current user."""
    return [to_vehicle_response(v) for v in vehicle_repo.list_vehicles_by_owner(db, owner_id)]


def create_vehicle(
    db: Session,
    owner_id: int,
    payload: VehicleCreateRequest,
) -> VehicleResponse:
    """Create a new vehicle for owner_id."""
    if vehicle_repo.get_vehicle_by_plate(db, payload.plate_number) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A vehicle with this plate number already exists.",
        )

    vehicle = Vehicle(
        owner_id=owner_id,
        make_model=payload.make_model.strip(),
        color=payload.color.strip() if payload.color else None,
        plate_number=payload.plate_number,
        passenger_seats=payload.passenger_seats,
        is_active=True,
    )
    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)
    return to_vehicle_response(vehicle)


def update_vehicle(
    db: Session,
    vehicle_id: int,
    owner_id: int,
    payload: VehicleUpdateRequest,
) -> VehicleResponse:
    """Update an owned vehicle while protecting active rides."""
    vehicle = get_owned_vehicle(db, vehicle_id, owner_id)
    active_max_seats = vehicle_repo.has_active_rides_for_vehicle(db, vehicle_id)

    if payload.is_active is False and active_max_seats > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot deactivate a vehicle with active rides.",
        )

    if payload.passenger_seats is not None and payload.passenger_seats < active_max_seats:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Seat capacity cannot be less than seats on active rides.",
        )

    updates = payload.model_dump(exclude_unset=True)
    for field_name, value in updates.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(vehicle, field_name, value)

    db.commit()
    db.refresh(vehicle)
    return to_vehicle_response(vehicle)


def deactivate_vehicle(db: Session, vehicle_id: int, owner_id: int) -> VehicleResponse:
    """Soft-deactivate an owned vehicle if it has no active rides."""
    vehicle = get_owned_vehicle(db, vehicle_id, owner_id)
    if vehicle_repo.has_active_rides_for_vehicle(db, vehicle_id) > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot deactivate a vehicle with active rides.",
        )

    vehicle.is_active = False
    db.commit()
    db.refresh(vehicle)
    return to_vehicle_response(vehicle)

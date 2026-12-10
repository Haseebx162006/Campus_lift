from sqlalchemy.orm import Session

from Models.Ride import Ride
from Models.Vehicle import Vehicle


def list_vehicles_by_owner(db: Session, owner_id: int) -> list[Vehicle]:
    """Return all vehicles owned by owner_id."""
    return (
        db.query(Vehicle)
        .filter(Vehicle.owner_id == owner_id)
        .order_by(Vehicle.vehicle_id.desc())
        .all()
    )


def get_vehicle_by_id(db: Session, vehicle_id: int) -> Vehicle | None:
    """Return a vehicle by ID."""
    return db.query(Vehicle).filter(Vehicle.vehicle_id == vehicle_id).first()


def get_vehicle_by_plate(db: Session, plate_number: str) -> Vehicle | None:
    """Return a vehicle by plate_number."""
    return db.query(Vehicle).filter(Vehicle.plate_number == plate_number).first()


def has_active_rides_for_vehicle(db: Session, vehicle_id: int) -> int:
    """Return the highest total_seats among active rides using vehicle_id, or 0."""
    active_ride = (
        db.query(Ride.total_seats)
        .filter(
            Ride.vehicle_id == vehicle_id,
            Ride.status.in_(["Scheduled", "InProgress"]),
        )
        .order_by(Ride.total_seats.desc())
        .first()
    )
    return int(active_ride[0]) if active_ride else 0

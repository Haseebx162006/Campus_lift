from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from repositories import location_repo
from schemas.location import LocationCreateRequest, LocationResponse


def to_location_response(row: dict) -> LocationResponse:
    """Convert a location query row dictionary into LocationResponse."""
    return LocationResponse(
        location_id=row["location_id"],
        owner_user_id=row["owner_user_id"],
        university_id=row["university_id"],
        name=row["name"],
        address_line=row["address_line"],
        latitude=float(row["latitude"]),
        longitude=float(row["longitude"]),
        is_campus=bool(row["is_campus"]),
        distance_m=row.get("distance_m"),
    )


def find_nearby_locations(
    db: Session,
    *,
    user_id: int,
    latitude: float,
    longitude: float,
    radius_m: int,
) -> list[LocationResponse]:
    """Search nearby public/campus and user-owned locations within radius_m."""
    rows = location_repo.search_nearby_locations(
        db,
        user_id=user_id,
        latitude=latitude,
        longitude=longitude,
        radius_m=float(radius_m),
    )
    return [to_location_response(row) for row in rows]


def get_campus_locations(db: Session, university_id: int | None = None) -> list[LocationResponse]:
    """List campus locations for a university."""
    rows = location_repo.list_campus_locations(db, university_id=university_id)
    return [to_location_response(row) for row in rows]


def create_location(
    db: Session,
    user_id: int,
    payload: LocationCreateRequest,
) -> LocationResponse:
    """Save a new geographic location owned by user_id."""
    row = location_repo.insert_location(
        db,
        owner_user_id=user_id,
        name=payload.name.strip(),
        address_line=payload.address_line.strip() if payload.address_line else None,
        latitude=payload.latitude,
        longitude=payload.longitude,
    )
    return to_location_response(row)


def delete_location(db: Session, location_id: int, user_id: int) -> None:
    """Delete an owned location if it is not referenced by any ride or request."""
    location = location_repo.get_location_by_id(db, location_id)
    if location is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Location not found.")

    if location.owner_user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own locations.",
        )

    if location_repo.is_location_referenced(db, location_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Location is in use and cannot be deleted.",
        )

    db.delete(location)
    db.commit()

from sqlalchemy import or_, text
from sqlalchemy.orm import Session

from Models.FavoriteRoute import FavoriteRoute
from Models.Location import Location
from Models.Ride import Ride
from Models.RideRequest import RideRequest
from Models.RideWaypoint import RideWaypoint


def search_nearby_locations(
    db: Session,
    *,
    user_id: int,
    latitude: float,
    longitude: float,
    radius_m: float,
) -> list[dict]:
    """Return public/campus or user-owned locations within radius_m."""
    query = text(
        """
        SELECT TOP (50)
            location_id,
            owner_user_id,
            university_id,
            name,
            address_line,
            CAST(latitude AS FLOAT) AS latitude,
            CAST(longitude AS FLOAT) AS longitude,
            is_campus,
            CAST(ROUND(geo.STDistance(geography::Point(:lat, :lon, 4326)), 0) AS INT) AS distance_m
        FROM dbo.locations
        WHERE (owner_user_id IS NULL OR owner_user_id = :user_id)
          AND geo.STDistance(geography::Point(:lat, :lon, 4326)) <= :radius_m
        ORDER BY geo.STDistance(geography::Point(:lat, :lon, 4326)) ASC
        """
    )
    rows = db.execute(
        query,
        {"lat": latitude, "lon": longitude, "radius_m": radius_m, "user_id": user_id},
    ).mappings()
    return [dict(row) for row in rows]


def list_campus_locations(db: Session, university_id: int | None = None) -> list[dict]:
    """Return campus gate locations, optionally filtered by university_id."""
    query = text(
        """
        SELECT
            location_id,
            owner_user_id,
            university_id,
            name,
            address_line,
            CAST(latitude AS FLOAT) AS latitude,
            CAST(longitude AS FLOAT) AS longitude,
            is_campus
        FROM dbo.locations
        WHERE is_campus = 1
          AND (:university_id IS NULL OR university_id = :university_id)
        ORDER BY name ASC
        """
    )
    rows = db.execute(query, {"university_id": university_id}).mappings()
    return [dict(row) for row in rows]


def insert_location(
    db: Session,
    *,
    owner_user_id: int,
    name: str,
    address_line: str | None,
    latitude: float,
    longitude: float,
) -> dict:
    """Insert a user location with SQL Server GEOGRAPHY point populated."""
    query = text(
        """
        INSERT INTO dbo.locations
            (owner_user_id, university_id, name, address_line, latitude, longitude, geo, is_campus)
        OUTPUT
            INSERTED.location_id,
            INSERTED.owner_user_id,
            INSERTED.university_id,
            INSERTED.name,
            INSERTED.address_line,
            CAST(INSERTED.latitude AS FLOAT) AS latitude,
            CAST(INSERTED.longitude AS FLOAT) AS longitude,
            INSERTED.is_campus
        VALUES
            (:owner_user_id, NULL, :name, :address_line, :lat, :lon,
             geography::Point(:lat, :lon, 4326), 0)
        """
    )
    row = db.execute(
        query,
        {
            "owner_user_id": owner_user_id,
            "name": name,
            "address_line": address_line,
            "lat": latitude,
            "lon": longitude,
        },
    ).mappings().one()
    db.commit()
    return dict(row)


def get_location_by_id(db: Session, location_id: int) -> Location | None:
    """Return a Location row by primary key."""
    return db.query(Location).filter(Location.location_id == location_id).first()


def is_location_referenced(db: Session, location_id: int) -> bool:
    """Return True if location_id is used in any ride, waypoint, request, or favorite."""
    if (
        db.query(Ride.ride_id)
        .filter(
            or_(
                Ride.origin_location_id == location_id,
                Ride.destination_location_id == location_id,
            )
        )
        .first()
        is not None
    ):
        return True

    if (
        db.query(RideWaypoint.waypoint_id)
        .filter(RideWaypoint.location_id == location_id)
        .first()
        is not None
    ):
        return True

    if (
        db.query(RideRequest.request_id)
        .filter(
            or_(
                RideRequest.pickup_location_id == location_id,
                RideRequest.dropoff_location_id == location_id,
            )
        )
        .first()
        is not None
    ):
        return True

    return (
        db.query(FavoriteRoute.favorite_route_id)
        .filter(
            or_(
                FavoriteRoute.origin_location_id == location_id,
                FavoriteRoute.destination_location_id == location_id,
            )
        )
        .first()
        is not None
    )

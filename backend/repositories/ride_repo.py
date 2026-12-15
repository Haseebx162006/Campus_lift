from datetime import datetime
from sqlalchemy import text
from sqlalchemy.orm import Session

from Models.Location import Location
from Models.Ride import Ride
from Models.RidePassenger import RidePassenger
from Models.RideWaypoint import RideWaypoint
from Models.Vehicle import Vehicle
from repositories.proc_helper import execute_proc_with_deadlock_retry
from schemas.ride import WaypointInput


def get_accessible_locations_map(
    db: Session,
    location_ids: list[int],
    user_id: int,
) -> dict[int, Location]:
    """Load locations that exist and are public or owned by user_id."""
    rows = (
        db.query(Location)
        .filter(
            Location.location_id.in_(location_ids),
            (Location.owner_user_id.is_(None)) | (Location.owner_user_id == user_id),
        )
        .all()
    )
    return {row.location_id: row for row in rows}


def get_active_owned_vehicle(db: Session, vehicle_id: int, driver_id: int) -> Vehicle | None:
    """Return vehicle_id if it is active and owned by driver_id."""
    return (
        db.query(Vehicle)
        .filter(
            Vehicle.vehicle_id == vehicle_id,
            Vehicle.owner_id == driver_id,
            Vehicle.is_active == True,  # noqa: E712
        )
        .first()
    )


def insert_ride_with_waypoints(
    db: Session,
    *,
    driver_id: int,
    vehicle_id: int,
    origin_location_id: int,
    destination_location_id: int,
    departure_time: datetime,
    total_seats: int,
    price_per_seat: float,
    max_detour_m: int,
    route_wkt: str,
    route_distance_m: int,
    waypoints: list[WaypointInput],
) -> int:
    """Insert a Scheduled ride with route_line and ordered waypoints."""
    insert_sql = text(
        """
        INSERT INTO dbo.rides (
            driver_id, vehicle_id, origin_location_id, destination_location_id,
            departure_time, total_seats, available_seats, price_per_seat,
            status, route_line, route_distance_m, max_detour_m
        )
        OUTPUT INSERTED.ride_id
        VALUES (
            :driver_id, :vehicle_id, :origin_id, :dest_id,
            :departure_time, :total_seats, :total_seats, :price_per_seat,
            'Scheduled', geography::STGeomFromText(:route_wkt, 4326), :route_distance_m, :max_detour_m
        )
        """
    )
    ride_id = int(
        db.execute(
            insert_sql,
            {
                "driver_id": driver_id,
                "vehicle_id": vehicle_id,
                "origin_id": origin_location_id,
                "dest_id": destination_location_id,
                "departure_time": departure_time,
                "total_seats": total_seats,
                "price_per_seat": price_per_seat,
                "route_wkt": route_wkt,
                "route_distance_m": route_distance_m,
                "max_detour_m": max_detour_m,
            },
        ).scalar_one()
    )

    for index, wp in enumerate(waypoints, start=1):
        db.add(
            RideWaypoint(
                ride_id=ride_id,
                location_id=wp.location_id,
                sequence_no=index,
                eta_offset_min=wp.eta_offset_min,
            )
        )

    db.commit()
    return ride_id


def list_scheduled_rides(
    db: Session,
    *,
    origin_lat: float | None,
    origin_lon: float | None,
    radius_m: int,
    toward_campus: bool,
    university_id: int | None,
    departure_after: datetime | None,
    departure_before: datetime | None,
    min_seats: int,
    limit: int,
    offset: int,
) -> list[dict]:
    """Query scheduled rides with optional origin radius and campus filters."""
    conditions = [
        "r.status = 'Scheduled'",
        "r.available_seats >= :min_seats",
    ]
    params: dict[str, object] = {
        "min_seats": min_seats,
        "offset": offset,
        "limit": limit,
    }
    if departure_after is not None:
        conditions.append("r.departure_time >= :departure_after")
        params["departure_after"] = departure_after
    if departure_before is not None:
        conditions.append("r.departure_time <= :departure_before")
        params["departure_before"] = departure_before
    if toward_campus:
        conditions.append("(ld.is_campus = 1 AND ld.university_id = :university_id)")
        params["university_id"] = university_id
    if origin_lat is not None and origin_lon is not None:
        conditions.append(
            "lo.geo.STDistance(geography::Point(:origin_lat, :origin_lon, 4326)) <= :radius_m"
        )
        params["origin_lat"] = origin_lat
        params["origin_lon"] = origin_lon
        params["radius_m"] = radius_m

    where_clause = "\n          AND ".join(conditions)
    sql = text(
        f"""
        SELECT
            r.ride_id,
            r.driver_id,
            COALESCE(up.full_name, u.email) AS driver_name,
            CAST(up.rating_avg AS FLOAT) AS driver_rating,
            r.departure_time,
            r.total_seats,
            r.available_seats,
            CAST(r.price_per_seat AS FLOAT) AS price_per_seat,
            r.status,
            r.route_distance_m,
            r.max_detour_m,
            lo.location_id AS origin_id,
            lo.name AS origin_name,
            CAST(lo.latitude AS FLOAT) AS origin_latitude,
            CAST(lo.longitude AS FLOAT) AS origin_longitude,
            lo.is_campus AS origin_is_campus,
            ld.location_id AS dest_id,
            ld.name AS dest_name,
            CAST(ld.latitude AS FLOAT) AS dest_latitude,
            CAST(ld.longitude AS FLOAT) AS dest_longitude,
            ld.is_campus AS dest_is_campus
        FROM dbo.rides r
        JOIN dbo.users u ON u.user_id = r.driver_id
        LEFT JOIN dbo.user_profiles up ON up.user_id = r.driver_id
        JOIN dbo.locations lo ON lo.location_id = r.origin_location_id
        JOIN dbo.locations ld ON ld.location_id = r.destination_location_id
        WHERE {where_clause}
        ORDER BY r.departure_time ASC
        OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
        """
    )
    rows = db.execute(sql, params).mappings()
    return [dict(row) for row in rows]


def get_ride_detail_row(db: Session, ride_id: int) -> dict | None:
    """Fetch ride, driver, vehicle, and endpoint columns for ride_id."""
    sql = text(
        """
        SELECT
            r.ride_id,
            r.driver_id,
            COALESCE(up.full_name, u.email) AS driver_name,
            CAST(up.rating_avg AS FLOAT) AS driver_rating,
            r.departure_time,
            r.total_seats,
            r.available_seats,
            CAST(r.price_per_seat AS FLOAT) AS price_per_seat,
            r.status,
            r.route_distance_m,
            r.max_detour_m,
            r.vehicle_id,
            v.make_model AS vehicle_make_model,
            v.color AS vehicle_color,
            v.plate_number AS vehicle_plate_number,
            lo.location_id AS origin_id,
            lo.name AS origin_name,
            CAST(lo.latitude AS FLOAT) AS origin_latitude,
            CAST(lo.longitude AS FLOAT) AS origin_longitude,
            lo.is_campus AS origin_is_campus,
            ld.location_id AS dest_id,
            ld.name AS dest_name,
            CAST(ld.latitude AS FLOAT) AS dest_latitude,
            CAST(ld.longitude AS FLOAT) AS dest_longitude,
            ld.is_campus AS dest_is_campus
        FROM dbo.rides r
        JOIN dbo.users u ON u.user_id = r.driver_id
        LEFT JOIN dbo.user_profiles up ON up.user_id = r.driver_id
        JOIN dbo.vehicles v ON v.vehicle_id = r.vehicle_id
        JOIN dbo.locations lo ON lo.location_id = r.origin_location_id
        JOIN dbo.locations ld ON ld.location_id = r.destination_location_id
        WHERE r.ride_id = :ride_id
        """
    )
    row = db.execute(sql, {"ride_id": ride_id}).mappings().first()
    return dict(row) if row else None


def get_ride_waypoints(db: Session, ride_id: int) -> list[dict]:
    """Return ordered waypoints with location info for ride_id."""
    sql = text(
        """
        SELECT
            rw.waypoint_id,
            rw.sequence_no,
            rw.eta_offset_min,
            l.location_id,
            l.name,
            CAST(l.latitude AS FLOAT) AS latitude,
            CAST(l.longitude AS FLOAT) AS longitude,
            l.is_campus
        FROM dbo.ride_waypoints rw
        JOIN dbo.locations l ON l.location_id = rw.location_id
        WHERE rw.ride_id = :ride_id
        ORDER BY rw.sequence_no ASC
        """
    )
    return [dict(row) for row in db.execute(sql, {"ride_id": ride_id}).mappings()]


def get_ride_row(db: Session, ride_id: int) -> Ride | None:
    """Return raw Ride ORM object."""
    return db.query(Ride).filter(Ride.ride_id == ride_id).first()


def is_confirmed_passenger(db: Session, ride_id: int, user_id: int) -> bool:
    """Return True if user_id has a Confirmed booking on ride_id."""
    return (
        db.query(RidePassenger.ride_passenger_id)
        .filter(
            RidePassenger.ride_id == ride_id,
            RidePassenger.passenger_id == user_id,
            RidePassenger.status == "Confirmed",
        )
        .first()
        is not None
    )


def update_scheduled_ride(
    db: Session,
    ride_id: int,
    driver_id: int,
    *,
    departure_time: datetime | None,
    price_per_seat: float | None,
    max_detour_m: int | None,
) -> bool:
    """Update editable fields on a Scheduled ride owned by driver_id."""
    result = db.execute(
        text(
            """
            UPDATE dbo.rides
            SET departure_time = COALESCE(:departure_time, departure_time),
                price_per_seat = COALESCE(:price_per_seat, price_per_seat),
                max_detour_m = COALESCE(:max_detour_m, max_detour_m)
            WHERE ride_id = :ride_id
              AND driver_id = :driver_id
              AND status = 'Scheduled'
            """
        ),
        {
            "ride_id": ride_id,
            "driver_id": driver_id,
            "departure_time": departure_time,
            "price_per_seat": price_per_seat,
            "max_detour_m": max_detour_m,
        },
    )
    db.commit()
    return result.rowcount > 0


def start_ride(db: Session, ride_id: int, driver_id: int) -> bool:
    """Transition a Scheduled ride to InProgress and expire leftover Pending requests."""
    result = db.execute(
        text(
            """
            UPDATE dbo.rides
            SET status = 'InProgress'
            WHERE ride_id = :ride_id
              AND driver_id = :driver_id
              AND status = 'Scheduled'
            """
        ),
        {"ride_id": ride_id, "driver_id": driver_id},
    )
    if result.rowcount == 0:
        db.rollback()
        return False

    db.execute(
        text(
            """
            UPDATE dbo.ride_requests
            SET status = 'Expired', responded_at = SYSUTCDATETIME()
            WHERE ride_id = :ride_id AND status = 'Pending'
            """
        ),
        {"ride_id": ride_id},
    )
    db.commit()
    return True


def complete_ride(db: Session, ride_id: int, driver_id: int) -> bool:
    """Transition an InProgress ride to Completed and mark Confirmed passengers Completed."""
    result = db.execute(
        text(
            """
            UPDATE dbo.rides
            SET status = 'Completed'
            WHERE ride_id = :ride_id
              AND driver_id = :driver_id
              AND status = 'InProgress'
            """
        ),
        {"ride_id": ride_id, "driver_id": driver_id},
    )
    if result.rowcount == 0:
        db.rollback()
        return False

    db.execute(
        text(
            """
            UPDATE dbo.ride_passengers
            SET status = 'Completed'
            WHERE ride_id = :ride_id AND status = 'Confirmed'
            """
        ),
        {"ride_id": ride_id},
    )
    db.commit()
    return True


def cancel_ride_via_proc(db: Session, ride_id: int, driver_id: int) -> None:
    """Call usp_CancelRide with deadlock retry (SQL Server error 1205)."""
    execute_proc_with_deadlock_retry(
        db,
        "EXEC dbo.usp_CancelRide @ride_id = :ride_id, @driver_id = :driver_id",
        {"ride_id": ride_id, "driver_id": driver_id},
    )


def get_confirmed_passengers(db: Session, ride_id: int) -> list[dict]:
    """Return confirmed passengers and their pickup/dropoff locations for ride_id."""
    sql = text(
        """
        SELECT
            rp.ride_passenger_id,
            rp.passenger_id,
            up.full_name,
            up.phone,
            rp.seats_booked,
            CAST(rp.fare_amount AS FLOAT) AS fare_amount,
            lp.location_id AS pickup_id,
            lp.name AS pickup_name,
            CAST(lp.latitude AS FLOAT) AS pickup_latitude,
            CAST(lp.longitude AS FLOAT) AS pickup_longitude,
            lp.is_campus AS pickup_is_campus,
            ld.location_id AS dropoff_id,
            ld.name AS dropoff_name,
            CAST(ld.latitude AS FLOAT) AS dropoff_latitude,
            CAST(ld.longitude AS FLOAT) AS dropoff_longitude,
            ld.is_campus AS dropoff_is_campus
        FROM dbo.ride_passengers rp
        JOIN dbo.ride_requests rr ON rr.request_id = rp.request_id
        JOIN dbo.user_profiles up ON up.user_id = rp.passenger_id
        JOIN dbo.locations lp ON lp.location_id = rr.pickup_location_id
        JOIN dbo.locations ld ON ld.location_id = rr.dropoff_location_id
        WHERE rp.ride_id = :ride_id AND rp.status = 'Confirmed'
        ORDER BY rp.confirmed_at ASC
        """
    )
    return [dict(row) for row in db.execute(sql, {"ride_id": ride_id}).mappings()]


def get_user_ride_history(db: Session, user_id: int) -> tuple[list[dict], list[dict]]:
    """Return (as_driver, as_passenger) ride summary rows for user_id."""
    base_select = """
        SELECT
            r.ride_id,
            r.driver_id,
            COALESCE(up.full_name, u.email) AS driver_name,
            CAST(up.rating_avg AS FLOAT) AS driver_rating,
            r.departure_time,
            r.total_seats,
            r.available_seats,
            CAST(r.price_per_seat AS FLOAT) AS price_per_seat,
            r.status,
            r.route_distance_m,
            r.max_detour_m,
            lo.location_id AS origin_id,
            lo.name AS origin_name,
            CAST(lo.latitude AS FLOAT) AS origin_latitude,
            CAST(lo.longitude AS FLOAT) AS origin_longitude,
            lo.is_campus AS origin_is_campus,
            ld.location_id AS dest_id,
            ld.name AS dest_name,
            CAST(ld.latitude AS FLOAT) AS dest_latitude,
            CAST(ld.longitude AS FLOAT) AS dest_longitude,
            ld.is_campus AS dest_is_campus
        FROM dbo.rides r
        JOIN dbo.users u ON u.user_id = r.driver_id
        LEFT JOIN dbo.user_profiles up ON up.user_id = r.driver_id
        JOIN dbo.locations lo ON lo.location_id = r.origin_location_id
        JOIN dbo.locations ld ON ld.location_id = r.destination_location_id
    """
    driver_rows = (
        db.execute(
            text(f"{base_select} WHERE r.driver_id = :user_id ORDER BY r.departure_time DESC"),
            {"user_id": user_id},
        )
        .mappings()
        .all()
    )
    passenger_rows = (
        db.execute(
            text(
                f"{base_select} "
                "JOIN dbo.ride_passengers rp ON rp.ride_id = r.ride_id "
                "WHERE rp.passenger_id = :user_id "
                "ORDER BY r.departure_time DESC"
            ),
            {"user_id": user_id},
        )
        .mappings()
        .all()
    )
    return [dict(row) for row in driver_rows], [dict(row) for row in passenger_rows]


def get_ride_cancel_email_context(db: Session, ride_id: int) -> dict | None:
    """Fetch ride summary and affected pending/accepted passenger emails before cancellation."""
    ride_row = (
        db.execute(
            text(
                """
                SELECT
                    r.ride_id,
                    r.departure_time,
                    COALESCE(up.full_name, u.email) AS driver_name,
                    lo.name AS origin_name,
                    ld.name AS destination_name
                FROM dbo.rides r
                JOIN dbo.users u ON u.user_id = r.driver_id
                LEFT JOIN dbo.user_profiles up ON up.user_id = r.driver_id
                JOIN dbo.locations lo ON lo.location_id = r.origin_location_id
                JOIN dbo.locations ld ON ld.location_id = r.destination_location_id
                WHERE r.ride_id = :ride_id
                """
            ),
            {"ride_id": ride_id},
        )
        .mappings()
        .first()
    )
    if ride_row is None:
        return None

    passengers = [
        dict(row)
        for row in db.execute(
            text(
                """
                SELECT DISTINCT
                    u.email AS passenger_email,
                    COALESCE(up.full_name, u.email) AS passenger_name
                FROM dbo.ride_requests rr
                JOIN dbo.users u ON u.user_id = rr.passenger_id
                LEFT JOIN dbo.user_profiles up ON up.user_id = rr.passenger_id
                WHERE rr.ride_id = :ride_id
                  AND rr.status IN ('Pending', 'Accepted')
                """
            ),
            {"ride_id": ride_id},
        ).mappings()
    ]
    return {
        **dict(ride_row),
        "passengers": passengers,
    }

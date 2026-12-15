from sqlalchemy import text
from sqlalchemy.orm import Session

from Models.RideRequest import RideRequest
from repositories.proc_helper import execute_proc_with_deadlock_retry


def get_ride_scoring_context(db: Session, ride_id: int) -> dict | None:
    """Fetch ride route metadata needed to compute request match_score and detour_m."""
    row = (
        db.execute(
            text(
                """
                SELECT
                    ride_id,
                    departure_time,
                    max_detour_m,
                    route_distance_m,
                    route_line.STAsText() AS route_wkt
                FROM dbo.rides
                WHERE ride_id = :ride_id
                """
            ),
            {"ride_id": ride_id},
        )
        .mappings()
        .first()
    )
    return dict(row) if row else None


def create_request_via_proc(
    db: Session,
    *,
    ride_id: int,
    passenger_id: int,
    pickup_location_id: int,
    dropoff_location_id: int,
    seats_requested: int,
    match_score: float | None,
    detour_m: int | None,
    message: str | None,
) -> int:
    """Execute usp_CreateRideRequest and return the created request_id."""
    request_id = execute_proc_with_deadlock_retry(
        db,
        """
        EXEC dbo.usp_CreateRideRequest
            @ride_id = :ride_id,
            @passenger_id = :passenger_id,
            @pickup_location_id = :pickup_location_id,
            @dropoff_location_id = :dropoff_location_id,
            @seats_requested = :seats_requested,
            @match_score = :match_score,
            @detour_m = :detour_m,
            @message = :message
        """,
        {
            "ride_id": ride_id,
            "passenger_id": passenger_id,
            "pickup_location_id": pickup_location_id,
            "dropoff_location_id": dropoff_location_id,
            "seats_requested": seats_requested,
            "match_score": match_score,
            "detour_m": detour_m,
            "message": message,
        },
        fetch_scalar=True,
    )
    return int(request_id)


def accept_request_via_proc(db: Session, request_id: int, driver_id: int) -> None:
    """Execute usp_AcceptRideRequest with deadlock retry."""
    execute_proc_with_deadlock_retry(
        db,
        "EXEC dbo.usp_AcceptRideRequest @request_id = :request_id, @driver_id = :driver_id",
        {"request_id": request_id, "driver_id": driver_id},
    )


def reject_request_via_proc(db: Session, request_id: int, driver_id: int) -> None:
    """Execute usp_RejectRideRequest with deadlock retry."""
    execute_proc_with_deadlock_retry(
        db,
        "EXEC dbo.usp_RejectRideRequest @request_id = :request_id, @driver_id = :driver_id",
        {"request_id": request_id, "driver_id": driver_id},
    )


def cancel_booking_via_proc(db: Session, request_id: int, passenger_id: int) -> None:
    """Execute usp_CancelBooking with deadlock retry."""
    execute_proc_with_deadlock_retry(
        db,
        "EXEC dbo.usp_CancelBooking @request_id = :request_id, @passenger_id = :passenger_id",
        {"request_id": request_id, "passenger_id": passenger_id},
    )


def get_request_by_id(db: Session, request_id: int) -> RideRequest | None:
    """Return a RideRequest row by primary key."""
    return db.query(RideRequest).filter(RideRequest.request_id == request_id).first()


def list_incoming_requests(db: Session, driver_id: int) -> list[dict]:
    """Return pending requests across Scheduled rides owned by driver_id."""
    sql = text(
        """
        SELECT
            rr.request_id,
            rr.ride_id,
            r.departure_time,
            rr.passenger_id,
            COALESCE(up.full_name, u.email) AS passenger_name,
            CAST(up.rating_avg AS FLOAT) AS passenger_rating,
            rr.seats_requested,
            CAST(rr.match_score AS FLOAT) AS match_score,
            rr.detour_m,
            rr.message,
            rr.created_at,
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
        FROM dbo.ride_requests rr
        JOIN dbo.rides r ON r.ride_id = rr.ride_id
        JOIN dbo.users u ON u.user_id = rr.passenger_id
        LEFT JOIN dbo.user_profiles up ON up.user_id = rr.passenger_id
        JOIN dbo.locations lp ON lp.location_id = rr.pickup_location_id
        JOIN dbo.locations ld ON ld.location_id = rr.dropoff_location_id
        WHERE r.driver_id = :driver_id
          AND rr.status = 'Pending'
          AND r.status = 'Scheduled'
        ORDER BY r.departure_time ASC, rr.created_at ASC
        """
    )
    return [dict(row) for row in db.execute(sql, {"driver_id": driver_id}).mappings()]


def list_passenger_requests(db: Session, passenger_id: int) -> list[dict]:
    """Return outgoing ride requests created by passenger_id."""
    sql = text(
        """
        SELECT
            rr.request_id,
            rr.ride_id,
            r.departure_time,
            r.status AS ride_status,
            r.driver_id,
            COALESCE(up.full_name, u.email) AS driver_name,
            CAST(r.price_per_seat AS FLOAT) AS price_per_seat,
            rr.seats_requested,
            CAST(rr.match_score AS FLOAT) AS match_score,
            rr.detour_m,
            rr.message,
            rr.status,
            rr.created_at,
            rr.responded_at,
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
        FROM dbo.ride_requests rr
        JOIN dbo.rides r ON r.ride_id = rr.ride_id
        JOIN dbo.users u ON u.user_id = r.driver_id
        LEFT JOIN dbo.user_profiles up ON up.user_id = r.driver_id
        JOIN dbo.locations lp ON lp.location_id = rr.pickup_location_id
        JOIN dbo.locations ld ON ld.location_id = rr.dropoff_location_id
        WHERE rr.passenger_id = :passenger_id
        ORDER BY rr.created_at DESC
        """
    )
    return [dict(row) for row in db.execute(sql, {"passenger_id": passenger_id}).mappings()]


def get_request_email_context(db: Session, request_id: int) -> dict | None:
    """Return participant emails, names, and route details for a ride request."""
    sql = text(
        """
        SELECT
            rr.request_id,
            rr.ride_id,
            rr.seats_requested,
            CAST(rr.match_score AS FLOAT) AS match_score,
            r.departure_time,
            ud.email AS driver_email,
            COALESCE(upd.full_name, ud.email) AS driver_name,
            up.email AS passenger_email,
            COALESCE(upp.full_name, up.email) AS passenger_name,
            lp.name AS pickup_name,
            ld.name AS dropoff_name
        FROM dbo.ride_requests rr
        JOIN dbo.rides r ON r.ride_id = rr.ride_id
        JOIN dbo.users ud ON ud.user_id = r.driver_id
        LEFT JOIN dbo.user_profiles upd ON upd.user_id = r.driver_id
        JOIN dbo.users up ON up.user_id = rr.passenger_id
        LEFT JOIN dbo.user_profiles upp ON upp.user_id = rr.passenger_id
        JOIN dbo.locations lp ON lp.location_id = rr.pickup_location_id
        JOIN dbo.locations ld ON ld.location_id = rr.dropoff_location_id
        WHERE rr.request_id = :request_id
        """
    )
    row = db.execute(sql, {"request_id": request_id}).mappings().first()
    return dict(row) if row else None

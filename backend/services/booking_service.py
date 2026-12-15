from fastapi import BackgroundTasks, HTTPException, status
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session

from Models.RideRequest import RideRequest
from matching.geometry import parse_wkt_linestring
from matching.scoring import evaluate_candidate_route
from repositories import booking_repo, ride_repo
from schemas.booking import (
    IncomingRequestItem,
    MyRequestItem,
    RideRequestCreate,
    RideRequestResponse,
)
from schemas.ride import RideLocationPoint
from services import email_service
from services.ride_service import apply_location_privacy


def to_request_response(request_row: RideRequest) -> RideRequestResponse:
    """Convert a RideRequest ORM row into RideRequestResponse."""
    return RideRequestResponse(
        request_id=request_row.request_id,
        ride_id=request_row.ride_id,
        passenger_id=request_row.passenger_id,
        pickup_location_id=request_row.pickup_location_id,
        dropoff_location_id=request_row.dropoff_location_id,
        seats_requested=int(request_row.seats_requested),
        match_score=float(request_row.match_score) if request_row.match_score is not None else None,
        detour_m=request_row.detour_m,
        message=request_row.message,
        status=request_row.status,
        created_at=request_row.created_at,
        responded_at=request_row.responded_at,
    )


def map_proc_db_error(error: DBAPIError) -> HTTPException:
    """Map stored procedure business error codes to HTTP status responses."""
    message = str(error)
    native_error = getattr(getattr(error, "orig", None), "native_error", None)
    if native_error == 50001 or "50001" in message:
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ride not found.")
    if native_error in (50010, 50011, 50012, 50013, 50018) or any(
        code in message for code in ("50010", "50011", "50012", "50013", "50018")
    ):
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Request cannot be processed in its current state.",
        )
    if isinstance(error, IntegrityError) or "ux_rr_active_per_passenger" in message:
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an active request for this ride.",
        )
    raise error


def _format_departure_utc(departure_time) -> str:
    """Format a naive/aware UTC datetime consistently for email notifications."""
    return departure_time.strftime("%Y-%m-%d %H:%M UTC")


def _schedule_booking_decision_email(
    db: Session,
    request_id: int,
    event_type: str,
    background_tasks: BackgroundTasks | None,
) -> None:
    """Queue a booking status notification email when BackgroundTasks is present."""
    if background_tasks is None:
        return
    ctx = booking_repo.get_request_email_context(db, request_id)
    if not ctx:
        return

    if event_type == "cancelled_by_passenger":
        to_email = ctx["driver_email"]
        recipient_name = ctx["driver_name"]
        counterparty_name = ctx["passenger_name"]
    else:
        to_email = ctx["passenger_email"]
        recipient_name = ctx["passenger_name"]
        counterparty_name = ctx["driver_name"]

    background_tasks.add_task(
        email_service.send_booking_status_email,
        to_email=to_email,
        recipient_name=recipient_name,
        event_type=event_type,
        counterparty_name=counterparty_name,
        pickup_name=ctx["pickup_name"],
        dropoff_name=ctx["dropoff_name"],
        departure_time_str=_format_departure_utc(ctx["departure_time"]),
        seats=int(ctx["seats_requested"]),
        ride_id=int(ctx["ride_id"]),
    )


def create_ride_request(
    db: Session,
    ride_id: int,
    passenger_id: int,
    payload: RideRequestCreate,
    background_tasks: BackgroundTasks | None = None,
) -> RideRequestResponse:
    """Compute match score/detour and submit a ride request via usp_CreateRideRequest."""
    locations_map = ride_repo.get_accessible_locations_map(
        db,
        [payload.pickup_location_id, payload.dropoff_location_id],
        passenger_id,
    )
    if len(locations_map) != 2:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pickup or drop-off location not found.",
        )

    ride_context = booking_repo.get_ride_scoring_context(db, ride_id)
    if ride_context is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ride not found.")

    match_score = None
    detour_m = None
    if ride_context["route_wkt"]:
        route_points = parse_wkt_linestring(ride_context["route_wkt"])
        pickup = locations_map[payload.pickup_location_id]
        dropoff = locations_map[payload.dropoff_location_id]
        evaluation = evaluate_candidate_route(
            route_points=route_points,
            pickup_point=(float(pickup.latitude), float(pickup.longitude)),
            dropoff_point=(float(dropoff.latitude), float(dropoff.longitude)),
            ride_departure_time=ride_context["departure_time"],
            desired_departure_time=ride_context["departure_time"],
            ride_max_detour_m=ride_context["max_detour_m"],
            ride_distance_m=ride_context["route_distance_m"],
        )
        if evaluation is not None:
            match_score = evaluation.match_score
            detour_m = evaluation.estimated_detour_m

    try:
        request_id = booking_repo.create_request_via_proc(
            db,
            ride_id=ride_id,
            passenger_id=passenger_id,
            pickup_location_id=payload.pickup_location_id,
            dropoff_location_id=payload.dropoff_location_id,
            seats_requested=payload.seats_requested,
            match_score=match_score,
            detour_m=detour_m,
            message=payload.message.strip() if payload.message else None,
        )
    except DBAPIError as error:
        raise map_proc_db_error(error)

    created = booking_repo.get_request_by_id(db, request_id)
    if background_tasks is not None:
        ctx = booking_repo.get_request_email_context(db, request_id)
        if ctx:
            background_tasks.add_task(
                email_service.send_booking_request_received_email,
                to_email=ctx["driver_email"],
                driver_name=ctx["driver_name"],
                passenger_name=ctx["passenger_name"],
                pickup_name=ctx["pickup_name"],
                dropoff_name=ctx["dropoff_name"],
                departure_time_str=_format_departure_utc(ctx["departure_time"]),
                seats_requested=int(ctx["seats_requested"]),
                match_score=ctx["match_score"],
                ride_id=int(ctx["ride_id"]),
            )
    return to_request_response(created)


def accept_ride_request(
    db: Session,
    request_id: int,
    driver_id: int,
    background_tasks: BackgroundTasks | None = None,
) -> RideRequestResponse:
    """Atomically accept a pending ride request via usp_AcceptRideRequest."""
    try:
        booking_repo.accept_request_via_proc(db, request_id, driver_id)
    except DBAPIError as error:
        raise map_proc_db_error(error)

    updated = booking_repo.get_request_by_id(db, request_id)
    _schedule_booking_decision_email(db, request_id, "accepted", background_tasks)
    return to_request_response(updated)


def reject_ride_request(
    db: Session,
    request_id: int,
    driver_id: int,
    background_tasks: BackgroundTasks | None = None,
) -> RideRequestResponse:
    """Reject a pending ride request via usp_RejectRideRequest."""
    try:
        booking_repo.reject_request_via_proc(db, request_id, driver_id)
    except DBAPIError as error:
        raise map_proc_db_error(error)

    updated = booking_repo.get_request_by_id(db, request_id)
    _schedule_booking_decision_email(db, request_id, "rejected", background_tasks)
    return to_request_response(updated)


def cancel_booking(
    db: Session,
    request_id: int,
    passenger_id: int,
    background_tasks: BackgroundTasks | None = None,
) -> RideRequestResponse:
    """Cancel a pending request or confirmed booking via usp_CancelBooking."""
    try:
        booking_repo.cancel_booking_via_proc(db, request_id, passenger_id)
    except DBAPIError as error:
        raise map_proc_db_error(error)

    updated = booking_repo.get_request_by_id(db, request_id)
    _schedule_booking_decision_email(db, request_id, "cancelled_by_passenger", background_tasks)
    return to_request_response(updated)


def get_incoming_requests(db: Session, driver_id: int) -> list[IncomingRequestItem]:
    """List pending requests across Scheduled rides owned by driver_id."""
    rows = booking_repo.list_incoming_requests(db, driver_id)
    return [
        IncomingRequestItem(
            request_id=row["request_id"],
            ride_id=row["ride_id"],
            departure_time=row["departure_time"],
            passenger_id=row["passenger_id"],
            passenger_name=row["passenger_name"],
            passenger_rating=row["passenger_rating"],
            seats_requested=row["seats_requested"],
            match_score=row["match_score"],
            detour_m=row["detour_m"],
            message=row["message"],
            pickup=apply_location_privacy(
                location_id=row["pickup_id"],
                name=row["pickup_name"],
                latitude=row["pickup_latitude"],
                longitude=row["pickup_longitude"],
                is_campus=bool(row["pickup_is_campus"]),
                show_exact=False,
            ),
            dropoff=apply_location_privacy(
                location_id=row["dropoff_id"],
                name=row["dropoff_name"],
                latitude=row["dropoff_latitude"],
                longitude=row["dropoff_longitude"],
                is_campus=bool(row["dropoff_is_campus"]),
                show_exact=False,
            ),
            created_at=row["created_at"],
        )
        for row in rows
    ]


def get_my_requests(db: Session, passenger_id: int) -> list[MyRequestItem]:
    """List outgoing requests submitted by passenger_id."""
    rows = booking_repo.list_passenger_requests(db, passenger_id)
    return [
        MyRequestItem(
            request_id=row["request_id"],
            ride_id=row["ride_id"],
            departure_time=row["departure_time"],
            ride_status=row["ride_status"],
            driver_id=row["driver_id"],
            driver_name=row["driver_name"],
            price_per_seat=row["price_per_seat"],
            seats_requested=row["seats_requested"],
            match_score=row["match_score"],
            detour_m=row["detour_m"],
            message=row["message"],
            status=row["status"],
            pickup=RideLocationPoint(
                location_id=row["pickup_id"],
                name=row["pickup_name"],
                latitude=row["pickup_latitude"],
                longitude=row["pickup_longitude"],
                is_campus=bool(row["pickup_is_campus"]),
            ),
            dropoff=RideLocationPoint(
                location_id=row["dropoff_id"],
                name=row["dropoff_name"],
                latitude=row["dropoff_latitude"],
                longitude=row["dropoff_longitude"],
                is_campus=bool(row["dropoff_is_campus"]),
            ),
            created_at=row["created_at"],
            responded_at=row["responded_at"],
        )
        for row in rows
    ]

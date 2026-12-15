from datetime import datetime, timedelta
from fastapi import BackgroundTasks, HTTPException, status
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from core.config import get_settings
from repositories import ride_repo
from schemas.ride import (
    ConfirmedPassengerItem,
    MyRidesResponse,
    RideCreateRequest,
    RideDetailResponse,
    RideLocationPoint,
    RideSummaryResponse,
    RideUpdateRequest,
    WaypointResponse,
)
from services import email_service
from services.auth_service import utcnow_naive
from services.matching_service import normalize_to_naive_utc
from services.route_builder import build_route_linestring


def apply_location_privacy(
    *,
    location_id: int,
    name: str,
    latitude: float,
    longitude: float,
    is_campus: bool,
    show_exact: bool,
) -> RideLocationPoint:
    """Round non-campus coordinates to 3 decimals unless caller is authorized for exact coords."""
    if show_exact or is_campus:
        out_lat, out_lon = latitude, longitude
    else:
        out_lat, out_lon = round(latitude, 3), round(longitude, 3)

    return RideLocationPoint(
        location_id=location_id,
        name=name,
        latitude=out_lat,
        longitude=out_lon,
        is_campus=bool(is_campus),
    )


def to_ride_summary(row: dict, show_exact: bool) -> RideSummaryResponse:
    """Build a RideSummaryResponse from a database row dict."""
    return RideSummaryResponse(
        ride_id=row["ride_id"],
        driver_id=row["driver_id"],
        driver_name=row["driver_name"],
        driver_rating=row["driver_rating"],
        departure_time=row["departure_time"],
        total_seats=row["total_seats"],
        available_seats=row["available_seats"],
        price_per_seat=row["price_per_seat"],
        status=row["status"],
        route_distance_m=row["route_distance_m"],
        max_detour_m=row["max_detour_m"],
        origin=apply_location_privacy(
            location_id=row["origin_id"],
            name=row["origin_name"],
            latitude=row["origin_latitude"],
            longitude=row["origin_longitude"],
            is_campus=bool(row["origin_is_campus"]),
            show_exact=show_exact,
        ),
        destination=apply_location_privacy(
            location_id=row["dest_id"],
            name=row["dest_name"],
            latitude=row["dest_latitude"],
            longitude=row["dest_longitude"],
            is_campus=bool(row["dest_is_campus"]),
            show_exact=show_exact,
        ),
    )


def can_view_exact_coords(
    db: Session,
    ride_id: int,
    driver_id: int,
    viewer_id: int,
    departure_time: datetime,
) -> bool:
    """Return True for the driver or a confirmed passenger within 24h of departure."""
    if viewer_id == driver_id:
        return True
    if not ride_repo.is_confirmed_passenger(db, ride_id, viewer_id):
        return False
    return (departure_time - utcnow_naive()) <= timedelta(hours=24)


def create_ride(
    db: Session,
    driver_id: int,
    payload: RideCreateRequest,
) -> RideDetailResponse:
    """Validate vehicle/locations, build route polyline, and create a Scheduled ride."""
    vehicle = ride_repo.get_active_owned_vehicle(db, payload.vehicle_id, driver_id)
    if vehicle is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active vehicle not found for this driver.",
        )

    if payload.total_seats > int(vehicle.passenger_seats):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="total_seats exceeds vehicle passenger_seats.",
        )

    departure_utc = normalize_to_naive_utc(payload.departure_time)
    if departure_utc <= utcnow_naive():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="departure_time must be in the future.",
        )

    ordered_ids = (
        [payload.origin_location_id]
        + [w.location_id for w in payload.waypoints]
        + [payload.destination_location_id]
    )
    locations_map = ride_repo.get_accessible_locations_map(db, ordered_ids, driver_id)
    if len(locations_map) != len(ordered_ids):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more route locations were not found or are not accessible.",
        )

    route_points = [
        (float(locations_map[loc_id].latitude), float(locations_map[loc_id].longitude))
        for loc_id in ordered_ids
    ]
    geometry_result = build_route_linestring(
        route_points,
        osrm_base_url=get_settings().osrm_base_url,
    )

    ride_id = ride_repo.insert_ride_with_waypoints(
        db,
        driver_id=driver_id,
        vehicle_id=vehicle.vehicle_id,
        origin_location_id=payload.origin_location_id,
        destination_location_id=payload.destination_location_id,
        departure_time=departure_utc,
        total_seats=payload.total_seats,
        price_per_seat=payload.price_per_seat,
        max_detour_m=payload.max_detour_m,
        route_wkt=geometry_result.wkt_linestring,
        route_distance_m=geometry_result.distance_m,
        waypoints=payload.waypoints,
    )
    return get_ride_details(db, ride_id, viewer_id=driver_id)


def list_rides(
    db: Session,
    *,
    viewer_id: int,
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
) -> list[RideSummaryResponse]:
    """List scheduled rides matching optional spatial and time filters."""
    rows = ride_repo.list_scheduled_rides(
        db,
        origin_lat=origin_lat,
        origin_lon=origin_lon,
        radius_m=radius_m,
        toward_campus=toward_campus,
        university_id=university_id,
        departure_after=normalize_to_naive_utc(departure_after) if departure_after else None,
        departure_before=normalize_to_naive_utc(departure_before) if departure_before else None,
        min_seats=min_seats,
        limit=limit,
        offset=offset,
    )
    return [
        to_ride_summary(row, show_exact=(row["driver_id"] == viewer_id))
        for row in rows
    ]


def get_ride_details(db: Session, ride_id: int, viewer_id: int) -> RideDetailResponse:
    """Return full ride details with privacy-aware endpoint coordinates."""
    row = ride_repo.get_ride_detail_row(db, ride_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ride not found.")

    show_exact = can_view_exact_coords(
        db,
        ride_id=ride_id,
        driver_id=row["driver_id"],
        viewer_id=viewer_id,
        departure_time=row["departure_time"],
    )
    summary = to_ride_summary(row, show_exact=show_exact)
    waypoints_rows = ride_repo.get_ride_waypoints(db, ride_id)
    waypoints = [
        WaypointResponse(
            waypoint_id=wp["waypoint_id"],
            sequence_no=wp["sequence_no"],
            eta_offset_min=wp["eta_offset_min"],
            location=apply_location_privacy(
                location_id=wp["location_id"],
                name=wp["name"],
                latitude=wp["latitude"],
                longitude=wp["longitude"],
                is_campus=bool(wp["is_campus"]),
                show_exact=show_exact,
            ),
        )
        for wp in waypoints_rows
    ]

    return RideDetailResponse(
        **summary.model_dump(),
        vehicle_id=row["vehicle_id"],
        vehicle_make_model=row["vehicle_make_model"],
        vehicle_color=row["vehicle_color"],
        vehicle_plate_number=row["vehicle_plate_number"],
        waypoints=waypoints,
    )


def verify_ride_ownership(db: Session, ride_id: int, driver_id: int) -> None:
    """Ensure ride_id exists and belongs to driver_id."""
    ride = ride_repo.get_ride_row(db, ride_id)
    if ride is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ride not found.")
    if ride.driver_id != driver_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your ride.")


def update_ride(
    db: Session,
    ride_id: int,
    driver_id: int,
    payload: RideUpdateRequest,
) -> RideDetailResponse:
    """Update departure_time, price_per_seat, or max_detour_m while Scheduled."""
    verify_ride_ownership(db, ride_id, driver_id)

    new_departure = None
    if payload.departure_time is not None:
        new_departure = normalize_to_naive_utc(payload.departure_time)
        if new_departure <= utcnow_naive():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="departure_time must be in the future.",
            )

    updated = ride_repo.update_scheduled_ride(
        db,
        ride_id,
        driver_id,
        departure_time=new_departure,
        price_per_seat=payload.price_per_seat,
        max_detour_m=payload.max_detour_m,
    )
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only Scheduled rides can be edited.",
        )

    return get_ride_details(db, ride_id, viewer_id=driver_id)


def start_ride(db: Session, ride_id: int, driver_id: int) -> RideDetailResponse:
    """Transition a Scheduled ride to InProgress."""
    verify_ride_ownership(db, ride_id, driver_id)
    if not ride_repo.start_ride(db, ride_id, driver_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ride cannot be started from its current status.",
        )
    return get_ride_details(db, ride_id, viewer_id=driver_id)


def complete_ride(db: Session, ride_id: int, driver_id: int) -> RideDetailResponse:
    """Transition an InProgress ride to Completed."""
    verify_ride_ownership(db, ride_id, driver_id)
    if not ride_repo.complete_ride(db, ride_id, driver_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ride must be InProgress to complete.",
        )
    return get_ride_details(db, ride_id, viewer_id=driver_id)


def cancel_ride(
    db: Session,
    ride_id: int,
    driver_id: int,
    background_tasks: BackgroundTasks | None = None,
) -> RideDetailResponse:
    """Cancel a Scheduled ride and notify affected passengers via usp_CancelRide."""
    verify_ride_ownership(db, ride_id, driver_id)
    cancel_ctx = (
        ride_repo.get_ride_cancel_email_context(db, ride_id)
        if background_tasks is not None
        else None
    )
    try:
        ride_repo.cancel_ride_via_proc(db, ride_id, driver_id)
    except DBAPIError as error:
        native_error = getattr(getattr(error, "orig", None), "native_error", None)
        if native_error == 50014 or "50014" in str(error):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only Scheduled rides can be cancelled.",
            )
        raise

    if background_tasks is not None and cancel_ctx:
        departure_str = cancel_ctx["departure_time"].strftime("%Y-%m-%d %H:%M UTC")
        for passenger in cancel_ctx["passengers"]:
            background_tasks.add_task(
                email_service.send_ride_cancelled_email,
                to_email=passenger["passenger_email"],
                passenger_name=passenger["passenger_name"],
                driver_name=cancel_ctx["driver_name"],
                origin_name=cancel_ctx["origin_name"],
                destination_name=cancel_ctx["destination_name"],
                departure_time_str=departure_str,
                ride_id=ride_id,
            )

    return get_ride_details(db, ride_id, viewer_id=driver_id)


def list_confirmed_passengers(
    db: Session,
    ride_id: int,
    driver_id: int,
) -> list[ConfirmedPassengerItem]:
    """Return confirmed passengers for a ride owned by driver_id."""
    verify_ride_ownership(db, ride_id, driver_id)
    rows = ride_repo.get_confirmed_passengers(db, ride_id)
    return [
        ConfirmedPassengerItem(
            ride_passenger_id=row["ride_passenger_id"],
            passenger_id=row["passenger_id"],
            full_name=row["full_name"],
            phone=row["phone"],
            seats_booked=row["seats_booked"],
            fare_amount=row["fare_amount"],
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
        )
        for row in rows
    ]


def get_my_rides(db: Session, user_id: int) -> MyRidesResponse:
    """Return rides driven and rides joined by user_id."""
    driver_rows, passenger_rows = ride_repo.get_user_ride_history(db, user_id)
    return MyRidesResponse(
        as_driver=[to_ride_summary(r, show_exact=True) for r in driver_rows],
        as_passenger=[
            to_ride_summary(
                r,
                show_exact=can_view_exact_coords(
                    db,
                    ride_id=r["ride_id"],
                    driver_id=r["driver_id"],
                    viewer_id=user_id,
                    departure_time=r["departure_time"],
                ),
            )
            for r in passenger_rows
        ],
    )

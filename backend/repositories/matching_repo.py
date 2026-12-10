from dataclasses import dataclass
from datetime import datetime, timedelta
from sqlalchemy import text
from sqlalchemy.orm import Session

from matching.scoring import MatchingConfig


@dataclass(frozen=True)
class CandidateRideRow:
    ride_id: int
    driver_id: int
    driver_name: str
    driver_rating: float | None
    departure_time: datetime
    available_seats: int
    price_per_seat: float
    route_distance_m: int | None
    max_detour_m: int
    route_wkt: str
    origin_name: str
    origin_latitude: float
    origin_longitude: float
    destination_name: str
    destination_latitude: float
    destination_longitude: float


def fetch_spatial_candidates(
    db: Session,
    *,
    pickup_latitude: float,
    pickup_longitude: float,
    dropoff_latitude: float,
    dropoff_longitude: float,
    desired_departure_utc: datetime,
    seats_requested: int,
    config: MatchingConfig = MatchingConfig(),
    searcher_id: int | None = None,
) -> list[CandidateRideRow]:
    """

    Uses SQL Server GEOGRAPHY STDistance filters for pickup and drop-off points,
    scheduled status, available seats, and the departure time window to quickly
    narrow all rides down to at most config.max_candidates rows. Exports each
    candidate's route_line via STAsText() along with driver profile and endpoint
    summary columns in a single parameterized SQL query.
    """
    window_start = desired_departure_utc - timedelta(minutes=config.max_time_difference_minutes)
    window_end = desired_departure_utc + timedelta(minutes=config.max_time_difference_minutes)

    sql_query = text(
        """
        SELECT TOP (:max_candidates)
            r.ride_id,
            r.driver_id,
            COALESCE(up.full_name, u.email) AS driver_name,
            CAST(up.average_rating AS FLOAT) AS driver_rating,
            r.departure_time,
            r.available_seats,
            CAST(r.price AS FLOAT) AS price_per_seat,
            r.route_distance_m,
            r.max_route_Detour_m AS max_detour_m,
            r.route_line.STAsText() AS route_wkt,
            lo.name AS origin_name,
            CAST(lo.latitude_decimal AS FLOAT) AS origin_latitude,
            CAST(lo.longitude_decimal AS FLOAT) AS origin_longitude,
            ld.name AS destination_name,
            CAST(ld.latitude_decimal AS FLOAT) AS destination_latitude,
            CAST(ld.longitude_decimal AS FLOAT) AS destination_longitude
        FROM dbo.rides r
        JOIN dbo.users u ON u.id = r.driver_id
        LEFT JOIN dbo.user_profiles up ON up.user_id = r.driver_id
        JOIN dbo.locations lo ON lo.location_id = r.origin_location_id
        JOIN dbo.locations ld ON ld.location_id = r.destination_location_id
        WHERE r.status = 'scheduled'
          AND r.available_seats >= :seats_requested
          AND r.departure_time BETWEEN :window_start AND :window_end
          AND r.route_line IS NOT NULL
          AND r.route_line.STDistance(geography::Point(:pickup_lat, :pickup_lon, 4326)) <= :max_pickup_m
          AND r.route_line.STDistance(geography::Point(:dropoff_lat, :dropoff_lon, 4326)) <= :max_dropoff_m
          AND (:searcher_id IS NULL OR r.driver_id <> :searcher_id)
        ORDER BY ABS(DATEDIFF(SECOND, r.departure_time, :desired_departure_utc)) ASC, r.departure_time ASC
        """
    )

    rows = db.execute(
        sql_query,
        {
            "max_candidates": config.max_candidates,
            "seats_requested": seats_requested,
            "window_start": window_start,
            "window_end": window_end,
            "desired_departure_utc": desired_departure_utc,
            "pickup_lat": pickup_latitude,
            "pickup_lon": pickup_longitude,
            "dropoff_lat": dropoff_latitude,
            "dropoff_lon": dropoff_longitude,
            "max_pickup_m": config.max_pickup_distance_m,
            "max_dropoff_m": config.max_dropoff_distance_m,
            "searcher_id": searcher_id,
        },
    ).mappings()

    return [
        CandidateRideRow(
            ride_id=row["ride_id"],
            driver_id=row["driver_id"],
            driver_name=row["driver_name"],
            driver_rating=row["driver_rating"],
            departure_time=row["departure_time"],
            available_seats=row["available_seats"],
            price_per_seat=row["price_per_seat"],
            route_distance_m=row["route_distance_m"],
            max_detour_m=row["max_detour_m"],
            route_wkt=row["route_wkt"],
            origin_name=row["origin_name"],
            origin_latitude=row["origin_latitude"],
            origin_longitude=row["origin_longitude"],
            destination_name=row["destination_name"],
            destination_latitude=row["destination_latitude"],
            destination_longitude=row["destination_longitude"],
        )
        for row in rows
    ]

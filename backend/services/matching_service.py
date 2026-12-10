from datetime import datetime, timezone
from sqlalchemy.orm import Session

from matching.geometry import parse_wkt_linestring
from matching.scoring import MatchingConfig, evaluate_candidate_route
from repositories.matching_repo import fetch_spatial_candidates
from schemas.matching import (
    MatchResultItem,
    MatchSearchRequest,
    RideEndpointSummary,
)


def normalize_to_naive_utc(timestamp: datetime) -> datetime:
    """
    Convert an incoming datetime to a timezone-naive UTC datetime.

    SQL Server DATETIME2 columns store UTC timestamps without timezone offsets,
    so normalizing incoming timestamps avoids aware-versus-naive comparison errors
    in Python and keeps SQL window bounds accurate.
    """
    if timestamp.tzinfo is None:
        return timestamp
    return timestamp.astimezone(timezone.utc).replace(tzinfo=None)


def find_matching_rides(
    db: Session,
    search_request: MatchSearchRequest,
    searcher_id: int | None = None,
    config: MatchingConfig = MatchingConfig(),
) -> list[MatchResultItem]:
    """
    Run the complete two-stage Route Matching Engine for a passenger search.

    Stage 1 queries SQL Server using spatial STDistance, time window, and seat
    filters to fetch up to 50 candidate rides. Stage 2 evaluates every candidate's
    polyline in Python to enforce direction, >= 60% route overlap, and detour
    limits, scores passing matches from 0 to 100, sorts by score descending
    (breaking ties by higher driver rating and earlier departure), rounds
    endpoint coordinates to 3 decimal places for location privacy, and returns
    at most 20 matches.
    """
    desired_departure_utc = normalize_to_naive_utc(search_request.desired_departure)
    pickup_point = (search_request.pickup.latitude, search_request.pickup.longitude)
    dropoff_point = (search_request.dropoff.latitude, search_request.dropoff.longitude)

    candidates = fetch_spatial_candidates(
        db,
        pickup_latitude=pickup_point[0],
        pickup_longitude=pickup_point[1],
        dropoff_latitude=dropoff_point[0],
        dropoff_longitude=dropoff_point[1],
        desired_departure_utc=desired_departure_utc,
        seats_requested=search_request.seats_requested,
        config=config,
        searcher_id=searcher_id,
    )

    scored_matches: list[MatchResultItem] = []
    for candidate in candidates:
        route_points = parse_wkt_linestring(candidate.route_wkt)
        evaluation = evaluate_candidate_route(
            route_points=route_points,
            pickup_point=pickup_point,
            dropoff_point=dropoff_point,
            ride_departure_time=candidate.departure_time,
            desired_departure_time=desired_departure_utc,
            ride_max_detour_m=candidate.max_detour_m,
            ride_distance_m=candidate.route_distance_m,
            config=config,
        )
        if evaluation is None:
            continue

        scored_matches.append(
            MatchResultItem(
                ride_id=candidate.ride_id,
                driver_id=candidate.driver_id,
                driver_name=candidate.driver_name,
                driver_rating=candidate.driver_rating,
                departure_time=candidate.departure_time,
                available_seats=candidate.available_seats,
                price_per_seat=candidate.price_per_seat,
                match_score=evaluation.match_score,
                estimated_detour_m=evaluation.estimated_detour_m,
                pickup_offset_m=evaluation.pickup_offset_m,
                dropoff_offset_m=evaluation.dropoff_offset_m,
                overlap_ratio=evaluation.overlap_ratio,
                time_diff_min=evaluation.time_difference_minutes,
                origin=RideEndpointSummary(
                    name=candidate.origin_name,
                    latitude=round(candidate.origin_latitude, 3),
                    longitude=round(candidate.origin_longitude, 3),
                ),
                destination=RideEndpointSummary(
                    name=candidate.destination_name,
                    latitude=round(candidate.destination_latitude, 3),
                    longitude=round(candidate.destination_longitude, 3),
                ),
            )
        )

    scored_matches.sort(
        key=lambda item: (
            -item.match_score,
            -(item.driver_rating or 0.0),
            item.departure_time,
        )
    )
    return scored_matches[: config.max_results]

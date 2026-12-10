from dataclasses import dataclass
from datetime import datetime

from matching.geometry import (
    compute_cumulative_distances_m,
    find_nearest_vertex,
    haversine_distance_m,
)


@dataclass(frozen=True)
class MatchingConfig:
    max_pickup_distance_m: float = 3000.0
    max_dropoff_distance_m: float = 2000.0
    max_time_difference_minutes: float = 30.0
    min_overlap_ratio: float = 0.60
    max_detour_ratio: float = 0.10
    detour_score_scale_m: float = 5000.0
    max_candidates: int = 50
    max_results: int = 20
    pickup_weight: float = 0.30
    dropoff_weight: float = 0.15
    overlap_weight: float = 0.25
    time_weight: float = 0.20
    detour_weight: float = 0.10


@dataclass(frozen=True)
class MatchEvaluation:
    match_score: float
    pickup_offset_m: int
    dropoff_offset_m: int
    overlap_ratio: float
    estimated_detour_m: int
    time_difference_minutes: int


def clamp_between_zero_and_one(value: float) -> float:
    """
    Restrict a floating-point component score to the closed interval [0.0, 1.0].
    """
    if value < 0.0:
        return 0.0
    if value > 1.0:
        return 1.0
    return value


def calculate_compatibility_score(
    pickup_distance_m: float,
    dropoff_distance_m: float,
    overlap_ratio: float,
    time_difference_minutes: float,
    estimated_detour_m: float,
    config: MatchingConfig = MatchingConfig(),
) -> float:
    """
    Compute the 0 to 100 compatibility score for a ride match from the five
    blueprint components.

    Each component is normalized to [0.0, 1.0] and clamped: pickup distance (30%),
    drop-off distance (15%), route overlap ratio (25%), departure time difference
    (20%), and estimated driver detour (10%). The weighted sum is scaled to 0-100
    and rounded to two decimal places.
    """
    pickup_component = clamp_between_zero_and_one(
        1.0 - (pickup_distance_m / config.max_pickup_distance_m)
    )
    dropoff_component = clamp_between_zero_and_one(
        1.0 - (dropoff_distance_m / config.max_dropoff_distance_m)
    )
    overlap_component = clamp_between_zero_and_one(overlap_ratio)
    time_component = clamp_between_zero_and_one(
        1.0 - (time_difference_minutes / config.max_time_difference_minutes)
    )
    detour_component = clamp_between_zero_and_one(
        1.0 - (estimated_detour_m / config.detour_score_scale_m)
    )

    weighted_total = (
        config.pickup_weight * pickup_component
        + config.dropoff_weight * dropoff_component
        + config.overlap_weight * overlap_component
        + config.time_weight * time_component
        + config.detour_weight * detour_component
    )
    return round(100.0 * weighted_total, 2)


def evaluate_candidate_route(
    route_points: list[tuple[float, float]],
    pickup_point: tuple[float, float],
    dropoff_point: tuple[float, float],
    ride_departure_time: datetime,
    desired_departure_time: datetime,
    ride_max_detour_m: int,
    ride_distance_m: int | None = None,
    config: MatchingConfig = MatchingConfig(),
) -> MatchEvaluation | None:
    """
    Run Stage-2 geometric filtering and compatibility scoring on a single
    candidate ride.

    First projects the passenger's pickup and drop-off coordinates onto the
    nearest vertices of the driver's route polyline and rejects the ride if
    either offset exceeds the distance thresholds or if pickup does not precede
    drop-off along the route. Next checks that the shared route overlap is at
    least 60% of the passenger's direct trip, that the estimated leave-and-rejoin
    detour stays within min(ride_max_detour_m, 10% of route length), and that
    the departure difference is within max_time_difference_minutes. Returns a
    MatchEvaluation when all hard filters pass, or None when rejected.
    """
    if len(route_points) < 2:
        return None

    cumulative_distances = compute_cumulative_distances_m(route_points)
    pickup_vertex_index, pickup_distance_m = find_nearest_vertex(route_points, pickup_point)
    dropoff_vertex_index, dropoff_distance_m = find_nearest_vertex(route_points, dropoff_point)

    if pickup_distance_m > config.max_pickup_distance_m:
        return None
    if dropoff_distance_m > config.max_dropoff_distance_m:
        return None

    if cumulative_distances[pickup_vertex_index] >= cumulative_distances[dropoff_vertex_index]:
        return None

    shared_distance_m = (
        cumulative_distances[dropoff_vertex_index] - cumulative_distances[pickup_vertex_index]
    )
    direct_distance_m = haversine_distance_m(
        pickup_point[0],
        pickup_point[1],
        dropoff_point[0],
        dropoff_point[1],
    )
    if direct_distance_m <= 0.0:
        return None

    overlap_ratio = min(shared_distance_m / direct_distance_m, 1.0)
    if overlap_ratio < config.min_overlap_ratio:
        return None

    estimated_detour_m = 2.0 * (pickup_distance_m + dropoff_distance_m)
    effective_route_distance_m = (
        float(ride_distance_m)
        if ride_distance_m is not None and ride_distance_m > 0
        else cumulative_distances[-1]
    )
    max_allowed_detour_m = min(
        float(ride_max_detour_m),
        config.max_detour_ratio * effective_route_distance_m,
    )
    if estimated_detour_m > max_allowed_detour_m:
        return None

    time_difference_minutes = (
        abs((ride_departure_time - desired_departure_time).total_seconds()) / 60.0
    )
    if time_difference_minutes > config.max_time_difference_minutes:
        return None

    match_score = calculate_compatibility_score(
        pickup_distance_m=pickup_distance_m,
        dropoff_distance_m=dropoff_distance_m,
        overlap_ratio=overlap_ratio,
        time_difference_minutes=time_difference_minutes,
        estimated_detour_m=estimated_detour_m,
        config=config,
    )

    return MatchEvaluation(
        match_score=match_score,
        pickup_offset_m=round(pickup_distance_m),
        dropoff_offset_m=round(dropoff_distance_m),
        overlap_ratio=round(overlap_ratio, 3),
        estimated_detour_m=round(estimated_detour_m),
        time_difference_minutes=round(time_difference_minutes),
    )

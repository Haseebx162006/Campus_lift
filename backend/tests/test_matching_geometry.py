from datetime import datetime, timedelta
import pytest

from matching.geometry import (
    compute_cumulative_distances_m,
    densify_polyline,
    find_nearest_vertex,
    haversine_distance_m,
    parse_wkt_linestring,
    simplify_polyline,
    to_wkt_linestring,
)
from matching.scoring import (
    MatchingConfig,
    calculate_compatibility_score,
    evaluate_candidate_route,
)


def test_haversine_distance_between_kasur_and_comsats_lahore():
    """
    Verify Haversine distance returns a realistic inter-city distance between
    Kasur and COMSATS Lahore (roughly 35 to 45 km straight-line).
    """
    kasur_lat, kasur_lon = 31.1156, 74.4467
    comsats_lat, comsats_lon = 31.4010, 74.2095

    distance_m = haversine_distance_m(kasur_lat, kasur_lon, comsats_lat, comsats_lon)
    assert 35_000 < distance_m < 45_000


def test_wkt_linestring_round_trip_and_coordinate_order():
    """
    Confirm WKT serialization outputs 'longitude latitude' pairs, removes
    consecutive duplicates, and parses back to the original (latitude, longitude)
    tuples.
    """
    original_points = [
        (31.1156, 74.4467),
        (31.1156, 74.4467),
        (31.2800, 74.3400),
        (31.4010, 74.2095),
    ]

    wkt_text = to_wkt_linestring(original_points)
    assert wkt_text.startswith("LINESTRING (74.4467 31.1156")

    parsed_points = parse_wkt_linestring(wkt_text)
    assert parsed_points == [
        (31.1156, 74.4467),
        (31.28, 74.34),
        (31.401, 74.2095),
    ]


def test_cumulative_distances_and_nearest_vertex():
    """
    Verify cumulative distances strictly increase along a route and nearest_vertex
    selects the closest stop index and metre offset.
    """
    route = [
        (31.1156, 74.4467),
        (31.2800, 74.3400),
        (31.4010, 74.2095),
    ]

    cumulative = compute_cumulative_distances_m(route)
    assert cumulative[0] == 0.0
    assert cumulative[0] < cumulative[1] < cumulative[2]

    nearest_idx, offset_m = find_nearest_vertex(route, (31.2805, 74.3405))
    assert nearest_idx == 1
    assert offset_m < 100.0


def test_simplify_polyline_drops_collinear_points_and_keeps_turns():
    """
    Confirm Ramer-Douglas-Peucker simplification removes redundant collinear
    points while keeping sharp bends above the 50 m tolerance.
    """
    points = [
        (31.0000, 74.0000),
        (31.0500, 74.0000),
        (31.1000, 74.0000),
        (31.1000, 74.0500),
        (31.1000, 74.1000),
    ]

    simplified = simplify_polyline(points, tolerance_m=50.0)
    assert (31.0000, 74.0000) in simplified
    assert (31.1000, 74.0000) in simplified
    assert (31.1000, 74.1000) in simplified
    assert len(simplified) == 3


def test_blueprint_section_2_6_compatibility_score_benchmark():
    """
    Verify the exact scoring benchmark from Section 2.6 of the CampusLift
    Blueprint PDF (Kasur to COMSATS Lahore example yielding ~78.0).
    """
    overlap_ratio = 41_900.0 / 43_000.0
    score = calculate_compatibility_score(
        pickup_distance_m=800.0,
        dropoff_distance_m=300.0,
        overlap_ratio=overlap_ratio,
        time_difference_minutes=10.0,
        estimated_detour_m=2200.0,
    )

    assert score == pytest.approx(78.04, abs=0.05)


def test_evaluate_candidate_route_filters_and_accepts_valid_corridor():
    """
    Verify Stage-2 candidate evaluation accepts a same-corridor passenger trip and
    rejects opposite direction, excessive offset, low overlap, excessive detour,
    and out-of-window departure times.
    """
    corridor = densify_polyline(
        [
            (31.1156, 74.4467),
            (31.2800, 74.3400),
            (31.4010, 74.2095),
        ],
        step_distance_m=200.0,
    )
    route_total_m = round(compute_cumulative_distances_m(corridor)[-1])
    ride_time = datetime(2026, 12, 10, 7, 0, 0)
    desired_time = datetime(2026, 12, 10, 7, 10, 0)

    good_match = evaluate_candidate_route(
        route_points=corridor,
        pickup_point=(31.2800, 74.3400),
        dropoff_point=(31.4010, 74.2095),
        ride_departure_time=ride_time,
        desired_departure_time=desired_time,
        ride_max_detour_m=3000,
        ride_distance_m=route_total_m,
    )
    assert good_match is not None
    assert good_match.match_score > 70.0

    opposite_direction = evaluate_candidate_route(
        route_points=corridor,
        pickup_point=(31.4010, 74.2095),
        dropoff_point=(31.2800, 74.3400),
        ride_departure_time=ride_time,
        desired_departure_time=desired_time,
        ride_max_detour_m=3000,
        ride_distance_m=route_total_m,
    )
    assert opposite_direction is None

    chunian_far_pickup = evaluate_candidate_route(
        route_points=corridor,
        pickup_point=(30.9669, 73.9803),
        dropoff_point=(31.4010, 74.2095),
        ride_departure_time=ride_time,
        desired_departure_time=desired_time,
        ride_max_detour_m=3000,
        ride_distance_m=route_total_m,
    )
    assert chunian_far_pickup is None

    strict_detour_config = MatchingConfig()
    excessive_detour = evaluate_candidate_route(
        route_points=corridor,
        pickup_point=(31.2980, 74.3400),
        dropoff_point=(31.4010, 74.2095),
        ride_departure_time=ride_time,
        desired_departure_time=desired_time,
        ride_max_detour_m=1000,
        ride_distance_m=route_total_m,
        config=strict_detour_config,
    )
    assert excessive_detour is None

    late_time = evaluate_candidate_route(
        route_points=corridor,
        pickup_point=(31.2800, 74.3400),
        dropoff_point=(31.4010, 74.2095),
        ride_departure_time=ride_time,
        desired_departure_time=ride_time + timedelta(minutes=45),
        ride_max_detour_m=3000,
        ride_distance_m=route_total_m,
    )
    assert late_time is None

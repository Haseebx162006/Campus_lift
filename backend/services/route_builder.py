



from dataclasses import dataclass
import logging
import os
import requests

from matching.geometry import (
    compute_cumulative_distances_m,
    densify_polyline,
    simplify_polyline,
    to_wkt_linestring,
)


logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class RouteGeometryResult:
    wkt_linestring: str
    distance_m: int
    route_source: str
    vertex_count: int


def build_route_linestring(
    route_waypoints: list[tuple[float, float]],
    osrm_base_url: str | None = None,
    timeout_seconds: float = 3.0,
    simplify_tolerance_m: float = 50.0,
) -> RouteGeometryResult:
    """
    Build a simplified road LINESTRING and total distance for a ride at creation time.

    Takes an ordered list of (latitude, longitude) points starting at the ride
    origin, passing through any intermediate waypoints, and ending at the ride
    destination. When an OSRM routing URL is configured and reachable, fetches the
    real driving geometry and simplifies it to ~50 metres tolerance so SQL Server
    storage and Stage-2 scoring stay fast. If OSRM is unconfigured or fails, logs
    the fallback and generates straight segments densified every 250 metres so
    nearest-vertex matching still works along long segments.
    """
    if len(route_waypoints) < 2:
        raise ValueError("At least an origin and a destination point are required.")

    effective_osrm_url = (
        osrm_base_url if osrm_base_url is not None else os.getenv("OSRM_BASE_URL", "")
    ).strip()

    road_points: list[tuple[float, float]] | None = None
    osrm_distance_m: float | None = None

    if effective_osrm_url:
        coordinate_string = ";".join(
            f"{longitude},{latitude}" for latitude, longitude in route_waypoints
        )
        request_url = f"{effective_osrm_url.rstrip('/')}/route/v1/driving/{coordinate_string}"
        try:
            response = requests.get(
                request_url,
                params={"overview": "full", "geometries": "geojson"},
                timeout=timeout_seconds,
            )
            response.raise_for_status()
            payload = response.json()
            routes = payload.get("routes") or []
            if routes:
                raw_coordinates = routes[0]["geometry"]["coordinates"]
                converted_points = [(float(lat), float(lon)) for lon, lat in raw_coordinates]
                if len(converted_points) >= 2:
                    road_points = simplify_polyline(
                        converted_points,
                        tolerance_m=simplify_tolerance_m,
                    )
                    osrm_distance_m = float(routes[0].get("distance", 0.0))
        except Exception as error:
            logger.warning(
                "Routing API unavailable (%s); falling back to straight-segment route.",
                error,
            )

    if road_points is not None:
        wkt_text = to_wkt_linestring(road_points)
        cumulative = compute_cumulative_distances_m(road_points)
        total_distance_m = round(osrm_distance_m if osrm_distance_m else cumulative[-1])
        return RouteGeometryResult(
            wkt_linestring=wkt_text,
            distance_m=total_distance_m,
            route_source="osrm",
            vertex_count=len(road_points),
        )

    logger.info("Using densified straight-segment fallback geometry (route_source=fallback).")
    fallback_points = densify_polyline(route_waypoints, step_distance_m=250.0)
    wkt_text = to_wkt_linestring(fallback_points)
    cumulative = compute_cumulative_distances_m(fallback_points)
    return RouteGeometryResult(
        wkt_linestring=wkt_text,
        distance_m=round(cumulative[-1]),
        route_source="fallback",
        vertex_count=len(fallback_points),
    )

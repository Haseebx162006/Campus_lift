import math


EARTH_RADIUS_METERS = 6_371_000.0


def haversine_distance_m(
    latitude_a: float,
    longitude_a: float,
    latitude_b: float,
    longitude_b: float,
) -> float:
    """
    Calculate the straight-line surface distance in metres between two GPS
    coordinates using the Haversine formula.

    Step 1: Convert both latitude/longitude pairs from degrees to radians.
    Step 2: Compute the central angle between the two points on a sphere of
    radius 6,371,000 metres.
    Step 3: Return the resulting arc distance in metres.
    """
    lat1_rad = math.radians(latitude_a)
    lon1_rad = math.radians(longitude_a)
    lat2_rad = math.radians(latitude_b)
    lon2_rad = math.radians(longitude_b)

    delta_lat = lat2_rad - lat1_rad
    delta_lon = lon2_rad - lon1_rad

    sin_half_lat = math.sin(delta_lat / 2.0)
    sin_half_lon = math.sin(delta_lon / 2.0)
    haversine_term = (
        sin_half_lat * sin_half_lat
        + math.cos(lat1_rad) * math.cos(lat2_rad) * sin_half_lon * sin_half_lon
    )
    central_angle = 2.0 * math.atan2(math.sqrt(haversine_term), math.sqrt(1.0 - haversine_term))
    return EARTH_RADIUS_METERS * central_angle


def parse_wkt_linestring(wkt_text: str) -> list[tuple[float, float]]:
    """
    Convert a SQL Server WKT LINESTRING into a Python list of (latitude, longitude)
    tuples.
    """
    if not wkt_text:
        return []

    cleaned_text = wkt_text.strip()
    upper_text = cleaned_text.upper()
    if upper_text == "LINESTRING EMPTY":
        return []
    if not upper_text.startswith("LINESTRING"):
        raise ValueError(f"Expected WKT LINESTRING, got: {wkt_text[:40]}")

    open_paren = cleaned_text.find("(")
    close_paren = cleaned_text.rfind(")")
    if open_paren == -1 or close_paren == -1 or close_paren <= open_paren:
        raise ValueError(f"Invalid WKT LINESTRING format: {wkt_text[:40]}")

    body = cleaned_text[open_paren + 1 : close_paren]
    route_points: list[tuple[float, float]] = []
    for raw_pair in body.split(","):
        parts = raw_pair.strip().split()
        if len(parts) < 2:
            continue
        longitude = float(parts[0])
        latitude = float(parts[1])
        route_points.append((latitude, longitude))

    return route_points


def to_wkt_linestring(route_points: list[tuple[float, float]]) -> str:
    """
    Convert a list of (latitude, longitude) tuples into a SQL Server WKT
    LINESTRING string ready for geography::STGeomFromText.

    Consecutive duplicate points are skipped because SQL Server rejects degenerate
    repeated vertices or single-point lines. Each coordinate is formatted in WKT
    order as 'longitude latitude'.
    """
    unique_points: list[tuple[float, float]] = []
    for latitude, longitude in route_points:
        rounded_point = (round(latitude, 6), round(longitude, 6))
        if not unique_points or unique_points[-1] != rounded_point:
            unique_points.append(rounded_point)

    if len(unique_points) < 2:
        raise ValueError("A valid LINESTRING requires at least two distinct coordinates.")

    coordinate_pairs = [f"{longitude} {latitude}" for latitude, longitude in unique_points]
    return f"LINESTRING ({', '.join(coordinate_pairs)})"


def compute_cumulative_distances_m(route_points: list[tuple[float, float]]) -> list[float]:
    """
    Compute the running distance in metres from the start of a route to every
    vertex along the polyline.
    """
    if not route_points:
        return []

    cumulative_distances: list[float] = [0.0]
    total_distance_m = 0.0
    for index in range(1, len(route_points)):
        prev_lat, prev_lon = route_points[index - 1]
        curr_lat, curr_lon = route_points[index]
        total_distance_m += haversine_distance_m(prev_lat, prev_lon, curr_lat, curr_lon)
        cumulative_distances.append(total_distance_m)

    return cumulative_distances


def find_nearest_vertex(
    route_points: list[tuple[float, float]],
    target_point: tuple[float, float],
) -> tuple[int, float]:
    """
    Find the vertex on a route polyline that is closest to a given coordinate.

    Scans every vertex in route_points using Haversine distance and returns a
    (vertex_index, distance_m) tuple representing the closest point on the route
    and how far away the target point is in metres.
    """
    if not route_points:
        raise ValueError("Cannot find nearest vertex on an empty route.")

    target_lat, target_lon = target_point
    nearest_index = 0
    nearest_distance_m = float("inf")

    for index, (vertex_lat, vertex_lon) in enumerate(route_points):
        distance_m = haversine_distance_m(vertex_lat, vertex_lon, target_lat, target_lon)
        if distance_m < nearest_distance_m:
            nearest_distance_m = distance_m
            nearest_index = index

    return nearest_index, nearest_distance_m


def simplify_polyline(
    route_points: list[tuple[float, float]],
    tolerance_m: float = 50.0,
) -> list[tuple[float, float]]:
    """
    Reduce the number of vertices in a route polyline while preserving its road
    shape within a given metre tolerance using the Ramer-Douglas-Peucker algorithm.

    Uses an explicit stack instead of recursion so long road geometries never hit
    Python recursion limits. Perpendicular distances are approximated in metres using
    local cosine-scaled latitude/longitude offsets, which is accurate for city and
    inter-city distances while keeping the implementation simple and dependency-free.
    """
    if len(route_points) <= 2 or tolerance_m <= 0:
        return list(route_points)

    def perpendicular_distance_m(
        point: tuple[float, float],
        line_start: tuple[float, float],
        line_end: tuple[float, float],
    ) -> float:
        meters_per_lat_deg = 111_320.0
        reference_lat_rad = math.radians((line_start[0] + line_end[0]) / 2.0)
        meters_per_lon_deg = 111_320.0 * math.cos(reference_lat_rad)

        point_x_m = (point[1] - line_start[1]) * meters_per_lon_deg
        point_y_m = (point[0] - line_start[0]) * meters_per_lat_deg
        segment_dx_m = (line_end[1] - line_start[1]) * meters_per_lon_deg
        segment_dy_m = (line_end[0] - line_start[0]) * meters_per_lat_deg

        segment_length_sq = segment_dx_m * segment_dx_m + segment_dy_m * segment_dy_m
        if segment_length_sq == 0.0:
            return math.hypot(point_x_m, point_y_m)

        projection_ratio = max(
            0.0,
            min(1.0, (point_x_m * segment_dx_m + point_y_m * segment_dy_m) / segment_length_sq),
        )
        closest_x_m = projection_ratio * segment_dx_m
        closest_y_m = projection_ratio * segment_dy_m
        return math.hypot(point_x_m - closest_x_m, point_y_m - closest_y_m)

    keep_flags = [False] * len(route_points)
    keep_flags[0] = True
    keep_flags[-1] = True

    index_ranges: list[tuple[int, int]] = [(0, len(route_points) - 1)]
    while index_ranges:
        start_index, end_index = index_ranges.pop()
        if end_index - start_index <= 1:
            continue

        max_deviation_m = -1.0
        farthest_index = start_index
        for candidate_index in range(start_index + 1, end_index):
            deviation_m = perpendicular_distance_m(
                route_points[candidate_index],
                route_points[start_index],
                route_points[end_index],
            )
            if deviation_m > max_deviation_m:
                max_deviation_m = deviation_m
                farthest_index = candidate_index

        if max_deviation_m > tolerance_m:
            keep_flags[farthest_index] = True
            index_ranges.append((start_index, farthest_index))
            index_ranges.append((farthest_index, end_index))

    return [point for point, should_keep in zip(route_points, keep_flags) if should_keep]


def densify_polyline(
    route_points: list[tuple[float, float]],
    step_distance_m: float = 250.0,
) -> list[tuple[float, float]]:
    """
    Insert evenly spaced intermediate points along any segment longer than
    step_distance_m.

    Used when building straight-line fallback routes (when an external routing API
    is unreachable) so that vertex projection can still locate intermediate pickups
    and drop-offs along long straight segments.
    """
    if len(route_points) < 2 or step_distance_m <= 0:
        return list(route_points)

    densified_points: list[tuple[float, float]] = [route_points[0]]
    for index in range(1, len(route_points)):
        start_lat, start_lon = route_points[index - 1]
        end_lat, end_lon = route_points[index]
        segment_distance_m = haversine_distance_m(start_lat, start_lon, end_lat, end_lon)
        num_subsegments = max(1, math.ceil(segment_distance_m / step_distance_m))

        for step in range(1, num_subsegments + 1):
            fraction = step / num_subsegments
            interpolated_lat = start_lat + (end_lat - start_lat) * fraction
            interpolated_lon = start_lon + (end_lon - start_lon) * fraction
            densified_points.append((interpolated_lat, interpolated_lon))

    return densified_points

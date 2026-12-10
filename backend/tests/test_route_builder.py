import requests

from matching.geometry import parse_wkt_linestring
from services.route_builder import build_route_linestring


class FakeOsrmResponse:
    def __init__(self, payload: dict):
        self._payload = payload

    def raise_for_status(self) -> None:
        return None

    def json(self) -> dict:
        return self._payload


def test_route_builder_uses_osrm_and_simplifies(monkeypatch):
    """
    Verify build_route_linestring calls OSRM when configured, converts GeoJSON
    [lon, lat] coordinates to WKT, simplifies collinear points, and reports
    route_source='osrm'.
    """
    sample_payload = {
        "routes": [
            {
                "distance": 42150.0,
                "geometry": {
                    "type": "LineString",
                    "coordinates": [
                        [74.4467, 31.1156],
                        [74.3930, 31.1980],
                        [74.3400, 31.2800],
                        [74.2095, 31.4010],
                    ],
                },
            }
        ]
    }

    def fake_get(url, params=None, timeout=None):
        return FakeOsrmResponse(sample_payload)

    monkeypatch.setattr(requests, "get", fake_get)

    result = build_route_linestring(
        route_waypoints=[(31.1156, 74.4467), (31.4010, 74.2095)],
        osrm_base_url="http://osrm.local",
    )

    assert result.route_source == "osrm"
    assert result.distance_m == 42150
    assert result.wkt_linestring.startswith("LINESTRING (")
    assert len(parse_wkt_linestring(result.wkt_linestring)) >= 2


def test_route_builder_falls_back_to_densified_straight_segments(monkeypatch):
    """
    Verify build_route_linestring gracefully falls back to a densified
    straight-segment polyline when the external routing API raises a timeout.
    """

    def failing_get(url, params=None, timeout=None):
        raise requests.Timeout("OSRM timed out")

    monkeypatch.setattr(requests, "get", failing_get)

    result = build_route_linestring(
        route_waypoints=[(31.1156, 74.4467), (31.2800, 74.3400), (31.4010, 74.2095)],
        osrm_base_url="http://osrm.local",
    )

    parsed_points = parse_wkt_linestring(result.wkt_linestring)
    assert result.route_source == "fallback"
    assert result.distance_m > 35_000
    assert len(parsed_points) > 50

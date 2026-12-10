from datetime import datetime
from pydantic import BaseModel, Field, model_validator

from matching.geometry import haversine_distance_m


class GeoPoint(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class MatchSearchRequest(BaseModel):
    pickup: GeoPoint
    dropoff: GeoPoint
    desired_departure: datetime
    seats_requested: int = Field(default=1, ge=1, le=4)

    @model_validator(mode="after")
    def validate_distinct_pickup_and_dropoff(self) -> "MatchSearchRequest":
        """
        Ensure the passenger's pickup and drop-off locations are not the same point.

        Rejects degenerate searches where pickup and drop-off are closer than 50
        metres so overlap division never operates on a zero-length trip.
        """
        trip_distance_m = haversine_distance_m(
            self.pickup.latitude,
            self.pickup.longitude,
            self.dropoff.latitude,
            self.dropoff.longitude,
        )
        if trip_distance_m < 50.0:
            raise ValueError("Pickup and drop-off coordinates must be at least 50 metres apart.")
        return self


class RideEndpointSummary(BaseModel):
    name: str
    latitude: float
    longitude: float


class MatchResultItem(BaseModel):
    ride_id: int
    driver_id: int
    driver_name: str
    driver_rating: float | None
    departure_time: datetime
    available_seats: int
    price_per_seat: float
    match_score: float
    estimated_detour_m: int
    pickup_offset_m: int
    dropoff_offset_m: int
    overlap_ratio: float
    time_diff_min: int
    origin: RideEndpointSummary
    destination: RideEndpointSummary


class MatchSearchResponse(BaseModel):
    count: int
    matches: list[MatchResultItem]

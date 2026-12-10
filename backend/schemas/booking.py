from datetime import datetime
from pydantic import BaseModel, Field, model_validator

from schemas.ride import RideLocationPoint


class RideRequestCreate(BaseModel):
    pickup_location_id: int
    dropoff_location_id: int
    seats_requested: int = Field(default=1, ge=1, le=4)
    message: str | None = Field(default=None, max_length=300)

    @model_validator(mode="after")
    def validate_distinct_locations(self) -> "RideRequestCreate":
        """Ensure pickup and drop-off locations are different."""
        if self.pickup_location_id == self.dropoff_location_id:
            raise ValueError("Pickup and drop-off locations must be different.")
        return self


class RideRequestResponse(BaseModel):
    request_id: int
    ride_id: int
    passenger_id: int
    pickup_location_id: int
    dropoff_location_id: int
    seats_requested: int
    match_score: float | None
    detour_m: int | None
    message: str | None
    status: str
    created_at: datetime
    responded_at: datetime | None


class IncomingRequestItem(BaseModel):
    request_id: int
    ride_id: int
    departure_time: datetime
    passenger_id: int
    passenger_name: str
    passenger_rating: float | None
    seats_requested: int
    match_score: float | None
    detour_m: int | None
    message: str | None
    pickup: RideLocationPoint
    dropoff: RideLocationPoint
    created_at: datetime


class MyRequestItem(BaseModel):
    request_id: int
    ride_id: int
    departure_time: datetime
    ride_status: str
    driver_id: int
    driver_name: str
    price_per_seat: float
    seats_requested: int
    match_score: float | None
    detour_m: int | None
    message: str | None
    status: str
    pickup: RideLocationPoint
    dropoff: RideLocationPoint
    created_at: datetime
    responded_at: datetime | None

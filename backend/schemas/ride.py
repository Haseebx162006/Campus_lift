from datetime import datetime
from pydantic import BaseModel, Field, model_validator


class WaypointInput(BaseModel):
    location_id: int
    eta_offset_min: int | None = Field(default=None, ge=0)


class RideCreateRequest(BaseModel):
    vehicle_id: int
    origin_location_id: int
    destination_location_id: int
    waypoints: list[WaypointInput] = Field(default_factory=list)
    departure_time: datetime
    total_seats: int = Field(..., ge=1, le=8)
    price_per_seat: float = Field(..., ge=0.0)
    max_detour_m: int = Field(default=3000, ge=0, le=15000)

    @model_validator(mode="after")
    def validate_route_points(self) -> "RideCreateRequest":
        """Ensure origin, destination, and waypoints are distinct location IDs."""
        if self.origin_location_id == self.destination_location_id:
            raise ValueError("Origin and destination locations must be different.")

        all_ids = [self.origin_location_id] + [w.location_id for w in self.waypoints] + [self.destination_location_id]
        if len(all_ids) != len(set(all_ids)):
            raise ValueError("Route origin, waypoints, and destination must not repeat locations.")
        return self


class RideUpdateRequest(BaseModel):
    departure_time: datetime | None = None
    price_per_seat: float | None = Field(default=None, ge=0.0)
    max_detour_m: int | None = Field(default=None, ge=0, le=15000)


class RideLocationPoint(BaseModel):
    location_id: int
    name: str
    latitude: float
    longitude: float
    is_campus: bool


class WaypointResponse(BaseModel):
    waypoint_id: int
    sequence_no: int
    eta_offset_min: int | None
    location: RideLocationPoint


class RideSummaryResponse(BaseModel):
    ride_id: int
    driver_id: int
    driver_name: str
    driver_rating: float | None
    departure_time: datetime
    total_seats: int
    available_seats: int
    price_per_seat: float
    status: str
    route_distance_m: int | None
    max_detour_m: int
    origin: RideLocationPoint
    destination: RideLocationPoint


class RideDetailResponse(RideSummaryResponse):
    vehicle_id: int
    vehicle_make_model: str
    vehicle_color: str | None
    vehicle_plate_number: str
    waypoints: list[WaypointResponse]


class ConfirmedPassengerItem(BaseModel):
    ride_passenger_id: int
    passenger_id: int
    full_name: str
    phone: str | None
    seats_booked: int
    fare_amount: float
    pickup: RideLocationPoint
    dropoff: RideLocationPoint


class MyRidesResponse(BaseModel):
    as_driver: list[RideSummaryResponse]
    as_passenger: list[RideSummaryResponse]

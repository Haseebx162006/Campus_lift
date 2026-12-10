from pydantic import BaseModel, Field, field_validator


class VehicleCreateRequest(BaseModel):
    make_model: str = Field(..., min_length=2, max_length=50)
    color: str | None = Field(default=None, max_length=30)
    plate_number: str = Field(..., min_length=3, max_length=15)
    passenger_seats: int = Field(..., ge=1, le=8)

    @field_validator("plate_number")
    @classmethod
    def normalize_plate(cls, value: str) -> str:
        """Trim and uppercase plate_number."""
        cleaned = value.strip().upper()
        if len(cleaned) < 3:
            raise ValueError("Plate number must be at least 3 characters.")
        return cleaned


class VehicleUpdateRequest(BaseModel):
    make_model: str | None = Field(default=None, min_length=2, max_length=50)
    color: str | None = Field(default=None, max_length=30)
    passenger_seats: int | None = Field(default=None, ge=1, le=8)
    is_active: bool | None = None


class VehicleResponse(BaseModel):
    vehicle_id: int
    owner_id: int
    make_model: str
    color: str | None
    plate_number: str
    passenger_seats: int
    is_active: bool

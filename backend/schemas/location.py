from pydantic import BaseModel, Field


class LocationCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    address_line: str | None = Field(default=None, max_length=250)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class LocationResponse(BaseModel):
    location_id: int
    owner_user_id: int | None
    university_id: int | None
    name: str
    address_line: str | None
    latitude: float
    longitude: float
    is_campus: bool
    distance_m: int | None = None

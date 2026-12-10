from pydantic import BaseModel, Field


class UserMeResponse(BaseModel):
    user_id: int
    university_id: int
    email: str
    role: str
    is_email_verified: bool
    full_name: str
    phone: str | None
    university_id_number: str | None
    department: str | None
    bio: str | None
    avatar_url: str | None
    can_drive: bool
    rating_avg: float | None
    rating_count: int


class UpdateProfileRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=20)
    university_id_number: str | None = Field(default=None, max_length=30)
    department: str | None = Field(default=None, max_length=80)
    bio: str | None = Field(default=None, max_length=300)
    avatar_url: str | None = Field(default=None, max_length=500)


class PublicUserProfileResponse(BaseModel):
    user_id: int
    full_name: str
    department: str | None
    bio: str | None
    avatar_url: str | None
    can_drive: bool
    rating_avg: float | None
    rating_count: int

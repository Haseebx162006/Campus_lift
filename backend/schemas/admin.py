from datetime import datetime

from pydantic import BaseModel, Field


class DriverRequestCreate(BaseModel):
    note: str | None = Field(default=None, max_length=300)


class DriverRequestItem(BaseModel):
    request_id: int
    user_id: int
    full_name: str
    email: str
    department: str | None
    status: str
    note: str | None
    created_at: datetime
    reviewed_at: datetime | None


class AdminStatsResponse(BaseModel):
    total_users: int
    active_users: int
    blocked_users: int
    total_drivers: int
    pending_driver_requests: int
    total_rides: int


class AdminUserItem(BaseModel):
    user_id: int
    email: str
    full_name: str
    role: str
    department: str | None
    is_active: bool
    is_email_verified: bool
    can_drive: bool
    created_at: datetime

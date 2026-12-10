
from sqlalchemy import (
    CheckConstraint,
    Column,
    DECIMAL,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Unicode,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mssql import DATETIME2, TINYINT


from db.database import Base


class RideRequest(Base):
    __tablename__ = "ride_requests"
    request_id = Column(Integer, Identity(), primary_key=True, index=True)
    ride_id = Column(Integer, ForeignKey("rides.ride_id", ondelete="NO ACTION"), nullable=False)
    passenger_id = Column(Integer, ForeignKey("users.id", ondelete="NO ACTION"), nullable=False)
    pickup_location_id = Column(Integer, ForeignKey("locations.location_id"), nullable=False)
    dropoff_location_id = Column(Integer, ForeignKey("locations.location_id"), nullable=False)

    seats_requested = Column(TINYINT, nullable=False)
    match_score = Column(DECIMAL(5, 2), nullable=True)
    detour_m = Column(Integer, nullable=True)
    message = Column(Unicode(300), nullable=True)
    status = Column(Unicode(10), nullable=False, server_default="Pending")
    created_at = Column(DATETIME2(precision=3), nullable=False, server_default=text("SYSUTCDATETIME()"))
    responded_at = Column(DATETIME2(precision=3), nullable=True)

    __table_args__ = (
        CheckConstraint(
            "seats_requested BETWEEN 1 AND 4",
            name="ck_seats_requested",
        ),
        CheckConstraint(
            "status IN ('Pending','Accepted','Rejected','Cancelled','Expired')",
            name="ck_ride_request_status_validation",
        ),
        UniqueConstraint(
            "request_id",
            "ride_id",
            "passenger_id",
            name="uq_rr_composite",
        ),
        Index(
            "ux_rr_active_per_passenger",
            "ride_id",
            "passenger_id",
            unique=True,
            mssql_where=text("status IN ('Pending','Accepted')"),
        ),
    )
from sqlalchemy import (
    CheckConstraint,
    Column,
    DECIMAL,
    ForeignKeyConstraint,
    Identity,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mssql import DATETIME2, TINYINT

from db.database import Base


class RidePassenger(Base):
    __tablename__ = "ride_passengers"

    ride_passenger_id = Column(Integer, Identity(), primary_key=True)
    request_id = Column(Integer, nullable=False, unique=True)
    ride_id = Column(Integer, nullable=False)
    passenger_id = Column(Integer, nullable=False)
    seats_booked = Column(TINYINT, nullable=False)
    fare_amount = Column(DECIMAL(8, 2), nullable=False)
    status = Column(String(10), nullable=False, server_default="Confirmed")
    confirmed_at = Column(
        DATETIME2(precision=3),
        nullable=False,
        server_default=text("SYSUTCDATETIME()"),
    )
    cancelled_at = Column(DATETIME2(precision=3), nullable=True)

    __table_args__ = (
        ForeignKeyConstraint(
            ["request_id", "ride_id", "passenger_id"],
            ["ride_requests.request_id", "ride_requests.ride_id", "ride_requests.passenger_id"],
            name="fk_ride_passenger_request",
        ),
        UniqueConstraint("ride_id", "passenger_id", name="uq_ride_passenger"),
        CheckConstraint("seats_booked BETWEEN 1 AND 4", name="ck_ride_passengers_seats"),
        CheckConstraint(
            "status IN ('Confirmed','Cancelled','NoShow','Completed')",
            name="ck_ride_passengers_status",
        ),
    )

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    ForeignKey,
    Identity,
    Index,
    Integer,
    String,
    Unicode,
    text,
)
from sqlalchemy.dialects.mssql import TINYINT

from db.database import Base


class Vehicle(Base):
    __tablename__ = "vehicles"

    vehicle_id = Column(Integer, Identity(), primary_key=True, index=True)
    owner_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="NO ACTION"),
        nullable=False,
    )
    make_model = Column(Unicode(50), nullable=False)
    color = Column(Unicode(30), nullable=True)
    plate_number = Column(String(15), nullable=False, unique=True)
    passenger_seats = Column(TINYINT, nullable=False)
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("1"))

    __table_args__ = (
        CheckConstraint("passenger_seats BETWEEN 1 AND 8", name="ck_vehicles_passenger_seats"),
        Index("ix_vehicles_owner", "owner_id"),
    )

from sqlalchemy import (
    CheckConstraint,
    Column,
    ForeignKey,
    Identity,
    Integer,
    SmallInteger,
    UniqueConstraint,
)
from sqlalchemy.dialects.mssql import TINYINT

from db.database import Base


class RideWaypoint(Base):
    __tablename__ = "ride_waypoints"

    waypoint_id = Column(Integer, Identity(), primary_key=True, index=True)
    ride_id = Column(
        Integer,
        ForeignKey("rides.ride_id", ondelete="CASCADE"),
        nullable=False,
    )
    location_id = Column(
        Integer,
        ForeignKey("locations.location_id", ondelete="NO ACTION"),
        nullable=False,
    )
    sequence_no = Column(TINYINT, nullable=False)
    eta_offset_min = Column(SmallInteger, nullable=True)

    __table_args__ = (
        CheckConstraint("sequence_no >= 1", name="ck_ride_waypoints_sequence"),
        UniqueConstraint("ride_id", "sequence_no", name="uq_ride_waypoints_seq"),
        UniqueConstraint("ride_id", "location_id", name="uq_ride_waypoints_loc"),
    )

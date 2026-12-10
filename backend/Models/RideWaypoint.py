# This is a intermediate between our route and i have used 
# surrogate key here 
from sqlalchemy import (
    CheckConstraint,
    Column,
    Integer,
    ForeignKey,
    String,
    Identity,
    SmallInteger,
    UniqueConstraint
)
from sqlalchemy.dialects.mssql import TINYINT

from db.database import Base

class RideWaypoint(Base):
    __tablename__ = "ride_waypoints"

    id = Column(Integer, Identity(), primary_key=True, index=True)
    ride_id = Column(Integer, ForeignKey("rides.ride_id", ondelete="CASCADE"), nullable=False)
    location_id = Column(Integer, ForeignKey("locations.location_id", ondelete="NO ACTION"), nullable=False)
    sequence_number = Column(TINYINT,nullable=False)

    # This is estimated time of arrival , can be null 
    eta_offset_max = Column(SmallInteger, nullable=True)


    __table_args__ =(
        CheckConstraint(
            "sequence_number >= 1", name= "ck_sequence_number_positive"
            
        ),
        UniqueConstraint("ride_id","sequence_number", name="uq_ride_sequence_number"),
    )





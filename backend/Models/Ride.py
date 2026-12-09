from sqlalchemy import (
    DDL,
    Column,
    Identity,
    Index,
    Integer,
    String,
    Bolean,
    FetchedValue,
    Decimal,
    Unicode,
    ForeignKey,
    CheckConstraint,
    text
)
from db.database import Base
from sqlalchemy.dialects.mssql import DATETIME2, TINYINT,ROWVERSION
from Models.Location import Geography
from sqlalchemy.orm import deferred
from sqlalchemy import event





class Ride(Base):

    __tablename__ = "rides"

    ride_id = Column(Integer, Identity(),primary_key=True, index=True)
    driver_id = Column(Integer,ForeignKey("users.id",ondelete="CASCADE"),nullable=False)
    university_id = Column(Integer,ForeignKey("universities.university_id",ondelete="CASCADE"),nullable=False)
    vehicle_id = Column(Integer,ForeignKey("vehicles.vehicle_id",ondelete="CASCADE"),nullable=False)
    origin_location_id = Column(Integer,ForeignKey("locations.location_id",ondelete="CASCADE"),nullable=False)
    destination_location_id = Column(Integer,ForeignKey("locations.location_id",ondelete="CASCADE"),nullable=False)
    total_seats= Column(TINYINT,nullable=False) 
    departure_time= Column(DATETIME2(precision=0),nullable=False)
    available_seats= Column(TINYINT,nullable=False)
    price = Column(Decimal(8,2),nullable=False)
    status = Column(String(255),nullable=False, server_default="scheduled")
    route_line= deferred(Geography(), nullable =True)
    route_distance_m = Column(Integer,nullable=True)
    max_route_Detour_m = Column(Integer,nullable=False, server_default=text("3000"))
    row_version = Column(ROWVERSION,FetchedValue())
    created_at = Column(DATETIME2(precision=3), nullable=False,
                        server_default=text("SYSUTCDATETIME()"))
    

    __table_args__=(
        CheckConstraint(
            "destination_location_id <> orgin_location_id",name="ck_rides_location",
        ),
        CheckConstraint(
            "avaialble_seats <= total_seats",name="ck_availibilty_Seats"
        ),
        CheckConstraint(
            "total_seats BETWEEN 1 AND 8",name="ck_total_seats_capacity"
        ),
        CheckConstraint(
            "price >=0", name = "ck_price_validation"
        ),
        CheckConstraint(
            "status IN ('scheduled','in_progress','completed','cancelled')", name="ck_status_validation"
        ),
        CheckConstraint(
            "max_route_Detour_m BETWEEN 0 AND 10000", name="ck_max_route_detour"
        ),
        Index(
            "ix_ride_search",
            departure_time,
            mssql_include =["available_seats","driver_id"],
            mssql_where= text("status = 'scheduled' AND available_seats > 0")
           
        ),
        Index("ix_rides_driver_departure", driver_id, departure_time.desc())
    )

    __mapper_args__ = {
        "version_id_col":row_version,
        "version_id_generator":False,
        "eager_defaults":True
    }


event.listen(
    Ride.__table__, "after_create",
      DDL("CREATE SPATIAL INDEX six_rides_route ON rides(route_line)").execute_if(dialect="mssql"),
)
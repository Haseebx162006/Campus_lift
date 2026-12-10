from sqlalchemy import (
    CheckConstraint,
    Column,
    DDL,
    FetchedValue,
    ForeignKey,
    Identity,
    Index,
    Integer,
    String,
    event,
    text,
)
from sqlalchemy.dialects.mssql import DATETIME2, DECIMAL, ROWVERSION, TINYINT
from sqlalchemy.orm import deferred

from Models.Location import Geography
from db.database import Base


class Ride(Base):
    __tablename__ = "rides"

    ride_id = Column(Integer, Identity(), primary_key=True, index=True)
    driver_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="NO ACTION"),
        nullable=False,
    )
    vehicle_id = Column(
        Integer,
        ForeignKey("vehicles.vehicle_id", ondelete="NO ACTION"),
        nullable=False,
    )
    origin_location_id = Column(
        Integer,
        ForeignKey("locations.location_id", ondelete="NO ACTION"),
        nullable=False,
    )
    destination_location_id = Column(
        Integer,
        ForeignKey("locations.location_id", ondelete="NO ACTION"),
        nullable=False,
    )
    departure_time = Column(DATETIME2(precision=0), nullable=False)
    total_seats = Column(TINYINT, nullable=False)
    available_seats = Column(TINYINT, nullable=False)
    price_per_seat = Column(DECIMAL(8, 2), nullable=False)
    status = Column(String(12), nullable=False, server_default="Scheduled")
    route_line = deferred(Column(Geography(), nullable=True))
    route_distance_m = Column(Integer, nullable=True)
    max_detour_m = Column(Integer, nullable=False, server_default=text("3000"))
    row_version = Column(ROWVERSION, FetchedValue())
    created_at = Column(
        DATETIME2(precision=3),
        nullable=False,
        server_default=text("SYSUTCDATETIME()"),
    )

    __table_args__ = (
        CheckConstraint(
            "destination_location_id <> origin_location_id",
            name="ck_rides_route",
        ),
        CheckConstraint(
            "available_seats <= total_seats",
            name="ck_rides_seats",
        ),
        CheckConstraint(
            "total_seats BETWEEN 1 AND 8",
            name="ck_rides_total_seats",
        ),
        CheckConstraint(
            "price_per_seat >= 0",
            name="ck_rides_price",
        ),
        CheckConstraint(
            "status IN ('Scheduled','InProgress','Completed','Cancelled')",
            name="ck_rides_status",
        ),
        CheckConstraint(
            "max_detour_m BETWEEN 0 AND 15000",
            name="ck_rides_detour",
        ),
        Index(
            "ix_ride_search",
            departure_time,
            mssql_include=["available_seats", "driver_id"],
            mssql_where=text("status = 'Scheduled'"),
        ),
        Index("ix_rides_driver_departure", driver_id, departure_time.desc()),
    )

    __mapper_args__ = {
        "version_id_col": row_version,
        "version_id_generator": False,
        "eager_defaults": True,
    }


event.listen(
    Ride.__table__,
    "after_create",
    DDL("CREATE SPATIAL INDEX six_rides_route ON rides(route_line) USING GEOGRAPHY_AUTO_GRID").execute_if(dialect="mssql"),
)

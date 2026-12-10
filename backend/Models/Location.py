from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DDL,
    DECIMAL,
    ForeignKey,
    Index,
    Integer,
    Unicode,
    event,
    text,
)
from sqlalchemy.orm import deferred
from sqlalchemy.types import UserDefinedType

from db.database import Base


class Geography(UserDefinedType):
    cache_ok = True

    def get_col_spec(self, **kw):
        return "GEOGRAPHY"


class Location(Base):
    __tablename__ = "locations"

    location_id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    university_id = Column(Integer, ForeignKey("universities.university_id", ondelete="SET NULL"), nullable=True)
    name = Column(Unicode(150), nullable=False)
    address_line = Column(Unicode(250), nullable=True)
    latitude_decimal = Column(DECIMAL(9, 6), nullable=False)
    longitude_decimal = Column(DECIMAL(9, 6), nullable=False)
    geo = deferred(Column(Geography(), nullable=True))
    is_campus = Column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("0"),
    )

    __table_args__ = (
        CheckConstraint("latitude_decimal BETWEEN -90 AND 90", name="ck_locations_latitude"),
        CheckConstraint("longitude_decimal BETWEEN -180 AND 180", name="ck_locations_longitude"),
        Index("ix_locations_university_campus", "university_id", "is_campus"),
    )


event.listen(
    Location.__table__,
    "after_create",
    DDL("CREATE SPATIAL INDEX six_locations_geo ON locations(geo)").execute_if(dialect="mssql"),
)
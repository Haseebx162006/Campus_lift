from sqlalchemy import (
    CheckConstraint,
    Column,
    ForeignKey,
    Identity,
    Integer,
    Unicode,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mssql import TIME, TINYINT

from db.database import Base


class FavoriteRoute(Base):
    __tablename__ = "favorite_routes"

    favorite_route_id = Column(Integer, Identity(), primary_key=True)
    user_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    name = Column(Unicode(60), nullable=False)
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
    preferred_time = Column(TIME(precision=0), nullable=True)
    days_mask = Column(TINYINT, nullable=False, default=0, server_default=text("0"))

    __table_args__ = (
        CheckConstraint("days_mask BETWEEN 0 AND 127", name="ck_favorite_routes_days_mask"),
        UniqueConstraint("user_id", "name", name="uq_favorite_routes_user_name"),
    )

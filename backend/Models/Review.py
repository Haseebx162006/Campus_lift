from sqlalchemy import (
    CheckConstraint,
    Column,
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


class Review(Base):
    __tablename__ = "reviews"

    review_id = Column(Integer, Identity(), primary_key=True)
    ride_id = Column(
        Integer,
        ForeignKey("rides.ride_id", ondelete="NO ACTION"),
        nullable=False,
    )
    reviewer_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="NO ACTION"),
        nullable=False,
    )
    reviewee_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="NO ACTION"),
        nullable=False,
    )
    rating = Column(TINYINT, nullable=False)
    comment = Column(Unicode(500), nullable=True)
    created_at = Column(
        DATETIME2(precision=3),
        nullable=False,
        server_default=text("SYSUTCDATETIME()"),
    )

    __table_args__ = (
        CheckConstraint("reviewer_id <> reviewee_id", name="ck_reviews_distinct_users"),
        CheckConstraint("rating BETWEEN 1 AND 5", name="ck_reviews_rating"),
        UniqueConstraint("ride_id", "reviewer_id", "reviewee_id", name="uq_reviews_ride_pair"),
        Index("ix_reviews_reviewee", reviewee_id, mssql_include=["rating"]),
    )

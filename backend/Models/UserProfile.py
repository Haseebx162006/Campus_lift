from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    ForeignKey,
    Integer,
    String,
    Unicode,
    text,
)
from sqlalchemy.dialects.mssql import DECIMAL

from db.database import Base


class UserProfile(Base):
    __tablename__ = "user_profiles"

    user_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="CASCADE"),
        primary_key=True,
    )
    full_name = Column(Unicode(120), nullable=False)
    phone = Column(String(20), nullable=True)
    university_id_number = Column(String(30), nullable=True)
    department = Column(Unicode(80), nullable=True)
    bio = Column(Unicode(300), nullable=True)
    avatar_url = Column(String(500), nullable=True)
    can_drive = Column(Boolean, nullable=False, default=False, server_default=text("0"))
    rating_avg = Column(DECIMAL(3, 2), nullable=True)
    rating_count = Column(Integer, nullable=False, default=0, server_default=text("0"))

    __table_args__ = (
        CheckConstraint("rating_avg BETWEEN 1 AND 5", name="ck_user_profiles_rating_avg"),
    )

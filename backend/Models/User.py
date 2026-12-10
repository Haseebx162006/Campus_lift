import enum

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    Index,
    Integer,
    String,
    text,
)
from datetime import datetime
from db.database import Base


class UserMode(str,enum.Enum):
    STUDENT = "STUDENT"
    DRIVER = "DRIVER"
    ADMIN = "ADMIN"

class User(Base):

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hash_password = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True)
    mode = Column(Enum(UserMode), default=UserMode.STUDENT)
    is_email_verified = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    mobile_number = Column(String(20), nullable=True)
    cnic = Column(String(20), nullable=True)

    __table_args__ = (
        Index(
            "uq_users_cnic",
            "cnic",
            unique=True,
            mssql_where=text("cnic IS NOT NULL"),
        ),
    )
from sqlalchemy import (
    Boolean,
    CHAR,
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
from sqlalchemy.dialects.mssql import DATETIME2, TINYINT

from db.database import Base


class User(Base):
    __tablename__ = "users"

    user_id = Column(Integer, Identity(), primary_key=True, index=True)
    university_id = Column(
        Integer,
        ForeignKey("universities.university_id", ondelete="NO ACTION"),
        nullable=False,
    )
    email = Column(Unicode(255), nullable=False, unique=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(10), nullable=False, server_default="Student")
    is_email_verified = Column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("0"),
    )
    verification_token_hash = Column(CHAR(64), nullable=True)
    verification_expires_at = Column(DATETIME2(precision=3), nullable=True)
    password_reset_token_hash = Column(CHAR(64), nullable=True)
    password_reset_expires_at = Column(DATETIME2(precision=3), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("1"))
    failed_login_count = Column(
        TINYINT,
        nullable=False,
        default=0,
        server_default=text("0"),
    )
    locked_until = Column(DATETIME2(precision=3), nullable=True)
    last_login_at = Column(DATETIME2(precision=3), nullable=True)
    created_at = Column(
        DATETIME2(precision=3),
        nullable=False,
        server_default=text("SYSUTCDATETIME()"),
    )
    updated_at = Column(
        DATETIME2(precision=3),
        nullable=False,
        server_default=text("SYSUTCDATETIME()"),
    )

    __table_args__ = (
        CheckConstraint("role IN ('Student','Staff','Admin')", name="ck_users_role"),
        Index("ix_users_university", "university_id"),
    )

from sqlalchemy import (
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
from sqlalchemy.dialects.mssql import DATETIME2

from db.database import Base


class DriverRequest(Base):
    __tablename__ = "driver_requests"

    request_id = Column(Integer, Identity(), primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    status = Column(
        String(20),
        nullable=False,
        default="Pending",
        server_default="Pending",
    )
    note = Column(Unicode(300), nullable=True)
    created_at = Column(
        DATETIME2(precision=3),
        nullable=False,
        server_default=text("SYSUTCDATETIME()"),
    )
    reviewed_at = Column(DATETIME2(precision=3), nullable=True)
    reviewed_by = Column(Integer, nullable=True)

    __table_args__ = (
        CheckConstraint(
            "status IN ('Pending','Approved','Rejected')",
            name="ck_driver_requests_status",
        ),
        Index("ix_driver_requests_user_status", "user_id", "status"),
    )

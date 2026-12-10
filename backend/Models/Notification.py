from sqlalchemy import (
    BigInteger,
    Boolean,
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


class Notification(Base):
    __tablename__ = "notifications"

    notification_id = Column(BigInteger, Identity(), primary_key=True)
    user_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    type = Column(String(30), nullable=False)
    title = Column(Unicode(100), nullable=False)
    body = Column(Unicode(300), nullable=False)
    ref_type = Column(String(20), nullable=True)
    ref_id = Column(Integer, nullable=True)
    is_read = Column(Boolean, nullable=False, default=False, server_default=text("0"))
    created_at = Column(
        DATETIME2(precision=3),
        nullable=False,
        server_default=text("SYSUTCDATETIME()"),
    )
    read_at = Column(DATETIME2(precision=3), nullable=True)

    __table_args__ = (
        CheckConstraint(
            "type IN ('RequestReceived','RequestAccepted','RequestRejected','RideCancelled','NewMessage','ReviewReceived')",
            name="ck_notifications_type",
        ),
        Index(
            "ix_notification_unread",
            user_id,
            created_at.desc(),
            mssql_where=text("is_read = 0"),
        ),
    )

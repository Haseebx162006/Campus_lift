from sqlalchemy import (
    CheckConstraint,
    Column,
    ForeignKey,
    Identity,
    Index,
    Integer,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mssql import DATETIME2

from db.database import Base


class Conversation(Base):
    __tablename__ = "conversations"

    conversation_id = Column(Integer, Identity(), primary_key=True)
    user_low_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="NO ACTION"),
        nullable=False,
    )
    user_high_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="NO ACTION"),
        nullable=False,
    )
    ride_id = Column(
        Integer,
        ForeignKey("rides.ride_id", ondelete="NO ACTION"),
        nullable=True,
    )
    last_message_at = Column(DATETIME2(precision=3), nullable=True)
    created_at = Column(
        DATETIME2(precision=3),
        nullable=False,
        server_default=text("SYSUTCDATETIME()"),
    )

    __table_args__ = (
        CheckConstraint("user_low_id < user_high_id", name="ck_conv_order"),
        UniqueConstraint("user_low_id", "user_high_id", name="uq_conv_pair"),
        Index("ix_conv_low_last_msg", user_low_id, last_message_at.desc()),
        Index("ix_conv_high_last_msg", user_high_id, last_message_at.desc()),
    )

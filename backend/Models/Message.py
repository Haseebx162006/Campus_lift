from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Unicode,
    text,
)
from sqlalchemy.dialects.mssql import DATETIME2

from db.database import Base


class Message(Base):
    __tablename__ = "messages"

    message_id = Column(BigInteger, Identity(), primary_key=True)
    conversation_id = Column(
        Integer,
        ForeignKey("conversations.conversation_id", ondelete="CASCADE"),
        nullable=False,
    )
    sender_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="NO ACTION"),
        nullable=False,
    )
    body = Column(Unicode(2000), nullable=False)
    sent_at = Column(
        DATETIME2(precision=3),
        nullable=False,
        server_default=text("SYSUTCDATETIME()"),
    )
    delivered_at = Column(DATETIME2(precision=3), nullable=True)
    read_at = Column(DATETIME2(precision=3), nullable=True)

    __table_args__ = (
        CheckConstraint("LEN(body) > 0", name="ck_msg_body"),
        Index("ix_message_conv", conversation_id, message_id.desc()),
        Index(
            "ix_message_unread",
            conversation_id,
            sender_id,
            mssql_where=text("read_at IS NULL"),
        ),
    )

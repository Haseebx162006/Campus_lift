from sqlalchemy import CHAR, BigInteger, Column, ForeignKey, Identity, Index, Integer, String, Unicode
from sqlalchemy.dialects.mssql import DATETIME2, UNIQUEIDENTIFIER

from db.database import Base


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    refresh_token_id = Column(BigInteger, Identity(), primary_key=True)
    user_id = Column(
        Integer,
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    token_hash = Column(CHAR(64), nullable=False, unique=True)
    family_id = Column(UNIQUEIDENTIFIER, nullable=False)
    expires_at = Column(DATETIME2(precision=3), nullable=False)
    revoked_at = Column(DATETIME2(precision=3), nullable=True)
    replaced_by_id = Column(
        BigInteger,
        ForeignKey("refresh_tokens.refresh_token_id", ondelete="NO ACTION"),
        nullable=True,
    )
    user_agent = Column(Unicode(200), nullable=True)
    ip_address = Column(String(45), nullable=True)

    __table_args__ = (
        Index("ix_refresh_tokens_user_family", "user_id", "family_id"),
    )

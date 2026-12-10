from sqlalchemy import Boolean, Column, Identity, Integer, String, Unicode, text
from sqlalchemy.dialects.mssql import DATETIME2

from db.database import Base


class University(Base):
    __tablename__ = "universities"

    university_id = Column(Integer, Identity(), primary_key=True, index=True)
    name = Column(Unicode(150), nullable=False, unique=True)
    short_name = Column(Unicode(30), nullable=False)
    email_domain = Column(String(100), nullable=False, unique=True)
    city = Column(Unicode(80), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("1"))
    created_at = Column(
        DATETIME2(precision=3),
        nullable=False,
        server_default=text("SYSUTCDATETIME()"),
    )

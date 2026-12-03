
from sqlalchemy import (
    Column,
    String,
    Unicode,
    Integer,
)
from db.database import Base


class University(Base):

    __tablename__ = "universities"


    university_id = Column(Integer, primary_key=True, index=True)
    name= Column(Unicode(150), nullable=False, unique=True)
    short_name= Column(Unicode(30))
    email_domain= Column(String(100), nullable=False, unique=True)
    city= Column(Unicode(80), nullable=False)
    is_active= Column(Integer, default=1)
    created_at= Column(String(30), nullable=False)

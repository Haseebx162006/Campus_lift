# This class contains the non sensitive data of the user and has a
# 1 to 1 relationship with user class


from sqlalchemy import (
    DateTime,
    Integer,
    Numeric,
    String, 
    Boolean,
    Column,Enum,
    ForeignKey,Unicode
)
from datetime import datetime
from db.database import Base


class UserProfile(Base):

    __tablename__ = "user_profiles"

    user_id = Column(Integer,ForeignKey("users.id",ondelete="CASCADE"),primary_key=True)
    full_name= Column(Unicode(120),nullable=False)
    phone_number=Column(String(11),nullable=False,unique=True)
    profile_picture_link= Column(String(500),nullable=True)
    department = Column(String(20),nullable=False)
    bio= Column(Unicode(300),nullable=True)
    average_rating = Column(Numeric(3,2),nullable=True)
    average_rating_count = Column(Integer,nullable=True,default=0)







# This is the class of a vehicle and is used to store information about the vehicle
# There is One to many relationship between the vehicle and the user class. A user can have multiple vehicles but a vehicle can only belong to one user.


from sqlalchemy import (
    DateTime,
    Integer,
    String,
    Unicode,
    Column,
    ForeignKey)

from db.database import Base



class Vehicle(Base):
    __tablename__ = "vehicles"

    vehicle_id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False) # this is the owner of the vehicle
    vehicle_name =Column(Unicode(100), nullable=False)
    Vehicle_number = Column(String(20), nullable=False, unique=True)
    passenger_capacity = Column(Integer, nullable=False)
    is_active = Column(Integer, default=1) # 1 means active and 0 means inactive
    
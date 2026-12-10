from routes.admin import router as admin_router
from routes.auth import router as auth_router
from routes.chat import router as chat_router
from routes.locations import router as locations_router
from routes.matching import router as matching_router
from routes.requests import router as requests_router
from routes.rides import router as rides_router
from routes.users import router as users_router
from routes.vehicles import router as vehicles_router

__all__ = [
    "admin_router",
    "auth_router",
    "chat_router",
    "locations_router",
    "matching_router",
    "requests_router",
    "rides_router",
    "users_router",
    "vehicles_router",
]

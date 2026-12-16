from fastapi import FastAPI
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from core.limiter import limiter
from routes.admin import router as admin_router
from routes.auth import router as auth_router
from routes.chat import router as chat_router
from routes.locations import router as locations_router
from routes.matching import router as matching_router
from routes.notifications import router as notifications_router
from routes.requests import router as requests_router
from routes.rides import router as rides_router
from routes.users import router as users_router
from routes.vehicles import router as vehicles_router


def create_app() -> FastAPI:
    application = FastAPI(title="CampusLift API", version="0.1.0")
    application.state.limiter = limiter
    application.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    application.include_router(auth_router)
    application.include_router(admin_router)
    application.include_router(users_router)
    application.include_router(vehicles_router)
    application.include_router(locations_router)
    application.include_router(rides_router)
    application.include_router(requests_router)
    application.include_router(matching_router)
    application.include_router(notifications_router)
    application.include_router(chat_router)

    @application.get("/health")
    def health_check() -> dict[str, str]:
        """Basic liveness endpoint."""
        return {"status": "ok"}

    return application


app = create_app()

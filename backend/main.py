from fastapi import FastAPI

from routes.matching import router as matching_router


def create_app() -> FastAPI:
    """
    Create and configure the CampusLift FastAPI application instance.

    Registers the health check route and the route matching API router so the
    server can be started with uvicorn main:app or tested via FastAPI TestClient.
    """
    application = FastAPI(title="CampusLift API", version="0.1.0")
    application.include_router(matching_router)

    @application.get("/health")
    def health_check() -> dict[str, str]:
        """
        Return a minimal liveness payload confirming the API server is running.
        """
        return {"status": "ok"}

    return application


app = create_app()

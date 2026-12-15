from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str
    jwt_secret_key: str = "campuslift-dev-secret-key-change-in-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 14
    verification_token_expire_hours: int = 24
    verification_code_expire_minutes: int = 15
    password_reset_token_expire_minutes: int = 60
    max_failed_login_attempts: int = 5
    lockout_minutes: int = 15
    allowed_email_domain: str = "cuilahore.edu.pk"
    cookie_secure: bool = False
    osrm_base_url: str = ""
    frontend_url: str = "http://localhost:3000"
    gmail_client_id: str = ""
    gmail_client_secret: str = ""
    gmail_refresh_token: str = ""
    gmail_sender_email: str = ""
    gmail_sender_name: str = "CampusLift"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()

from pydantic import BaseModel, EmailStr, Field, field_validator

from core.security import is_allowed_university_email, normalize_email


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=10, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=20)
    university_id_number: str | None = Field(default=None, max_length=30)
    department: str | None = Field(default=None, max_length=80)

    @field_validator("email")
    @classmethod
    def check_cui_email(cls, value: str) -> str:
        """Restrict registration strictly to @cuilahore.edu.pk addresses."""
        normalized = normalize_email(value)
        if not is_allowed_university_email(normalized):
            raise ValueError("Only @cuilahore.edu.pk email addresses are allowed.")
        return normalized


class VerifyEmailRequest(BaseModel):
    email: EmailStr
    code: str = Field(..., min_length=6, max_length=6, pattern=r"^\d{6}$")

    @field_validator("email")
    @classmethod
    def check_cui_email(cls, value: str) -> str:
        """Restrict verification strictly to @cuilahore.edu.pk addresses."""
        normalized = normalize_email(value)
        if not is_allowed_university_email(normalized):
            raise ValueError("Only @cuilahore.edu.pk email addresses are allowed.")
        return normalized


class ResendVerificationRequest(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def check_cui_email(cls, value: str) -> str:
        """Restrict resend requests strictly to @cuilahore.edu.pk addresses."""
        normalized = normalize_email(value)
        if not is_allowed_university_email(normalized):
            raise ValueError("Only @cuilahore.edu.pk email addresses are allowed.")
        return normalized


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def check_cui_email(cls, value: str) -> str:
        """Restrict login strictly to @cuilahore.edu.pk addresses."""
        normalized = normalize_email(value)
        if not is_allowed_university_email(normalized):
            raise ValueError("Only @cuilahore.edu.pk email addresses are allowed.")
        return normalized


class ForgotPasswordRequest(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def check_cui_email(cls, value: str) -> str:
        """Restrict password reset requests strictly to @cuilahore.edu.pk addresses."""
        normalized = normalize_email(value)
        if not is_allowed_university_email(normalized):
            raise ValueError("Only @cuilahore.edu.pk email addresses are allowed.")
        return normalized


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10, max_length=256)
    new_password: str = Field(..., min_length=10, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class MessageResponse(BaseModel):
    message: str

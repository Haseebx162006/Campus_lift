from fastapi import APIRouter, BackgroundTasks, Cookie, Depends, Request, Response, status
from sqlalchemy.orm import Session

from Models.User import User
from core.config import get_settings
from core.deps import get_current_user
from core.limiter import limiter
from db.database import get_db
from schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    RegisterRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    TokenResponse,
    VerifyEmailRequest,
)
from services import auth_service


router = APIRouter(prefix="/api/v1/auth", tags=["auth"])
REFRESH_COOKIE_NAME = "refresh_token"


def set_refresh_cookie(response: Response, raw_refresh_token: str) -> None:
    """Attach the opaque refresh token as an HttpOnly SameSite=Strict cookie."""
    settings = get_settings()
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_refresh_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        max_age=settings.refresh_token_expire_days * 86400,
        path="/api/v1/auth",
    )


@router.post("/register", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("3/hour")
def register(
    request: Request,
    payload: RegisterRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Register a @cuilahore.edu.pk user and send a 6-digit email verification code."""
    auth_service.register_user(db, payload, background_tasks=background_tasks)
    return MessageResponse(
        message="Registration successful. Enter the 6-digit verification code sent to your @cuilahore.edu.pk email."
    )


@router.post("/verify-email", response_model=MessageResponse)
@limiter.limit("5/minute")
def verify_email(
    request: Request,
    payload: VerifyEmailRequest,
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Confirm and activate an account using its 6-digit email verification code."""
    auth_service.verify_email_code(db, payload.email, payload.code)
    return MessageResponse(message="Email verified! Your account is now active and you can sign in.")


@router.post("/resend-verification", response_model=MessageResponse)
@limiter.limit("3/hour")
def resend_verification(
    request: Request,
    payload: ResendVerificationRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Resend verification code for an unverified @cuilahore.edu.pk account."""
    auth_service.resend_verification(db, payload.email, background_tasks=background_tasks)
    return MessageResponse(
        message="If the account exists and is unverified, a new 6-digit verification code has been sent."
    )


@router.post("/login", response_model=TokenResponse)
@limiter.limit("5/minute")
def login(
    request: Request,
    response: Response,
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Authenticate a verified @cuilahore.edu.pk user and issue access + refresh tokens."""
    token_response, raw_refresh_token = auth_service.login_user(
        db=db,
        payload=payload,
        user_agent=request.headers.get("user-agent"),
        ip_address=request.client.host if request.client else None,
    )
    set_refresh_cookie(response, raw_refresh_token)
    return token_response


@router.post("/refresh", response_model=TokenResponse)
def refresh_token(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    refresh_token_cookie: str | None = Cookie(default=None, alias=REFRESH_COOKIE_NAME),
) -> TokenResponse:
    """Rotate the refresh token cookie and return a new short-lived access token."""
    token_response, new_raw_token = auth_service.refresh_session(
        db=db,
        raw_refresh_token=refresh_token_cookie,
        user_agent=request.headers.get("user-agent"),
        ip_address=request.client.host if request.client else None,
    )
    set_refresh_cookie(response, new_raw_token)
    return token_response


@router.post("/logout", response_model=MessageResponse)
def logout(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token_cookie: str | None = Cookie(default=None, alias=REFRESH_COOKIE_NAME),
) -> MessageResponse:
    """Revoke the current refresh token session and clear the cookie."""
    auth_service.logout_session(db, refresh_token_cookie)
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/api/v1/auth")
    return MessageResponse(message="Logged out successfully.")


@router.post("/logout-all", response_model=MessageResponse)
def logout_all(
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Revoke all active refresh token sessions for the current user."""
    auth_service.logout_all_sessions(db, current_user.user_id)
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path="/api/v1/auth")
    return MessageResponse(message="All sessions revoked.")


@router.post("/forgot-password", response_model=MessageResponse)
@limiter.limit("3/hour")
def forgot_password(
    request: Request,
    payload: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Request a password reset link for an active @cuilahore.edu.pk account."""
    auth_service.request_password_reset(db, payload.email, background_tasks=background_tasks)
    return MessageResponse(
        message="If an active account exists for this email, a password reset link has been sent."
    )


@router.post("/reset-password", response_model=MessageResponse)
@limiter.limit("5/hour")
def reset_password(
    request: Request,
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Reset account password using a valid one-time reset token."""
    auth_service.reset_password_with_token(db, payload.token, payload.new_password)
    return MessageResponse(
        message="Password reset successfully. You can now sign in with your new password."
    )

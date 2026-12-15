import base64
from email.message import EmailMessage
from email.utils import formataddr
import html
import logging
import threading
import time
from typing import Any
from urllib.parse import quote

import requests

from core.config import Settings, get_settings


logger = logging.getLogger(__name__)

GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"

_token_lock = threading.Lock()
_cached_token: dict[str, Any] = {
    "access_token": None,
    "expires_at": 0.0,
    "cache_key": None,
}


def clear_token_cache() -> None:
    """Reset the in-memory Gmail OAuth access token cache."""
    with _token_lock:
        _cached_token["access_token"] = None
        _cached_token["expires_at"] = 0.0
        _cached_token["cache_key"] = None


def is_gmail_configured(settings: Settings | None = None) -> bool:
    """Return True when all required Gmail OAuth settings are populated."""
    cfg = settings or get_settings()
    return bool(
        cfg.gmail_client_id
        and cfg.gmail_client_secret
        and cfg.gmail_refresh_token
        and cfg.gmail_sender_email
    )


def _get_gmail_access_token(settings: Settings) -> str:
    """Exchange the stored OAuth refresh token for a cached short-lived access token."""
    cache_key = (settings.gmail_client_id, settings.gmail_refresh_token)
    now = time.monotonic()

    with _token_lock:
        if (
            _cached_token["access_token"]
            and _cached_token["cache_key"] == cache_key
            and now < float(_cached_token["expires_at"]) - 60.0
        ):
            return str(_cached_token["access_token"])

        response = requests.post(
            GOOGLE_TOKEN_URL,
            data={
                "client_id": settings.gmail_client_id,
                "client_secret": settings.gmail_client_secret,
                "refresh_token": settings.gmail_refresh_token,
                "grant_type": "refresh_token",
            },
            timeout=15,
        )
        if not response.ok:
            raise RuntimeError(
                f"Failed to refresh Gmail OAuth access token (HTTP {response.status_code})."
            )

        payload = response.json()
        access_token = payload.get("access_token")
        if not access_token:
            raise RuntimeError("Gmail OAuth token response did not include access_token.")

        expires_in = int(payload.get("expires_in", 3600))
        _cached_token["access_token"] = access_token
        _cached_token["expires_at"] = time.monotonic() + max(expires_in, 60)
        _cached_token["cache_key"] = cache_key
        return str(access_token)


def build_raw_mime_message(
    *,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str | None,
    sender_email: str,
    sender_name: str,
) -> str:
    """Build a base64url-encoded RFC 2822 MIME email payload for the Gmail API."""
    message = EmailMessage()
    message["From"] = formataddr((sender_name, sender_email))
    message["To"] = to_email
    message["Subject"] = subject
    message.set_content(text_body)
    if html_body:
        message.add_alternative(html_body, subtype="html")
    return base64.urlsafe_b64encode(message.as_bytes()).decode("ascii")


def _render_html_email(
    *,
    heading: str,
    intro: str,
    highlight_code: str | None = None,
    details: list[tuple[str, str]] | None = None,
    cta_label: str | None = None,
    cta_url: str | None = None,
    footer_note: str = "COMSATS University Islamabad, Lahore Campus · @cuilahore.edu.pk",
) -> str:
    """Render a consistent, escaped HTML email template matching CampusLift styling."""
    code_html = ""
    if highlight_code:
        code_html = (
            '<div style="margin:20px 0;padding:16px 20px;background:#fffbe6;border:2px solid #172a46;'
            'border-radius:12px;text-align:center;">'
            '<div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;'
            'color:#5a6a84;margin-bottom:6px;">Verification Code</div>'
            f'<div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;'
            f'font-size:32px;font-weight:800;letter-spacing:0.28em;color:#172a46;">'
            f'{html.escape(highlight_code)}</div>'
            "</div>"
        )

    rows_html = ""
    if details:
        rows = "".join(
            f'<tr><td style="padding:6px 10px;color:#5a6a84;font-size:13px;font-weight:700;'
            f'text-transform:uppercase;letter-spacing:0.04em;white-space:nowrap;">{html.escape(label)}</td>'
            f'<td style="padding:6px 10px;color:#172a46;font-size:14px;font-weight:600;">'
            f'{html.escape(value)}</td></tr>'
            for label, value in details
        )
        rows_html = (
            '<table role="presentation" style="width:100%;border-collapse:collapse;'
            'background:#f2f7fc;border:1px solid #d6e8f5;border-radius:10px;margin:18px 0;">'
            f"{rows}</table>"
        )

    cta_html = ""
    if cta_label and cta_url:
        safe_url = html.escape(cta_url, quote=True)
        cta_html = (
            '<div style="margin:24px 0 18px;">'
            f'<a href="{safe_url}" style="display:inline-block;background:#f7e64a;color:#172a46;'
            'border:2px solid #172a46;border-radius:10px;padding:12px 22px;font-size:14px;'
            f'font-weight:700;text-decoration:none;">{html.escape(cta_label)}</a>'
            "</div>"
            f'<p style="margin:0 0 12px;font-size:12px;color:#5a6a84;word-break:break-all;">'
            f'Or copy this link: <a href="{safe_url}" style="color:#2563a8;">{safe_url}</a></p>'
        )

    return (
        '<!DOCTYPE html><html lang="en"><body style="margin:0;padding:24px;background:#f2f7fc;'
        'font-family:Inter,Segoe UI,Arial,sans-serif;color:#172a46;">'
        '<div style="max-width:560px;margin:0 auto;background:#ffffff;border:2px solid #172a46;'
        'border-radius:14px;overflow:hidden;">'
        '<div style="background:#172a46;color:#ffffff;padding:18px 24px;">'
        '<div style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;'
        'color:#f7e64a;">CampusLift · CUI Lahore</div>'
        f'<h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;color:#ffffff;">{html.escape(heading)}</h1>'
        "</div>"
        '<div style="padding:24px;">'
        f'<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#3c5072;">{html.escape(intro)}</p>'
        f"{code_html}"
        f"{rows_html}"
        f"{cta_html}"
        '<hr style="border:none;border-top:1px solid #d6e8f5;margin:20px 0 14px;" />'
        f'<p style="margin:0;font-size:12px;color:#5a6a84;">{html.escape(footer_note)}</p>'
        "</div></div></body></html>"
    )


def send_email(
    *,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str | None = None,
) -> bool:
    """Send an email via the Gmail REST API. Returns False if Gmail OAuth is unconfigured."""
    settings = get_settings()
    if not is_gmail_configured(settings):
        logger.info("Gmail API not configured; skipping email to %s | subject=%s", to_email, subject)
        return False

    raw_message = build_raw_mime_message(
        to_email=to_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
        sender_email=settings.gmail_sender_email,
        sender_name=settings.gmail_sender_name,
    )

    access_token = _get_gmail_access_token(settings)
    response = requests.post(
        GMAIL_SEND_URL,
        headers={"Authorization": f"Bearer {access_token}"},
        json={"raw": raw_message},
        timeout=15,
    )

    if response.status_code == 401:
        clear_token_cache()
        access_token = _get_gmail_access_token(settings)
        response = requests.post(
            GMAIL_SEND_URL,
            headers={"Authorization": f"Bearer {access_token}"},
            json={"raw": raw_message},
            timeout=15,
        )

    if not response.ok:
        raise RuntimeError(f"Gmail API send failed (HTTP {response.status_code}): {response.text[:300]}")

    return True


def send_email_safe(
    *,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str | None = None,
) -> bool:
    """Best-effort email sender for background notifications that must not raise."""
    try:
        return send_email(
            to_email=to_email,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
        )
    except Exception:
        logger.exception("Failed sending email to %s (subject=%s)", to_email, subject)
        return False


def send_verification_email(
    to_email: str,
    verification_code: str,
    full_name: str | None = None,
) -> None:
    """Send the 6-digit @cuilahore.edu.pk account verification code via Gmail API."""
    settings = get_settings()
    verify_url = f"{settings.frontend_url.rstrip('/')}/verify-email?email={quote(to_email)}"
    greeting = f"Hi {full_name}," if full_name else "Hi,"
    if not is_gmail_configured(settings):
        logger.info(
            "Verification code for %s: %s (page: %s)",
            to_email,
            verification_code,
            verify_url,
        )
        return

    text_body = (
        f"{greeting}\n\n"
        "Welcome to CampusLift! Enter this 6-digit verification code to activate your "
        f"@cuilahore.edu.pk account (expires in {settings.verification_code_expire_minutes} minutes):\n\n"
        f"Verification Code: {verification_code}\n\n"
        f"Verification page: {verify_url}\n\n"
        "If you did not create a CampusLift account, you can safely ignore this email.\n"
    )
    html_body = _render_html_email(
        heading="Your CampusLift verification code",
        intro=(
            f"{greeting} Enter the 6-digit code below on CampusLift to verify your "
            "@cuilahore.edu.pk email address and activate your account."
        ),
        highlight_code=verification_code,
        details=[
            ("Account", to_email),
            ("Expires in", f"{settings.verification_code_expire_minutes} minutes"),
        ],
        cta_label="Open Verification Page",
        cta_url=verify_url,
    )
    send_email_safe(
        to_email=to_email,
        subject=f"Your CampusLift verification code: {verification_code}",
        text_body=text_body,
        html_body=html_body,
    )


def send_password_reset_email(to_email: str, raw_token: str) -> None:
    """Send the one-time password reset email via Gmail API."""
    settings = get_settings()
    reset_url = f"{settings.frontend_url.rstrip('/')}/reset-password?token={raw_token}"
    if not is_gmail_configured(settings):
        logger.info("Password reset link for %s: %s", to_email, reset_url)
        return

    text_body = (
        "We received a request to reset your CampusLift password.\n\n"
        f"Open this link within {settings.password_reset_token_expire_minutes} minutes:\n"
        f"{reset_url}\n\n"
        "If you did not request a password reset, you can safely ignore this email.\n"
    )
    html_body = _render_html_email(
        heading="Reset your CampusLift password",
        intro=(
            "We received a request to reset your CampusLift password. Resetting your password "
            "automatically signs out all active sessions."
        ),
        details=[
            ("Account", to_email),
            ("Expires in", f"{settings.password_reset_token_expire_minutes} minutes"),
        ],
        cta_label="Reset Password",
        cta_url=reset_url,
    )
    send_email_safe(
        to_email=to_email,
        subject="Reset your CampusLift password",
        text_body=text_body,
        html_body=html_body,
    )


def send_driver_request_status_email(
    *,
    to_email: str,
    full_name: str,
    status: str,
    note: str | None = None,
) -> None:
    """Notify a user when an Admin approves or rejects their driver verification request."""
    settings = get_settings()
    approved = status == "Approved"
    subject = (
        "CampusLift Driver Mode Approved"
        if approved
        else "Update on your CampusLift Driver Request"
    )
    intro = (
        f"Hi {full_name}, your driver verification request has been approved! You can now publish "
        "rides along your commute corridor."
        if approved
        else f"Hi {full_name}, your driver verification request was not approved at this time."
    )
    details = [("Status", status)]
    if note:
        details.append(("Reviewer note", note))
    cta_path = "/rides/new" if approved else "/vehicles"
    cta_label = "Publish a Ride" if approved else "Review Vehicle Details"
    cta_url = f"{settings.frontend_url.rstrip('/')}{cta_path}"

    text_body = f"{intro}\n\nStatus: {status}\n" + (f"Note: {note}\n" if note else "") + f"\nOpen: {cta_url}\n"
    html_body = _render_html_email(
        heading=subject,
        intro=intro,
        details=details,
        cta_label=cta_label,
        cta_url=cta_url,
    )
    send_email_safe(
        to_email=to_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )


def send_booking_request_received_email(
    *,
    to_email: str,
    driver_name: str,
    passenger_name: str,
    pickup_name: str,
    dropoff_name: str,
    departure_time_str: str,
    seats_requested: int,
    match_score: float | None,
    ride_id: int,
) -> None:
    """Notify a driver when a passenger submits a new seat request."""
    settings = get_settings()
    inbox_url = f"{settings.frontend_url.rstrip('/')}/requests"
    score_text = f"{match_score:.0f}/100" if match_score is not None else "N/A"
    subject = f"New seat request for Ride #{ride_id}"
    intro = f"Hi {driver_name}, {passenger_name} requested {seats_requested} seat(s) on your scheduled ride."
    details = [
        ("Passenger", passenger_name),
        ("Pickup", pickup_name),
        ("Drop-off", dropoff_name),
        ("Departure (UTC)", departure_time_str),
        ("Seats requested", str(seats_requested)),
        ("Corridor match", score_text),
    ]
    text_body = (
        f"{intro}\n\n"
        f"Pickup: {pickup_name}\nDrop-off: {dropoff_name}\n"
        f"Departure (UTC): {departure_time_str}\nSeats: {seats_requested}\nMatch score: {score_text}\n\n"
        f"Review request: {inbox_url}\n"
    )
    html_body = _render_html_email(
        heading=subject,
        intro=intro,
        details=details,
        cta_label="Open Driver Inbox",
        cta_url=inbox_url,
    )
    send_email_safe(
        to_email=to_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )


def send_booking_status_email(
    *,
    to_email: str,
    recipient_name: str,
    event_type: str,
    counterparty_name: str,
    pickup_name: str,
    dropoff_name: str,
    departure_time_str: str,
    seats: int,
    ride_id: int,
) -> None:
    """Notify a passenger or driver of a booking decision (accepted, rejected, cancelled)."""
    settings = get_settings()
    ride_url = f"{settings.frontend_url.rstrip('/')}/rides/{ride_id}"

    if event_type == "accepted":
        subject = f"Seat confirmed for Ride #{ride_id}"
        intro = (
            f"Hi {recipient_name}, {counterparty_name} accepted your seat request! Exact pickup "
            "coordinates unlock automatically within 24 hours of departure."
        )
        status_label = "Confirmed"
    elif event_type == "rejected":
        subject = f"Update on your request for Ride #{ride_id}"
        intro = f"Hi {recipient_name}, {counterparty_name} could not accommodate your request for Ride #{ride_id}."
        status_label = "Rejected"
    else:
        subject = f"Booking cancelled on Ride #{ride_id}"
        intro = f"Hi {recipient_name}, {counterparty_name} cancelled their booking on Ride #{ride_id}."
        status_label = "Cancelled"

    details = [
        ("Status", status_label),
        ("Corridor", f"{pickup_name} -> {dropoff_name}"),
        ("Departure (UTC)", departure_time_str),
        ("Seats", str(seats)),
    ]
    text_body = (
        f"{intro}\n\nStatus: {status_label}\nCorridor: {pickup_name} -> {dropoff_name}\n"
        f"Departure (UTC): {departure_time_str}\nSeats: {seats}\n\nView ride: {ride_url}\n"
    )
    html_body = _render_html_email(
        heading=subject,
        intro=intro,
        details=details,
        cta_label="View Ride Details",
        cta_url=ride_url,
    )
    send_email_safe(
        to_email=to_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )


def send_ride_cancelled_email(
    *,
    to_email: str,
    passenger_name: str,
    driver_name: str,
    origin_name: str,
    destination_name: str,
    departure_time_str: str,
    ride_id: int,
) -> None:
    """Notify an affected passenger when a driver cancels a scheduled ride."""
    settings = get_settings()
    search_url = f"{settings.frontend_url.rstrip('/')}/search"
    subject = f"Ride #{ride_id} was cancelled by the driver"
    intro = (
        f"Hi {passenger_name}, {driver_name} cancelled Ride #{ride_id} ({origin_name} -> "
        f"{destination_name}). You can search for another matching corridor ride."
    )
    details = [
        ("Route", f"{origin_name} -> {destination_name}"),
        ("Scheduled departure (UTC)", departure_time_str),
        ("Status", "Cancelled"),
    ]
    text_body = (
        f"{intro}\n\nRoute: {origin_name} -> {destination_name}\n"
        f"Scheduled departure (UTC): {departure_time_str}\n\nFind another ride: {search_url}\n"
    )
    html_body = _render_html_email(
        heading=subject,
        intro=intro,
        details=details,
        cta_label="Search Matching Rides",
        cta_url=search_url,
    )
    send_email_safe(
        to_email=to_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )

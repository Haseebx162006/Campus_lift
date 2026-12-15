import base64
from email import message_from_bytes

import pytest

from core.config import get_settings
from services import email_service


class _FakeResponse:
    def __init__(self, status_code: int, payload: dict | None = None, text: str = ""):
        self.status_code = status_code
        self._payload = payload or {}
        self.text = text

    @property
    def ok(self) -> bool:
        return 200 <= self.status_code < 300

    def json(self) -> dict:
        return self._payload


def _configure_gmail(monkeypatch) -> None:
    monkeypatch.setenv("GMAIL_CLIENT_ID", "test-client-id")
    monkeypatch.setenv("GMAIL_CLIENT_SECRET", "test-client-secret")
    monkeypatch.setenv("GMAIL_REFRESH_TOKEN", "test-refresh-token")
    monkeypatch.setenv("GMAIL_SENDER_EMAIL", "campuslift.sender@gmail.com")
    monkeypatch.setenv("GMAIL_SENDER_NAME", "CampusLift")
    monkeypatch.setenv("FRONTEND_URL", "https://campuslift.example.com")
    get_settings.cache_clear()
    email_service.clear_token_cache()


def test_send_email_skips_when_gmail_unconfigured(monkeypatch):
    calls: list[str] = []

    def fail_if_called(*args, **kwargs):
        calls.append(args[0])
        raise AssertionError("requests.post should not be called when Gmail is unconfigured")

    monkeypatch.setattr(email_service.requests, "post", fail_if_called)

    sent = email_service.send_email(
        to_email="sp23-bcs-001@cuilahore.edu.pk",
        subject="Hello",
        text_body="Test body",
    )
    assert sent is False
    assert calls == []


def test_send_email_caches_token_and_posts_base64url_mime(monkeypatch):
    _configure_gmail(monkeypatch)
    calls: list[tuple[str, dict]] = []

    def fake_post(url: str, **kwargs):
        calls.append((url, kwargs))
        if url == email_service.GOOGLE_TOKEN_URL:
            return _FakeResponse(200, {"access_token": "ya29.test-access", "expires_in": 3600})
        if url == email_service.GMAIL_SEND_URL:
            return _FakeResponse(200, {"id": "msg-123"})
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(email_service.requests, "post", fake_post)

    assert email_service.send_email(
        to_email="sp23-bcs-001@cuilahore.edu.pk",
        subject="Verify account",
        text_body="Plain text link",
        html_body="<p>HTML link</p>",
    ) is True

    # Second send reuses the cached access token instead of hitting GOOGLE_TOKEN_URL again.
    assert email_service.send_email(
        to_email="sp23-bcs-002@cuilahore.edu.pk",
        subject="Second email",
        text_body="Second body",
    ) is True

    token_calls = [c for c in calls if c[0] == email_service.GOOGLE_TOKEN_URL]
    send_calls = [c for c in calls if c[0] == email_service.GMAIL_SEND_URL]
    assert len(token_calls) == 1
    assert len(send_calls) == 2

    first_send_kwargs = send_calls[0][1]
    assert first_send_kwargs["headers"]["Authorization"] == "Bearer ya29.test-access"
    raw_b64 = first_send_kwargs["json"]["raw"]
    parsed = message_from_bytes(base64.urlsafe_b64decode(raw_b64.encode("ascii")))
    assert parsed["To"] == "sp23-bcs-001@cuilahore.edu.pk"
    assert "campuslift.sender@gmail.com" in parsed["From"]
    assert parsed["Subject"] == "Verify account"


def test_send_email_retries_once_on_401_and_safe_wrapper_catches(monkeypatch):
    _configure_gmail(monkeypatch)
    token_count = 0
    send_count = 0

    def fake_post(url: str, **kwargs):
        nonlocal token_count, send_count
        if url == email_service.GOOGLE_TOKEN_URL:
            token_count += 1
            return _FakeResponse(200, {"access_token": f"token-{token_count}", "expires_in": 3600})
        if url == email_service.GMAIL_SEND_URL:
            send_count += 1
            if send_count == 1:
                return _FakeResponse(401, text="Unauthorized")
            return _FakeResponse(200, {"id": "msg-retried"})
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(email_service.requests, "post", fake_post)

    assert email_service.send_email(
        to_email="sp23-bcs-001@cuilahore.edu.pk",
        subject="Retry test",
        text_body="Body",
    ) is True
    assert token_count == 2
    assert send_count == 2

    def failing_post(url: str, **kwargs):
        return _FakeResponse(500, text="Internal error")

    email_service.clear_token_cache()
    monkeypatch.setattr(email_service.requests, "post", failing_post)

    with pytest.raises(RuntimeError):
        email_service.send_email(
            to_email="sp23-bcs-001@cuilahore.edu.pk",
            subject="Fail strict",
            text_body="Body",
        )

    assert email_service.send_email_safe(
        to_email="sp23-bcs-001@cuilahore.edu.pk",
        subject="Fail safe",
        text_body="Body",
    ) is False


def test_send_verification_email_renders_six_digit_code(monkeypatch):
    _configure_gmail(monkeypatch)
    sent_payloads: list[dict] = []

    def fake_post(url: str, **kwargs):
        if url == email_service.GOOGLE_TOKEN_URL:
            return _FakeResponse(200, {"access_token": "ya29.code", "expires_in": 3600})
        if url == email_service.GMAIL_SEND_URL:
            sent_payloads.append(kwargs["json"])
            return _FakeResponse(200, {"id": "msg-code"})
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(email_service.requests, "post", fake_post)
    email_service.send_verification_email("sp23-bcs-001@cuilahore.edu.pk", "482915", full_name="Ayesha")

    assert len(sent_payloads) == 1
    decoded = base64.urlsafe_b64decode(sent_payloads[0]["raw"].encode("ascii")).decode("utf-8")
    assert "482915" in decoded

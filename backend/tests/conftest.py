import pytest

from core.config import get_settings
from services import email_service


@pytest.fixture(autouse=True)
def _disable_live_gmail_in_tests(monkeypatch):
    """Ensure tests do not hit Google OAuth or Gmail APIs unless explicitly mocked/configured."""
    monkeypatch.setenv("GMAIL_CLIENT_ID", "")
    monkeypatch.setenv("GMAIL_CLIENT_SECRET", "")
    monkeypatch.setenv("GMAIL_REFRESH_TOKEN", "")
    monkeypatch.setenv("GMAIL_SENDER_EMAIL", "")
    get_settings.cache_clear()
    email_service.clear_token_cache()
    yield
    get_settings.cache_clear()
    email_service.clear_token_cache()

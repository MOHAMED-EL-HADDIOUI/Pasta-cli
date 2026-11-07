"""Checkout redirects are public, HTTPS-only destinations in production."""
import pytest
from fastapi import HTTPException

from app.api.subscriptions import _require_safe_redirect_url
from app.core.config import settings


def test_production_checkout_redirects_require_public_https(monkeypatch):
    monkeypatch.setattr(settings, "pasta_env", "production")

    for url in ("http://localhost/success", "https://127.0.0.1/callback"):
        with pytest.raises(HTTPException):
            _require_safe_redirect_url(url, "success_url")

    assert _require_safe_redirect_url(
        "https://pasta.app/success", "success_url"
    ) == "https://pasta.app/success"

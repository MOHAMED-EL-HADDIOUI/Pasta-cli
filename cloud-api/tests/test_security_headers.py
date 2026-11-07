"""The header set is defined once, in shared/security_headers.py.

Two services that each spelled out their own headers drift apart. This
test pins the exact set the cloud API sends, and the shared module is
the single definition both services use.
"""

from fastapi.testclient import TestClient

from app.core.security_headers import BASE_HEADERS, TRANSPORT_SECURITY
from app.main import app

client = TestClient(app)


def test_every_response_carries_the_base_headers():
    response = client.get("/health")
    for header, value in BASE_HEADERS.items():
        assert response.headers.get(header) == value, header


def test_transport_security_is_sent_over_tls():
    response = client.get("/health")
    for header, value in TRANSPORT_SECURITY.items():
        assert response.headers.get(header) == value, header


def test_auth_responses_are_never_cacheable():
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "wrong-password"},
    )
    assert response.headers.get("Cache-Control") == "no-store"
    assert response.headers.get("Pragma") == "no-cache"


def test_api_responses_are_never_cacheable():
    response = client.get("/api/v1/workspaces")
    assert response.status_code == 401
    assert response.headers.get("Cache-Control") == "no-store"
    assert response.headers.get("Pragma") == "no-cache"


def test_health_response_is_not_marked_no_store():
    response = client.get("/health")
    assert "no-store" not in response.headers.get("Cache-Control", "")

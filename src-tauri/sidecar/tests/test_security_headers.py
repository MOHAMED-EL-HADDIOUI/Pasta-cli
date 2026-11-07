"""The header set is defined once, in shared/security_headers.py.

The sidecar and the cloud API are deployed separately, so neither can
import the other's code. The shared module is the single definition,
copied into each service by `scripts/sync_shared_headers.py`; this test
pins the exact set the sidecar sends.
"""

from fastapi.testclient import TestClient

from app.core.security_headers import BASE_HEADERS, TRANSPORT_SECURITY
from app.main import app

client = TestClient(app)


def test_every_response_carries_the_base_headers():
    response = client.get("/health")
    for header, value in BASE_HEADERS.items():
        assert response.headers.get(header) == value, header


def test_no_transport_security_over_plain_http():
    """The sidecar speaks plain HTTP on loopback; HSTS would be noise."""
    response = client.get("/health")
    for header in TRANSPORT_SECURITY:
        assert header not in response.headers


def test_the_content_security_policy_locks_the_sidecar_down():
    response = client.get("/health")
    csp = response.headers.get("Content-Security-Policy", "")
    assert "default-src 'none'" in csp
    assert "frame-ancestors 'none'" in csp
    assert "base-uri 'none'" in csp


def test_sidecar_responses_are_not_marked_no_store():
    """`no-store` is reserved for the cloud API's auth paths."""
    response = client.get("/health")
    assert "no-store" not in response.headers.get("Cache-Control", "")

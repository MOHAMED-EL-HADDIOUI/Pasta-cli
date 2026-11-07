"""The audit trail: a request id on every response, and a record per decision.

An auth decision that leaves no trace cannot be reviewed, and a log line
without a request id cannot be tied to the request that caused it.
"""

import json
import logging

import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_db
from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.models.user import User


def override_get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


@pytest.fixture
def audit_records():
    """Collect the structured audit records written during a test."""
    records: list[dict] = []

    class Collector(logging.Handler):
        def emit(self, record):
            records.append(json.loads(record.getMessage()))

    logger = logging.getLogger("pasta.audit")
    previous = logger.handlers
    logger.addHandler(Collector())
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        db.query(User).delete()
        db.commit()
    finally:
        db.close()
    yield records
    logger.handlers = previous


def test_every_response_carries_a_request_id():
    response = client.get("/health")
    request_id = response.headers.get("X-Request-ID")
    assert request_id
    assert request_id == response.headers["x-request-id"]


def test_a_supplied_request_id_is_echoed():
    response = client.get("/health", headers={"X-Request-ID": "trace-1234"})
    assert response.headers["X-Request-ID"] == "trace-1234"


def test_a_hostile_request_id_is_replaced():
    """The id is echoed in a header and written to a log — it must be inert."""
    response = client.get("/health", headers={"X-Request-ID": "bad id\r\nX-Evil: 1"})
    request_id = response.headers["X-Request-ID"]
    assert request_id != "bad id\r\nX-Evil: 1"
    assert "\r" not in request_id and "\n" not in request_id
    assert " " not in request_id


def test_a_login_records_the_decision_and_the_actor(audit_records):
    client.post(
        "/api/v1/auth/register",
        json={"email": "audited@example.com", "password": "secret-123456"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "audited@example.com", "password": "secret-123456"},
    )
    assert login.status_code == 200

    records = [r for r in audit_records if r["event"] == "auth.login"]
    assert records, audit_records
    decision = records[-1]
    assert decision["decision"] == "success"
    assert decision["actor"] == "audited@example.com"
    assert decision["request_id"] == login.headers["X-Request-ID"]
    assert decision["service"] == "cloud-api"


def test_a_failed_login_records_the_failure(audit_records):
    client.post(
        "/api/v1/auth/register",
        json={"email": "audited2@example.com", "password": "secret-123456"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "audited2@example.com", "password": "wrong-password"},
    )
    assert login.status_code == 401
    decisions = [
        r["decision"] for r in audit_records if r["event"] == "auth.login"
    ]
    assert "failure" in decisions


def test_the_audit_log_never_holds_the_password(audit_records):
    client.post(
        "/api/v1/auth/register",
        json={"email": "audited3@example.com", "password": "secret-123456"},
    )
    client.post(
        "/api/v1/auth/login",
        json={"email": "audited3@example.com", "password": "secret-123456"},
    )
    written = json.dumps(audit_records)
    assert "secret-123456" not in written


def test_a_rejected_token_is_recorded(audit_records):
    resp = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer nope"})
    assert resp.status_code == 401
    records = [r for r in audit_records if r["event"] == "auth.token"]
    assert records
    assert records[-1]["decision"] == "rejected"


def test_a_throttled_login_is_recorded(audit_records, monkeypatch):
    """A refused attempt leaves a record, so the block is reviewable."""
    from app.api import auth

    client.post(
        "/api/v1/auth/register",
        json={"email": "throttled@example.com", "password": "secret-123456"},
    )

    hosts = iter(f"host-{i}" for i in range(100))
    monkeypatch.setattr(auth, "_client_host", lambda request: next(hosts, "host-x"))

    for _ in range(5):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "throttled@example.com", "password": "wrong-password"},
        )
        assert resp.status_code == 401, resp.text

    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "throttled@example.com", "password": "secret-123456"},
    )
    assert resp.status_code == 429

    decisions = [r["decision"] for r in audit_records if r["event"] == "auth.login"]
    assert "throttled" in decisions

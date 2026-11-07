"""The sidecar's audit trail: a request id, and a record per access decision.

The sidecar can read the whole indexed corpus, so every request that
touches it is a decision worth recording — and every refusal is worth
recording too.
"""

import json
import logging

import pytest
from fastapi.testclient import TestClient

from app import main
from app.main import app

client = TestClient(app)

CHAT_TOKEN = "chat-token"
INDEX_TOKEN = "index-token"


@pytest.fixture(autouse=True)
def split_tokens(monkeypatch):
    monkeypatch.setattr(main, "_SIDECAR_TOKEN", CHAT_TOKEN)
    monkeypatch.setattr(main, "_SIDECAR_INDEX_TOKEN", INDEX_TOKEN)
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", False)
    yield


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
    response = client.get("/health", headers={"X-Request-ID": "bad id\r\nX-Evil: 1"})
    request_id = response.headers["X-Request-ID"]
    assert "\r" not in request_id and "\n" not in request_id
    assert " " not in request_id


def test_a_refused_request_is_audited(audit_records):
    resp = client.post(
        "/chat",
        json={"workspace_id": "ws-audit", "message": "hi"},
        headers={"X-Pasta-Token": "wrong-token"},
    )
    assert resp.status_code == 403
    records = [r for r in audit_records if r["event"] == "sidecar.access"]
    assert records
    decision = records[-1]
    assert decision["decision"] == "denied"
    assert decision["reason"] == "token_mismatch"
    assert decision["request_id"] == resp.headers["X-Request-ID"]


def test_an_allowed_request_is_audited(audit_records):
    resp = client.post(
        "/chat",
        json={"workspace_id": "ws-audit", "message": "hi"},
        headers={"X-Pasta-Token": CHAT_TOKEN},
    )
    assert resp.status_code not in (403, 503)
    decisions = [
        r["decision"] for r in audit_records if r["event"] == "sidecar.access"
    ]
    assert "allowed" in decisions


def test_the_audit_log_never_holds_the_token(audit_records):
    client.post(
        "/chat",
        json={"workspace_id": "ws-audit", "message": "hi"},
        headers={"X-Pasta-Token": CHAT_TOKEN},
    )
    assert CHAT_TOKEN not in json.dumps(audit_records)

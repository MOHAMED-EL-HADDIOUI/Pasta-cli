"""Operational metrics stay aggregate and behind the local token guard."""
from fastapi.testclient import TestClient

from app.main import app
from app.api import routes
from app import main

client = TestClient(app)


def test_metrics_require_the_chat_token(monkeypatch):
    monkeypatch.setattr(main, "_SIDECAR_TOKEN", "metrics-token")
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", False)

    assert client.get("/metrics").status_code == 403
    response = client.get("/metrics", headers={"X-Pasta-Token": "metrics-token"})
    assert response.status_code == 200
    assert "chat_requests" in response.json()
    assert "average_latency_ms" in response.json()
    assert "message" not in response.json()


def test_metrics_record_only_aggregate_values():
    before = routes.chat_metrics()["chat_requests"]
    routes._record_chat(elapsed=0.012, chunks=2, chars=45, fallback=True)
    current = routes.chat_metrics()

    assert current["chat_requests"] == before + 1
    assert current["retrieved_chunks"] >= 2
    assert current["response_chars"] >= 45
    assert current["chat_fallbacks"] >= 1
    assert current["fallback_rate"] > 0

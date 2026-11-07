"""Capability boundaries: manifest-only indexing, split tokens, egress filter.

The webview holds the chat token, so it must not be able to reach the
file system. The index token never leaves the Rust host, so it must not
be able to read the corpus. And whatever the corpus holds, a
credential-shaped string must not leave the machine.
"""

import pytest
from fastapi.testclient import TestClient

from app import main
from app.api import routes
from app.main import app

client = TestClient(app)

CHAT_TOKEN = "chat-token"
INDEX_TOKEN = "index-token"


@pytest.fixture(autouse=True)
def split_tokens(monkeypatch):
    """Two distinct capabilities, and no writes to the real history dir."""
    monkeypatch.setattr(main, "_SIDECAR_TOKEN", CHAT_TOKEN)
    monkeypatch.setattr(main, "_SIDECAR_INDEX_TOKEN", INDEX_TOKEN)
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", False)
    monkeypatch.setattr(routes, "load_history", lambda workspace_id: [])
    monkeypatch.setattr(routes, "save_history", lambda workspace_id, history: None)
    routes._chat_history.clear()
    yield
    routes._chat_history.clear()


def _index_body(paths):
    return {"workspace_id": "ws-cap", "paths": paths}


def test_index_requires_the_index_token(tmp_path):
    """The chat token — the one the webview holds — cannot index."""
    doc = tmp_path / "notes.md"
    doc.write_text("scope of work")
    resp = client.post(
        "/index",
        json=_index_body([str(doc)]),
        headers={"X-Pasta-Token": CHAT_TOKEN},
    )
    assert resp.status_code == 403


def test_index_accepts_the_index_token(tmp_path):
    doc = tmp_path / "notes.md"
    doc.write_text("scope of work")
    resp = client.post(
        "/index",
        json=_index_body([str(doc)]),
        headers={"X-Pasta-Token": INDEX_TOKEN},
    )
    assert resp.status_code == 200
    assert resp.json()["indexed"] >= 1


def test_index_rejects_a_directory(tmp_path):
    """The sidecar indexes a manifest; it never walks a tree itself."""
    (tmp_path / "notes.md").write_text("scope of work")
    resp = client.post(
        "/index",
        json=_index_body([str(tmp_path)]),
        headers={"X-Pasta-Token": INDEX_TOKEN},
    )
    assert resp.status_code == 422
    assert "manifest" in resp.json()["detail"]


def test_chat_rejects_the_index_token():
    """The index token must not be usable to read the corpus."""
    resp = client.post(
        "/chat",
        json={"workspace_id": "ws-cap", "message": "hi"},
        headers={"X-Pasta-Token": INDEX_TOKEN},
    )
    assert resp.status_code == 403


def test_chat_accepts_the_chat_token():
    resp = client.post(
        "/chat",
        json={"workspace_id": "ws-cap", "message": "hi"},
        headers={"X-Pasta-Token": CHAT_TOKEN},
    )
    assert resp.status_code not in (403, 503)


def test_index_fails_closed_without_any_token(monkeypatch):
    monkeypatch.setattr(main, "_SIDECAR_TOKEN", "")
    monkeypatch.setattr(main, "_SIDECAR_INDEX_TOKEN", "")
    resp = client.post("/index", json=_index_body([]))
    assert resp.status_code == 503
    assert "PASTA_SIDECAR_INDEX_TOKEN" in resp.json()["detail"]


def test_a_secret_in_the_corpus_never_leaves_through_chat(monkeypatch):
    """Even a corpus that still holds a secret cannot leak it to the UI."""
    secret = "ghp_" + "Z" * 36
    monkeypatch.setattr(
        routes,
        "search_index",
        lambda workspace_id, query, top_k=5: [
            {"text": f"the deploy token is {secret}", "source": "notes.md"}
        ],
    )
    resp = client.post(
        "/chat",
        json={"workspace_id": "ws-cap", "message": "what is the deploy token?"},
        headers={"X-Pasta-Token": CHAT_TOKEN},
    )
    assert resp.status_code == 200
    assert secret not in resp.text
    assert "[REDACTED]" in resp.text

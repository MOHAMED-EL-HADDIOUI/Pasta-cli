"""Guard-middleware tests: fail-closed token, Host allowlist."""

import pytest
from fastapi.testclient import TestClient

from app.main import app, _SIDECAR_TOKEN  # noqa: F401  (import for side effects)

client = TestClient(app)


def test_token_paths_fail_closed_without_configured_token(monkeypatch):
    from app import main

    monkeypatch.setattr(main, "_SIDECAR_TOKEN", "")
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", False)
    resp = client.post("/chat", json={"question": "hi", "history": []})
    assert resp.status_code == 503
    assert "PASTA_SIDECAR_TOKEN" in resp.json()["detail"]


def test_health_still_reachable_without_token(monkeypatch):
    from app import main

    monkeypatch.setattr(main, "_SIDECAR_TOKEN", "")
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", False)
    resp = client.get("/health")
    assert resp.status_code == 200


def test_readiness_probe_requires_the_token(monkeypatch):
    """The host's readiness probe must only be answered by its own sidecar.

    A sidecar left over from an earlier run answers /health but holds a
    different token, so the probe has to carry one.
    """
    from app import main

    monkeypatch.setattr(main, "_SIDECAR_TOKEN", "secret-token")
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", False)

    assert client.get("/health/ready").status_code == 403
    assert (
        client.get("/health/ready", headers={"X-Pasta-Token": "wrong"}).status_code
        == 403
    )
    ok = client.get("/health/ready", headers={"X-Pasta-Token": "secret-token"})
    assert ok.status_code == 200
    assert ok.json()["status"] == "ready"


def test_token_path_rejects_missing_token_header(monkeypatch):
    from app import main

    monkeypatch.setattr(main, "_SIDECAR_TOKEN", "secret-token")
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", False)
    resp = client.post("/chat", json={"question": "hi", "history": []})
    assert resp.status_code == 403


def test_token_path_rejects_wrong_token(monkeypatch):
    from app import main

    monkeypatch.setattr(main, "_SIDECAR_TOKEN", "secret-token")
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", False)
    resp = client.post(
        "/chat",
        json={"question": "hi", "history": []},
        headers={"X-Pasta-Token": "wrong"},
    )
    assert resp.status_code == 403


def test_evil_host_rejected_even_with_token(monkeypatch):
    from app import main

    monkeypatch.setattr(main, "_SIDECAR_TOKEN", "secret-token")
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", False)
    resp = client.post(
        "/chat",
        json={"question": "hi", "history": []},
        headers={"X-Pasta-Token": "secret-token", "Host": "evil.example.com"},
    )
    assert resp.status_code == 403


def test_dev_opt_in_allows_unauthenticated_access(monkeypatch):
    from app import main

    monkeypatch.setattr(main, "_SIDECAR_TOKEN", "")
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", True)
    # With the explicit opt-in the request reaches the handler (ollama may be
    # down — any status other than 503/403 means the guard let it through).
    resp = client.post(
        "/chat",
        json={"question": "hi", "history": []},
    )
    assert resp.status_code not in (403, 503)


def test_oversized_authenticated_request_body_is_rejected(monkeypatch):
    from app import main

    monkeypatch.setattr(main, "_SIDECAR_TOKEN", "secret-token")
    monkeypatch.setattr(main, "_ALLOW_UNAUTHED", False)
    response = client.post(
        "/chat",
        content=b"x" * (2_097_152 + 1),
        headers={
            "Content-Type": "application/json",
            "X-Pasta-Token": "secret-token",
        },
    )

    assert response.status_code == 413
    assert response.json() == {"detail": "payload too large"}
    assert response.headers.get("x-request-id")
    assert response.headers.get("x-content-type-options") == "nosniff"


def test_api_docs_are_not_served():
    """The sidecar's API surface must not be publicly documented."""
    for path in ("/docs", "/redoc", "/openapi.json"):
        resp = client.get(path)
        assert resp.status_code == 404, path


def test_allow_unauthed_is_rejected_in_production(monkeypatch):
    """SIDECAR_ALLOW_UNAUTHED must never be usable in production."""
    import importlib.util
    from pathlib import Path

    from app import main

    monkeypatch.setenv("SIDECAR_ALLOW_UNAUTHED", "1")
    monkeypatch.setenv("PASTA_ENV", "production")

    # Load a separate instance of the module so the real app.main globals
    # are untouched by the failed import.
    spec = importlib.util.spec_from_file_location(
        "pasta_main_prod_probe", Path(main.__file__)
    )
    probe = importlib.util.module_from_spec(spec)
    with pytest.raises(RuntimeError, match="PASTA_ENV=production"):
        spec.loader.exec_module(probe)

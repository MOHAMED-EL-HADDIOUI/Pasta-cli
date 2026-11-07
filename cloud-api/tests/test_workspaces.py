"""Tests for workspace sync and management endpoints."""

from fastapi.testclient import TestClient

from app.main import app
from app.api.deps import get_db
from app.core.database import SessionLocal, engine, Base
from app.models.user import User, Plan, Workspace

def override_get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


def setup_function(function):
    """Clear tables before each test."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        db.query(Workspace).delete()
        db.query(User).delete()
        db.commit()
    finally:
        db.close()


def _get_auth_token(email: str = "freelancer@example.com", plan: Plan = Plan.free) -> str:
    # Register and optionally upgrade plan
    client.post("/api/v1/auth/register", json={"email": email, "password": "super-secret-pass"})
    if plan != Plan.free:
        db = SessionLocal()
        user = db.query(User).filter(User.email == email).first()
        user.plan = plan
        db.commit()
        db.close()

    resp = client.post("/api/v1/auth/login", json={"email": email, "password": "super-secret-pass"})
    return resp.json()["access_token"]


def test_list_workspaces_requires_auth():
    resp = client.get("/api/v1/workspaces")
    assert resp.status_code == 401


def test_create_and_list_workspace():
    token = _get_auth_token()
    headers = {"Authorization": f"Bearer {token}"}

    create_resp = client.post(
        "/api/v1/workspaces",
        json={"name": "Client Acme"},
        headers=headers,
    )
    assert create_resp.status_code == 201
    ws_data = create_resp.json()
    assert ws_data["name"] == "Client Acme"
    assert "local_path" not in ws_data
    db = SessionLocal()
    try:
        stored = db.query(Workspace).filter(Workspace.id == ws_data["id"]).one()
        assert stored.local_path is None
    finally:
        db.close()

    list_resp = client.get("/api/v1/workspaces", headers=headers)
    assert list_resp.status_code == 200
    workspaces = list_resp.json()
    assert len(workspaces) == 1
    assert workspaces[0]["id"] == ws_data["id"]
    assert "local_path" not in workspaces[0]


def test_sync_workspaces_free_tier():
    token = _get_auth_token()
    headers = {"Authorization": f"Bearer {token}"}

    sync_payload = {
        "workspaces": [
            {"id": "ws-1", "name": "Alpha"},
            {"id": "ws-2", "name": "Beta"},
        ]
    }
    resp = client.post("/api/v1/workspaces/sync", json=sync_payload, headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["synced"] == 2
    assert len(data["workspaces"]) == 2
    assert all("local_path" not in workspace for workspace in data["workspaces"])


def test_workspace_api_rejects_machine_local_paths():
    token = _get_auth_token()
    resp = client.post(
        "/api/v1/workspaces",
        json={"name": "Private Client", "local_path": "C:/Users/Consultant/Client"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 422


def test_sync_workspaces_free_tier_limit():
    token = _get_auth_token()
    headers = {"Authorization": f"Bearer {token}"}

    sync_payload = {
        "workspaces": [
            {"id": "ws-1", "name": "Alpha"},
            {"id": "ws-2", "name": "Beta"},
            {"id": "ws-3", "name": "Gamma"},
        ]
    }
    resp = client.post("/api/v1/workspaces/sync", json=sync_payload, headers=headers)
    assert resp.status_code == 403
    assert "Upgrade to Pro" in resp.json()["detail"]


def test_sync_workspaces_pro_tier_unlimited():
    token = _get_auth_token(email="pro@example.com", plan=Plan.pro)
    headers = {"Authorization": f"Bearer {token}"}

    sync_payload = {
        "workspaces": [
            {"id": f"ws-{i}", "name": f"Client {i}"} for i in range(5)
        ]
    }
    resp = client.post("/api/v1/workspaces/sync", json=sync_payload, headers=headers)
    assert resp.status_code == 200
    assert resp.json()["synced"] == 5


def test_delete_workspace():
    token = _get_auth_token()
    headers = {"Authorization": f"Bearer {token}"}

    create_resp = client.post("/api/v1/workspaces", json={"name": "To Delete"}, headers=headers)
    ws_id = create_resp.json()["id"]

    del_resp = client.delete(f"/api/v1/workspaces/{ws_id}", headers=headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["status"] == "deleted"

    list_resp = client.get("/api/v1/workspaces", headers=headers)
    assert len(list_resp.json()) == 0


def test_create_workspace_free_tier_limit():
    """Free users are capped at 2 persisted workspaces (DB count, not payload size)."""
    token = _get_auth_token()
    headers = {"Authorization": f"Bearer {token}"}

    for i in range(2):
        resp = client.post(
            "/api/v1/workspaces",
            json={"name": f"WS {i}"},
            headers=headers,
        )
        assert resp.status_code == 201, resp.text

    resp = client.post(
        "/api/v1/workspaces",
        json={"name": "WS 3"},
        headers=headers,
    )
    assert resp.status_code == 403
    assert "Upgrade to Pro" in resp.json()["detail"]


def test_sync_free_tier_limit_counts_persisted_rows():
    """Re-syncing existing workspaces must not count against the limit."""
    token = _get_auth_token()
    headers = {"Authorization": f"Bearer {token}"}

    first = {
        "workspaces": [
            {"id": "inc-1", "name": "Alpha"},
            {"id": "inc-2", "name": "Beta"},
        ]
    }
    resp = client.post("/api/v1/workspaces/sync", json=first, headers=headers)
    assert resp.status_code == 200

    # Updates to already-synced ids stay allowed.
    resp = client.post("/api/v1/workspaces/sync", json=first, headers=headers)
    assert resp.status_code == 200
    assert resp.json()["synced"] == 2

    # A single genuinely-new workspace would exceed 2 persisted rows.
    third = {"workspaces": [{"id": "inc-3", "name": "Gamma"}]}
    resp = client.post("/api/v1/workspaces/sync", json=third, headers=headers)
    assert resp.status_code == 403
    assert "Upgrade to Pro" in resp.json()["detail"]


def test_sync_workspaces_are_owner_scoped():
    """Two tenants may use the same workspace id without seeing each other's row."""
    owner_a = _get_auth_token(email="owner-a@example.com")
    resp = client.post(
        "/api/v1/workspaces/sync",
        json={"workspaces": [{"id": "shared-id", "name": "A"}]},
        headers={"Authorization": f"Bearer {owner_a}"},
    )
    assert resp.status_code == 200, resp.text

    owner_b = _get_auth_token(email="owner-b@example.com")
    resp = client.post(
        "/api/v1/workspaces/sync",
        json={"workspaces": [{"id": "shared-id", "name": "B"}]},
        headers={"Authorization": f"Bearer {owner_b}"},
    )
    # The id belongs to a different owner, so it is a brand-new row for B —
    # not an error, and not a disclosure that A already used that id.
    assert resp.status_code == 200, resp.text
    assert resp.json()["synced"] == 1

    # Each tenant only ever sees their own row, with their own data.
    a_list = client.get(
        "/api/v1/workspaces", headers={"Authorization": f"Bearer {owner_a}"}
    ).json()
    b_list = client.get(
        "/api/v1/workspaces", headers={"Authorization": f"Bearer {owner_b}"}
    ).json()
    assert len(a_list) == 1 and a_list[0]["name"] == "A"
    assert len(b_list) == 1 and b_list[0]["name"] == "B"


def test_workspace_id_must_match_the_schema_pattern():
    """Path-traversal-ish ids are rejected by validation, not by the DB."""
    token = _get_auth_token()
    headers = {"Authorization": f"Bearer {token}"}
    resp = client.post(
        "/api/v1/workspaces/sync",
        json={"workspaces": [{"id": "../../etc/passwd", "name": "Evil"}]},
        headers=headers,
    )
    assert resp.status_code == 422, resp.text

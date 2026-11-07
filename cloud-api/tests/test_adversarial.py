"""Adversarial suite for the cloud API.

Each test is written from the attacker's side: it steals a token, forges
one, points at another tenant's data, or tries to turn the service into
an open redirect. The assertions are about the outcome — what the
attacker ends up holding — not about the presence of a check.
"""

from datetime import datetime, timedelta, timezone

import jwt as pyjwt
from fastapi.testclient import TestClient

from app.api.deps import get_db
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.models.user import User, Workspace

PASSWORD = "correct-horse-battery-staple"


def override_get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


def setup_function(function):
    """Clear the tables before each test."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        db.query(Workspace).delete()
        db.query(User).delete()
        db.commit()
    finally:
        db.close()


def _register(email: str) -> None:
    resp = client.post(
        "/api/v1/auth/register", json={"email": email, "password": PASSWORD}
    )
    assert resp.status_code == 202, resp.text


def _token_for(email: str) -> str:
    _register(email)
    resp = client.post(
        "/api/v1/auth/login", json={"email": email, "password": PASSWORD}
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def _user_id(token: str) -> str:
    resp = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200, resp.text
    return resp.json()["id"]


# --- tenant isolation ------------------------------------------------------

def test_one_tenant_cannot_delete_another_tenants_workspace():
    victim = _token_for("victim@example.com")
    attacker = _token_for("attacker@example.com")

    created = client.post(
        "/api/v1/workspaces",
        json={"id": "shared", "name": "Victim client"},
        headers={"Authorization": f"Bearer {victim}"},
    )
    assert created.status_code == 201, created.text

    resp = client.delete(
        "/api/v1/workspaces/shared", headers={"Authorization": f"Bearer {attacker}"}
    )
    # 404, not 403: a 403 would confirm that the id exists.
    assert resp.status_code == 404
    assert "not found" in resp.json()["detail"]

    still = client.get(
        "/api/v1/workspaces", headers={"Authorization": f"Bearer {victim}"}
    )
    assert [w["name"] for w in still.json()] == ["Victim client"]


def test_a_sync_cannot_overwrite_another_tenants_workspace():
    victim = _token_for("victim2@example.com")
    attacker = _token_for("attacker2@example.com")

    client.post(
        "/api/v1/workspaces",
        json={"id": "shared", "name": "Victim client"},
        headers={"Authorization": f"Bearer {victim}"},
    )
    resp = client.post(
        "/api/v1/workspaces/sync",
        json={"workspaces": [{"id": "shared", "name": "Attacker client"}]},
        headers={"Authorization": f"Bearer {attacker}"},
    )
    assert resp.status_code == 200, resp.text

    victim_list = client.get(
        "/api/v1/workspaces", headers={"Authorization": f"Bearer {victim}"}
    ).json()
    attacker_list = client.get(
        "/api/v1/workspaces", headers={"Authorization": f"Bearer {attacker}"}
    ).json()
    assert [w["name"] for w in victim_list] == ["Victim client"]
    assert [w["name"] for w in attacker_list] == ["Attacker client"]


def test_a_tenant_only_ever_sees_their_own_rows():
    tokens = [_token_for(f"tenant-{i}@example.com") for i in range(3)]
    for i, token in enumerate(tokens):
        client.post(
            "/api/v1/workspaces",
            json={"id": f"ws-{i}", "name": f"Client {i}"},
            headers={"Authorization": f"Bearer {token}"},
        )
    for i, token in enumerate(tokens):
        listed = client.get(
            "/api/v1/workspaces", headers={"Authorization": f"Bearer {token}"}
        ).json()
        assert [w["name"] for w in listed] == [f"Client {i}"]


def test_another_tenants_workspace_id_cannot_be_detected():
    """Syncing an id another tenant owns must look like a brand-new one."""
    victim = _token_for("oracle-victim@example.com")
    attacker = _token_for("oracle-attacker@example.com")

    client.post(
        "/api/v1/workspaces",
        json={"id": "oracle-id", "name": "Victim client"},
        headers={"Authorization": f"Bearer {victim}"},
    )

    taken = client.post(
        "/api/v1/workspaces/sync",
        json={"workspaces": [{"id": "oracle-id", "name": "Attacker client"}]},
        headers={"Authorization": f"Bearer {attacker}"},
    )
    fresh = client.post(
        "/api/v1/workspaces/sync",
        json={"workspaces": [{"id": "brand-new-id", "name": "Attacker client"}]},
        headers={"Authorization": f"Bearer {attacker}"},
    )
    # Same status, same shape, same count: nothing reveals that the id
    # was already taken by somebody else.
    assert taken.status_code == fresh.status_code == 200
    assert taken.json()["synced"] == fresh.json()["synced"] == 1
    assert "Victim client" not in taken.text

    victim_rows = client.get(
        "/api/v1/workspaces", headers={"Authorization": f"Bearer {victim}"}
    ).json()
    assert [w["name"] for w in victim_rows] == ["Victim client"]


def test_a_client_cannot_choose_the_owner_of_a_workspace():
    """Mass assignment: owner_id comes from the token, not from the body."""
    token = _token_for("owner@example.com")
    resp = client.post(
        "/api/v1/workspaces",
        json={"id": "ws-owned", "name": "Mine", "owner_id": "someone-else"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 422, resp.text


# --- token forgery ---------------------------------------------------------

def _payload(**overrides) -> dict:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": "user-1",
        "tv": 0,
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "iat": now,
        "nbf": now,
        "exp": now + timedelta(minutes=60),
    }
    payload.update(overrides)
    return payload


def test_forged_tokens_are_refused():
    now = datetime.now(timezone.utc)
    forgeries = {
        "no algorithm": pyjwt.encode(_payload(), key="", algorithm="none"),
        "wrong algorithm": pyjwt.encode(
            _payload(), settings.jwt_secret, algorithm="HS512"
        ),
        "wrong secret": pyjwt.encode(_payload(), "attacker-secret", algorithm="HS256"),
        "wrong issuer": pyjwt.encode(
            _payload(iss="evil"), settings.jwt_secret, algorithm="HS256"
        ),
        "wrong audience": pyjwt.encode(
            _payload(aud="another-app"), settings.jwt_secret, algorithm="HS256"
        ),
        "expired": pyjwt.encode(
            _payload(exp=now - timedelta(minutes=1)),
            settings.jwt_secret,
            algorithm="HS256",
        ),
        "no token version": pyjwt.encode(
            {k: v for k, v in _payload().items() if k != "tv"},
            settings.jwt_secret,
            algorithm="HS256",
        ),
        "not a token": "not-a-jwt",
        "empty": "",
    }
    for description, token in forgeries.items():
        resp = client.get(
            "/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}
        )
        assert resp.status_code == 401, f"{description} was accepted"


def test_a_valid_claim_set_signed_with_the_wrong_key_is_refused():
    """Knowing the victim's id is not enough without the signing key."""
    victim = _token_for("claims@example.com")
    victim_id = _user_id(victim)

    forged = pyjwt.encode(
        _payload(sub=victim_id, tv=0), "attacker-secret", algorithm="HS256"
    )
    resp = client.get(
        "/api/v1/workspaces", headers={"Authorization": f"Bearer {forged}"}
    )
    assert resp.status_code == 401


def test_the_authorization_header_must_be_a_bearer_token():
    token = _token_for("header@example.com")
    for header in (
        "",
        "Basic YWRtaW46YWRtaW4=",
        "Bearer",
        f"bearer {token}",
        f"Token {token}",
        "Bearer ",
    ):
        headers = {"Authorization": header} if header else {}
        resp = client.get("/api/v1/auth/me", headers=headers)
        assert resp.status_code == 401, header


def test_a_revoked_token_cannot_reach_the_data():
    token = _token_for("revoked@example.com")
    assert client.get(
        "/api/v1/workspaces", headers={"Authorization": f"Bearer {token}"}
    ).status_code == 200

    resp = client.post(
        "/api/v1/auth/logout", headers={"Authorization": f"Bearer {token}"}
    )
    assert resp.status_code == 200, resp.text

    resp = client.get(
        "/api/v1/workspaces", headers={"Authorization": f"Bearer {token}"}
    )
    assert resp.status_code == 401


def test_a_deactivated_user_is_refused():
    token = _token_for("deactivated@example.com")
    user_id = _user_id(token)

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        user.is_active = False
        db.commit()
    finally:
        db.close()

    resp = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 401


# --- injection -------------------------------------------------------------

def test_an_injection_payload_cannot_reach_the_database():
    """A hostile id is rejected at validation, and the table survives."""
    token = _token_for("sqli@example.com")
    resp = client.post(
        "/api/v1/workspaces/sync",
        json={"workspaces": [{"id": "'; DROP TABLE workspaces; --", "name": "Evil"}]},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 422, resp.text

    ok = client.post(
        "/api/v1/workspaces",
        json={"name": "Still here"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert ok.status_code == 201, ok.text


def test_a_free_text_field_is_stored_as_data_not_as_sql():
    """A quote in a name must come back as the same string."""
    token = _token_for("quotes@example.com")
    payload = "Robert'); DROP TABLE users; --"
    resp = client.post(
        "/api/v1/workspaces",
        json={"name": payload},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 201, resp.text
    listed = client.get(
        "/api/v1/workspaces", headers={"Authorization": f"Bearer {token}"}
    ).json()
    assert [w["name"] for w in listed] == [payload]
    # The users table is still there.
    assert client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}
    ).status_code == 200


def test_an_oversized_sync_is_refused_without_echoing_the_payload():
    """5,000 items is 413, not a 500 and not a 148 KB error body."""
    token = _token_for("oversized@example.com")
    payload = {"workspaces": [{"id": f"w{i}", "name": f"W{i}"} for i in range(5000)]}
    resp = client.post(
        "/api/v1/workspaces/sync",
        json=payload,
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 413
    # The rejected payload is not sent back to the caller.
    assert len(resp.text) < 500
    assert "w4999" not in resp.text


def test_a_workspace_id_at_the_column_limit_is_accepted():
    """The id length is enforced by validation, never by the database.

    The column is varchar(36) and the schema says 36, so the longest id
    the API accepts is exactly the one the database can store.
    """
    token = _token_for("lengths@example.com")
    longest = "a" * 36
    resp = client.post(
        "/api/v1/workspaces",
        json={"id": longest, "name": "Longest id"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 201, resp.text
    assert resp.json()["id"] == longest

    # One character more is a validation error, not a database error.
    resp = client.post(
        "/api/v1/workspaces",
        json={"id": "a" * 37, "name": "Too long"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 422
    assert "a" * 37 not in resp.text


# --- plan limits -----------------------------------------------------------

def test_the_free_tier_limit_cannot_be_dodged():
    """The limit counts rows in the database, not items in the payload."""
    token = _token_for("free@example.com")
    owner = _user_id(token)

    resp = client.post(
        "/api/v1/workspaces/sync",
        json={"workspaces": [{"id": f"w{i}", "name": f"W{i}"} for i in range(10)]},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 403

    db = SessionLocal()
    try:
        assert db.query(Workspace).filter(Workspace.owner_id == owner).count() == 0
    finally:
        db.close()

    # Splitting the payload across requests does not help either.
    for i in range(2):
        resp = client.post(
            "/api/v1/workspaces/sync",
            json={"workspaces": [{"id": f"s{i}", "name": f"S{i}"}]},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 200, resp.text
    resp = client.post(
        "/api/v1/workspaces/sync",
        json={"workspaces": [{"id": "s2", "name": "S2"}]},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 403


# --- disclosure ------------------------------------------------------------

def test_registration_cannot_be_used_to_enumerate_accounts():
    first = client.post(
        "/api/v1/auth/register",
        json={"email": "known@example.com", "password": PASSWORD},
    )
    again = client.post(
        "/api/v1/auth/register",
        json={"email": "known@example.com", "password": PASSWORD},
    )
    other = client.post(
        "/api/v1/auth/register",
        json={"email": "unknown@example.com", "password": PASSWORD},
    )
    assert first.status_code == again.status_code == other.status_code == 202
    # Byte-identical: a caller cannot tell a new address from a known one.
    assert first.content == again.content == other.content


def test_no_response_leaks_the_password_hash_or_the_jwt_secret():
    token = _token_for("leaky@example.com")
    client.post(
        "/api/v1/workspaces",
        json={"name": "Client"},
        headers={"Authorization": f"Bearer {token}"},
    )
    for path in (
        "/api/v1/auth/me",
        "/api/v1/workspaces",
        "/api/v1/subscriptions/plans",
    ):
        resp = client.get(path, headers={"Authorization": f"Bearer {token}"})
        assert resp.status_code == 200, path
        assert settings.jwt_secret not in resp.text
        assert "$2b$" not in resp.text
        assert PASSWORD not in resp.text


# --- redirects and webhooks ------------------------------------------------

def test_checkout_refuses_an_untrusted_redirect():
    """The checkout endpoint must not become an open redirect."""
    token = _token_for("checkout@example.com")
    for url in (
        "https://evil.example.com/steal",
        "https://pasta.app.evil.com/",
        "https://user:pass@pasta.app/",
        "https://evil.example.com@pasta.app/",
        "/relative/path",
        "javascript:alert(1)",
        "ftp://pasta.app/",
    ):
        resp = client.post(
            "/api/v1/subscriptions/checkout",
            json={"plan": "pro", "success_url": url, "cancel_url": url},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 422, url
        assert url not in resp.text


def test_an_unsigned_webhook_cannot_upgrade_a_plan():
    """A forged Stripe event must not grant a paid tier."""
    token = _token_for("webhook@example.com")
    resp = client.post(
        "/api/v1/subscriptions/webhook",
        json={
            "type": "checkout.session.completed",
            "data": {"object": {"client_reference_id": _user_id(token)}},
        },
    )
    assert resp.status_code in (400, 501), resp.status_code
    me = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}
    ).json()
    assert me["plan"] == "free"

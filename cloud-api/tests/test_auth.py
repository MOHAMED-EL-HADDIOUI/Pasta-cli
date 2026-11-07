"""Tests for auth endpoints using an in-memory SQLite database."""

from fastapi.testclient import TestClient

from app.main import app
from app.api.deps import get_db
from app.core.database import SessionLocal, engine, Base
from app.models.auth_rate_limit import AuthRateLimitEvent
from app.models.user import User, Plan


def override_get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


def setup_function(function):
    """Clear users before each test."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        db.query(User).delete()
        db.commit()
    finally:
        db.close()


def test_register_creates_user_and_license_key():
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "alice@example.com", "password": "secret-123456"},
    )
    # The register response is deliberately uninformative — it never
    # discloses the account's details or a token.
    assert resp.status_code == 202, resp.text
    assert resp.json() == {"status": "accepted"}

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "alice@example.com", "password": "secret-123456"},
    )
    assert login.status_code == 200, login.text
    me = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {login.json()['access_token']}"},
    )
    assert me.status_code == 200
    data = me.json()
    assert data["email"] == "alice@example.com"
    assert data["plan"] == "free"
    assert data["license_key"] is not None
    assert len(data["license_key"]) == 32


def test_register_does_not_reveal_existing_accounts():
    first = client.post(
        "/api/v1/auth/register",
        json={"email": "bob@example.com", "password": "secret-123456"},
    )
    second = client.post(
        "/api/v1/auth/register",
        json={"email": "bob@example.com", "password": "secret-123456"},
    )
    assert first.status_code == second.status_code == 202
    # Byte-identical responses: the endpoint cannot be used to enumerate
    # which addresses are registered.
    assert first.json() == second.json()
    assert first.content == second.content

    # The original account is untouched by the duplicate attempt.
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "bob@example.com", "password": "secret-123456"},
    )
    assert login.status_code == 200, login.text

    db = SessionLocal()
    try:
        assert db.query(User).filter(User.email == "bob@example.com").count() == 1
    finally:
        db.close()


def test_login_returns_token():
    client.post(
        "/api/v1/auth/register",
        json={"email": "carol@example.com", "password": "secret-123456"},
    )
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "carol@example.com", "password": "secret-123456"},
    )
    assert resp.status_code == 200
    assert "access_token" in resp.json()


def test_login_wrong_password_rejected():
    client.post(
        "/api/v1/auth/register",
        json={"email": "dan@example.com", "password": "secret-123456"},
    )
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "dan@example.com", "password": "wrong"},
    )
    assert resp.status_code == 401


def test_me_requires_auth():
    resp = client.get("/api/v1/auth/me")
    assert resp.status_code == 401


def test_me_returns_current_user():
    client.post(
        "/api/v1/auth/register",
        json={"email": "erin@example.com", "password": "secret-123456"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "erin@example.com", "password": "secret-123456"},
    )
    token = login.json()["access_token"]
    resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["email"] == "erin@example.com"


def test_register_rejects_short_password():
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "short@example.com", "password": "short123"},
    )
    assert resp.status_code == 422


def test_failed_logins_are_rate_limited():
    """Only FAILED logins consume the brute-force budget."""
    # The first four failures are answered normally; the fifth trips the lock.
    for _ in range(4):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "nobody@example.com", "password": "wrong-password"},
        )
        assert resp.status_code == 401, resp.text
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "wrong-password"},
    )
    assert resp.status_code == 429
    assert "too many attempts" in resp.json()["detail"]

    # Locked out: even a correct password is refused.
    client.post(
        "/api/v1/auth/register",
        json={"email": "nobody@example.com", "password": "secret-123456"},
    )
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "secret-123456"},
    )
    assert resp.status_code == 429


def test_successful_logins_are_not_rate_limited():
    """A legitimate user logging in repeatedly must never be locked out."""
    client.post(
        "/api/v1/auth/register",
        json={"email": "repeat@example.com", "password": "secret-123456"},
    )
    for _ in range(12):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "repeat@example.com", "password": "secret-123456"},
        )
        assert resp.status_code == 200, resp.text


def test_successful_login_clears_previous_failures():
    client.post(
        "/api/v1/auth/register",
        json={"email": "flaky@example.com", "password": "secret-123456"},
    )
    for _ in range(3):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "flaky@example.com", "password": "wrong-password"},
        )
        assert resp.status_code == 401, resp.text
    ok = client.post(
        "/api/v1/auth/login",
        json={"email": "flaky@example.com", "password": "secret-123456"},
    )
    assert ok.status_code == 200
    # The three earlier failures must no longer count towards the limit.
    for _ in range(4):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "flaky@example.com", "password": "wrong-password"},
        )
        assert resp.status_code == 401, resp.text


def test_auth_failures_are_shared_through_the_database():
    """Rate-limit state is visible from a separate database session."""
    from app.core.database import SessionLocal

    for _ in range(4):
        response = client.post(
            "/api/v1/auth/login",
            json={"email": "shared@example.com", "password": "wrong-password"},
        )
        assert response.status_code == 401

    observer = SessionLocal()
    try:
        host_failures = observer.query(AuthRateLimitEvent).filter_by(
            scope="host_failure"
        ).count()
        account_failures = observer.query(AuthRateLimitEvent).filter_by(
            scope="account_failure"
        ).count()
        assert host_failures == 4
        assert account_failures == 4
    finally:
        observer.close()

    response = client.post(
        "/api/v1/auth/login",
        json={"email": "shared@example.com", "password": "wrong-password"},
    )
    assert response.status_code == 429


def test_registration_budget_is_capped():
    """One host cannot create an unbounded number of accounts."""
    for i in range(10):
        resp = client.post(
            "/api/v1/auth/register",
            json={"email": f"bulk-{i}@example.com", "password": "secret-123456"},
        )
        assert resp.status_code == 202, resp.text
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "bulk-10@example.com", "password": "secret-123456"},
    )
    assert resp.status_code == 429
    assert "too many registrations" in resp.json()["detail"]


def _register_and_login(email: str) -> str:
    client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "secret-123456"},
    )
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "secret-123456"},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def test_access_token_carries_token_version():
    from datetime import datetime, timedelta, timezone

    import jwt as pyjwt

    from app.core.config import settings
    from app.core.security import create_access_token

    token = create_access_token("user-1", token_version=3)
    payload = pyjwt.decode(
        token,
        settings.jwt_secret,
        algorithms=[settings.jwt_algorithm],
        audience=settings.jwt_audience,
        issuer=settings.jwt_issuer,
    )
    assert payload["tv"] == 3
    # Default TTL is the short-lived setting, not 7 days.
    remaining = payload["exp"] - datetime.now(timezone.utc).timestamp()
    assert remaining <= timedelta(minutes=settings.access_token_ttl_minutes).total_seconds() + 5


def test_expired_token_rejected():
    from app.core.security import create_access_token

    token = create_access_token("user-x", expires_minutes=-1)
    resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 401


def test_token_without_version_claim_rejected():
    # Simulate a legacy token minted before token_version existed.
    from datetime import datetime, timedelta, timezone

    import jwt as pyjwt

    from app.core.config import settings

    now = datetime.now(timezone.utc)
    legacy = pyjwt.encode(
        {"sub": "user-y", "iat": now, "exp": now + timedelta(hours=1)},
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {legacy}"},
    )
    assert resp.status_code == 401


def test_logout_revokes_outstanding_token():
    from app.core.database import SessionLocal
    from app.models.user import User

    token = _register_and_login("frank@example.com")
    # Token works before logout.
    resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200

    resp = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200

    # Same token is dead after the version bump.
    resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 401

    # A fresh login mints a token bound to the new version.
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "frank@example.com", "password": "secret-123456"},
    )
    assert login.status_code == 200
    fresh = login.json()["access_token"]
    resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {fresh}"},
    )
    assert resp.status_code == 200

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == "frank@example.com").first()
        assert user.token_version == 1
    finally:
        db.close()


# --- account-scoped budget -------------------------------------------------
#
# The per-host budget above only stops one source. These tests cover the
# account budget, which caps the guess rate for one account no matter how
# many addresses the guesses arrive from.

def _rotating_host(monkeypatch, prefix: str):
    """Make every request look like it came from a different address."""
    from app.api import auth

    hosts = iter(f"{prefix}-host-{i}" for i in range(100))

    monkeypatch.setattr(auth, "_client_host", lambda request: next(hosts, f"{prefix}-host-x"))
    return hosts


def test_account_budget_throttles_guesses_from_many_hosts(monkeypatch):
    """Five failures spread over five hosts still spend the account budget."""
    client.post(
        "/api/v1/auth/register",
        json={"email": "victim@example.com", "password": "secret-123456"},
    )
    _rotating_host(monkeypatch, "10.0")

    # Each attempt comes from a fresh address, so the per-host budget
    # never trips and every one of these is answered with 401.
    for _ in range(5):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "victim@example.com", "password": "wrong-password"},
        )
        assert resp.status_code == 401, resp.text

    # The sixth attempt is refused — even though it comes from yet another
    # address, and even though the password is correct.
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "victim@example.com", "password": "secret-123456"},
    )
    assert resp.status_code == 429
    assert "too many attempts" in resp.json()["detail"]


def test_a_throttled_account_does_not_block_other_accounts(monkeypatch):
    """The budget belongs to the account, not to the service."""
    client.post(
        "/api/v1/auth/register",
        json={"email": "throttled@example.com", "password": "secret-123456"},
    )
    client.post(
        "/api/v1/auth/register",
        json={"email": "bystander@example.com", "password": "secret-123456"},
    )
    _rotating_host(monkeypatch, "10.1")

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

    # A different account still logs in normally.
    ok = client.post(
        "/api/v1/auth/login",
        json={"email": "bystander@example.com", "password": "secret-123456"},
    )
    assert ok.status_code == 200, ok.text


def test_a_successful_login_clears_the_account_budget(monkeypatch):
    """One good login resets the account's failure count."""
    client.post(
        "/api/v1/auth/register",
        json={"email": "reset@example.com", "password": "secret-123456"},
    )
    _rotating_host(monkeypatch, "10.2")

    for _ in range(4):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "reset@example.com", "password": "wrong-password"},
        )
        assert resp.status_code == 401, resp.text

    ok = client.post(
        "/api/v1/auth/login",
        json={"email": "reset@example.com", "password": "secret-123456"},
    )
    assert ok.status_code == 200, ok.text

    # The budget was reset, so four more failures are still plain 401s.
    for _ in range(4):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "reset@example.com", "password": "wrong-password"},
        )
        assert resp.status_code == 401, resp.text


def test_the_account_budget_ignores_address_casing(monkeypatch):
    """Casing must not buy a second budget for the same account."""
    client.post(
        "/api/v1/auth/register",
        json={"email": "casing@example.com", "password": "secret-123456"},
    )
    _rotating_host(monkeypatch, "10.3")

    spellings = [
        "casing@example.com",
        "Casing@Example.com",
        "CASING@EXAMPLE.COM",
        "casing@EXAMPLE.com",
        "Casing@example.COM",
    ]
    for spelling in spellings:
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": spelling, "password": "wrong-password"},
        )
        assert resp.status_code == 401, resp.text

    # All five spellings spent the same budget, so the next attempt is
    # refused even though it is spelled differently and the password is right.
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "CASING@example.com", "password": "secret-123456"},
    )
    assert resp.status_code == 429


def test_the_account_budget_expires(monkeypatch):
    """The account budget is a rate, not a lockout: it ages out."""
    from datetime import datetime, timedelta, timezone

    from app.api import auth

    client.post(
        "/api/v1/auth/register",
        json={"email": "expiring@example.com", "password": "secret-123456"},
    )
    _rotating_host(monkeypatch, "10.4")

    for _ in range(5):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "expiring@example.com", "password": "wrong-password"},
        )
        assert resp.status_code == 401, resp.text

    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "expiring@example.com", "password": "secret-123456"},
    )
    assert resp.status_code == 429

    # Age the persisted account failures out of the window.
    old_time = datetime.now(timezone.utc) - timedelta(
        seconds=auth._AUTH_ACCOUNT_WINDOW_SECONDS + 1
    )
    db = SessionLocal()
    try:
        db.query(AuthRateLimitEvent).filter_by(scope="account_failure").update(
            {AuthRateLimitEvent.created_at: old_time}
        )
        db.commit()
    finally:
        db.close()

    ok = client.post(
        "/api/v1/auth/login",
        json={"email": "expiring@example.com", "password": "secret-123456"},
    )
    assert ok.status_code == 200, ok.text


def test_mfa_enrollment_challenge_and_replay_protection():
    import time

    from app.core.mfa import _totp

    client.post(
        "/api/v1/auth/register",
        json={"email": "mfa@example.com", "password": "secret-123456"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "mfa@example.com", "password": "secret-123456"},
    )
    access = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {access}"}

    enrollment = client.post("/api/v1/auth/mfa/enroll", headers=headers)
    assert enrollment.status_code == 200, enrollment.text
    secret = enrollment.json()["secret"]
    code = _totp(secret, int(time.time() // 30))
    enabled = client.post("/api/v1/auth/mfa/enable", headers=headers, json={"code": code})
    assert enabled.status_code == 200, enabled.text
    recovery_codes = enabled.json()["recovery_codes"]
    assert len(recovery_codes) == 10
    revoked = client.get("/api/v1/auth/me", headers=headers)
    assert revoked.status_code == 401

    # A password alone returns a restricted challenge, never an API token.
    challenge = client.post(
        "/api/v1/auth/login",
        json={"email": "mfa@example.com", "password": "secret-123456"},
    )
    assert challenge.status_code == 200
    assert challenge.json()["mfa_required"] is True
    assert "access_token" not in challenge.json()
    challenge_token = challenge.json()["challenge_token"]
    denied = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {challenge_token}"}
    )
    assert denied.status_code == 401

    code = _totp(secret, int(time.time() // 30) + 1)
    verified = client.post(
        "/api/v1/auth/mfa/verify",
        json={"challenge_token": challenge_token, "code": code},
    )
    assert verified.status_code == 200, verified.text
    token = verified.json()["access_token"]
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200

    replay = client.post(
        "/api/v1/auth/mfa/verify",
        json={"challenge_token": challenge_token, "code": code},
    )
    assert replay.status_code == 401

    # A recovery code works once, then is rejected.
    second_challenge = client.post(
        "/api/v1/auth/login",
        json={"email": "mfa@example.com", "password": "secret-123456"},
    ).json()["challenge_token"]
    recovery = recovery_codes[0]
    ok = client.post(
        "/api/v1/auth/mfa/verify",
        json={"challenge_token": second_challenge, "code": recovery},
    )
    assert ok.status_code == 200
    third_challenge = client.post(
        "/api/v1/auth/login",
        json={"email": "mfa@example.com", "password": "secret-123456"},
    ).json()["challenge_token"]
    reused = client.post(
        "/api/v1/auth/mfa/verify",
        json={"challenge_token": third_challenge, "code": recovery},
    )
    assert reused.status_code == 401


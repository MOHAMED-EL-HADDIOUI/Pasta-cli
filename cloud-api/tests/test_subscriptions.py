"""Tests for subscription endpoints."""

from fastapi.testclient import TestClient

from app.main import app
from app.api.deps import get_db
from app.core.database import SessionLocal, engine, Base
from app.models.user import User


def override_get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


def setup_function(function):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        db.query(User).delete()
        db.commit()
    finally:
        db.close()


def test_plans_returns_free_and_pro():
    resp = client.get("/api/v1/subscriptions/plans")
    assert resp.status_code == 200
    plans = resp.json()
    ids = [p["id"] for p in plans]
    assert "free" in ids
    assert "pro" in ids
    pro = next(p for p in plans if p["id"] == "pro")
    assert pro["price_monthly"] == 15
    assert "sync" in pro["features"]
    # cloud_models was never implemented; it must not be advertised.
    assert "cloud_models" not in pro["features"]


def test_checkout_requires_auth():
    resp = client.post(
        "/api/v1/subscriptions/checkout",
        json={"plan": "pro", "success_url": "http://localhost/success", "cancel_url": "http://localhost/cancel"},
    )
    assert resp.status_code == 401


def test_checkout_stripe_not_configured():
    # Register and login to get a token.
    client.post(
        "/api/v1/auth/register",
        json={"email": "frank@example.com", "password": "secret-123456"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "frank@example.com", "password": "secret-123456"},
    )
    token = login.json()["access_token"]
    resp = client.post(
        "/api/v1/subscriptions/checkout",
        json={"plan": "pro", "success_url": "http://localhost/success", "cancel_url": "http://localhost/cancel"},
        headers={"Authorization": f"Bearer {token}"},
    )
    # Stripe keys are not configured in tests, so checkout returns 501.
    assert resp.status_code == 501


def test_checkout_rejects_unsafe_redirect_urls():
    client.post(
        "/api/v1/auth/register",
        json={"email": "guard@example.com", "password": "secret-123456"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "guard@example.com", "password": "secret-123456"},
    )
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    bad_urls = [
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "/relative/path",
    ]
    for bad in bad_urls:
        resp = client.post(
            "/api/v1/subscriptions/checkout",
            json={"plan": "pro", "success_url": bad, "cancel_url": "http://localhost/cancel"},
            headers=headers,
        )
        assert resp.status_code == 422, (bad, resp.status_code, resp.text)


def test_webhook_duplicate_event_is_idempotent(monkeypatch):
    """A redelivered (or replayed) signed event must not re-run business logic."""
    from app.core.config import settings
    from app.models.user import Plan

    monkeypatch.setattr(settings, "stripe_webhook_secret", "whsec_test_real_secret")

    fake_event = {
        "id": "evt_duplicate_1",
        "type": "customer.subscription.deleted",
        "data": {"object": {"id": "sub_does_not_exist"}},
    }

    import stripe

    monkeypatch.setattr(
        stripe.Webhook, "construct_event", staticmethod(lambda *a, **k: fake_event)
    )

    db = SessionLocal()
    try:
        # Create a user whose subscription would be downgraded by the event.
        from app.core.security import hash_password

        user = User(
            id="wh-user-1",
            email="wh@example.com",
            password_hash=hash_password("secret-123456"),
            license_key="k" * 32,
            plan=Plan.pro,
            stripe_subscription_id="sub_does_not_exist",
        )
        db.add(user)
        db.commit()
    finally:
        db.close()

    resp1 = client.post(
        "/api/v1/subscriptions/webhook",
        content=b"{}",
        headers={"Stripe-Signature": "t=1,v1=fake"},
    )
    assert resp1.status_code == 200, resp1.text
    assert resp1.json() == {"status": "success"}

    resp2 = client.post(
        "/api/v1/subscriptions/webhook",
        content=b"{}",
        headers={"Stripe-Signature": "t=1,v1=fake"},
    )
    assert resp2.status_code == 200
    assert resp2.json() == {"status": "duplicate"}

    db = SessionLocal()
    try:
        u = db.query(User).filter(User.id == "wh-user-1").first()
        # Downgraded exactly once by the first delivery; replay did not re-fire.
        assert u.plan == Plan.free
        from app.models.user import StripeEvent

        assert db.query(StripeEvent).filter(StripeEvent.id == "evt_duplicate_1").count() == 1
    finally:
        db.close()


def test_payment_failure_and_recovery_update_entitlements(monkeypatch):
    from app.core.config import settings
    from app.core.security import hash_password
    from app.models.user import Plan, StripeEvent

    monkeypatch.setattr(settings, "stripe_webhook_secret", "whsec_test_real_secret")
    fake_event = {
        "id": "evt_payment_failed",
        "type": "invoice.payment_failed",
        "data": {"object": {"subscription": "sub_entitlement"}},
    }

    import stripe

    monkeypatch.setattr(
        stripe.Webhook, "construct_event", staticmethod(lambda *a, **k: fake_event)
    )
    db = SessionLocal()
    try:
        db.add(
            User(
                id="billing-user",
                email="billing@example.com",
                password_hash=hash_password("secret-123456"),
                license_key="b" * 32,
                plan=Plan.pro,
                stripe_subscription_id="sub_entitlement",
            )
        )
        db.commit()
    finally:
        db.close()

    failed = client.post(
        "/api/v1/subscriptions/webhook",
        content=b"{}",
        headers={"Stripe-Signature": "t=1,v1=fake"},
    )
    assert failed.status_code == 200
    db = SessionLocal()
    try:
        assert db.query(User).filter(User.id == "billing-user").one().plan == Plan.free
    finally:
        db.close()

    fake_event.update(
        {
            "id": "evt_payment_recovered",
            "type": "invoice.paid",
        }
    )
    recovered = client.post(
        "/api/v1/subscriptions/webhook",
        content=b"{}",
        headers={"Stripe-Signature": "t=1,v1=fake"},
    )
    assert recovered.status_code == 200
    db = SessionLocal()
    try:
        assert db.query(User).filter(User.id == "billing-user").one().plan == Plan.pro
        assert db.query(StripeEvent).filter(StripeEvent.id == "evt_payment_recovered").count() == 1
    finally:
        db.close()

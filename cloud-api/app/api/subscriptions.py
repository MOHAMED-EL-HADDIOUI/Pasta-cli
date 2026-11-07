"""Subscription routes: plans, Stripe checkout, webhook."""

from urllib.parse import urlparse

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.core.config import settings
from app.models.user import Plan, StripeEvent, User
from app.schemas.subscription import CheckoutSession, PlanOut

router = APIRouter(prefix="/subscriptions", tags=["subscriptions"])


_ALLOWED_REDIRECT_HOSTS = {
    host.strip().lower()
    for host in settings.allowed_redirect_hosts.split(",")
    if host.strip()
}


def _require_safe_redirect_url(url: str, field: str) -> str:
    """Allow only absolute http(s) redirects to a known Pasta host.

    Without the host allowlist, success_url/cancel_url would let any
    caller turn the checkout endpoint into an open redirect.
    """
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(
            status_code=422,
            detail=f"{field} must be an absolute http(s) URL",
        )
    if parsed.username or parsed.password:
        raise HTTPException(
            status_code=422,
            detail=f"{field} must not embed credentials",
        )
    host = (parsed.hostname or "").lower()
    if settings.pasta_env == "production" and parsed.scheme != "https":
        raise HTTPException(status_code=422, detail=f"{field} must use HTTPS in production")
    if settings.pasta_env == "production" and host in {"localhost", "127.0.0.1", "::1"}:
        raise HTTPException(status_code=422, detail=f"{field} host is not allowed")
    if host not in _ALLOWED_REDIRECT_HOSTS:
        raise HTTPException(
            status_code=422,
            detail=f"{field} host is not allowed",
        )
    return url


@router.get("/plans", response_model=list[PlanOut])
def plans():
    return [
        PlanOut(
            id="free",
            name="Free",
            price_monthly=0,
            features=["local_only"],
        ),
        PlanOut(
            id="pro",
            name="Pro",
            price_monthly=15,
            features=["sync"],
        ),
    ]


@router.post("/checkout")
def checkout(payload: CheckoutSession, current_user: User = Depends(get_current_user)):
    if payload.plan not in ("free", "pro"):
        raise HTTPException(status_code=422, detail="unknown plan")
    success_url = _require_safe_redirect_url(payload.success_url, "success_url")
    cancel_url = _require_safe_redirect_url(payload.cancel_url, "cancel_url")
    if not settings.stripe_secret_key or settings.stripe_secret_key.startswith("sk_test_placeholder") or "placeholder" in settings.stripe_secret_key:
        raise HTTPException(status_code=501, detail="Stripe not configured")
    try:
        import stripe

        stripe.api_key = settings.stripe_secret_key
        session = stripe.checkout.Session.create(
            payment_method_types=["card"],
            line_items=[{
                "price_data": {
                    "currency": "usd",
                    "product_data": {
                        "name": f"Pasta {payload.plan.title()} Plan",
                    },
                    "unit_amount": 1500 if payload.plan == "pro" else 0,
                    "recurring": {"interval": "month"},
                },
                "quantity": 1,
            }],
            mode="subscription",
            customer_email=current_user.email,
            success_url=success_url,
            cancel_url=cancel_url,
            client_reference_id=current_user.id,
        )
        return {"session_id": session.id, "checkout_url": session.url}
    except HTTPException:
        raise
    except Exception:
        # Never leak provider internals to the client.
        raise HTTPException(status_code=500, detail="checkout failed, please retry")


@router.post("/webhook")
async def stripe_webhook(
    request: Request,
    stripe_signature: str | None = Header(None),
    db: Session = Depends(get_db),
):
    if not settings.stripe_webhook_secret or settings.stripe_webhook_secret.startswith("whsec_placeholder") or "placeholder" in settings.stripe_webhook_secret:
        raise HTTPException(status_code=501, detail="Stripe webhook not configured")
    try:
        import stripe

        payload = await request.body()
        event = stripe.Webhook.construct_event(
            payload, stripe_signature, settings.stripe_webhook_secret
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid webhook signature") from exc

    # Process the entitlement change and event id in one transaction. A
    # retry must be able to apply an event if the first delivery failed.
    event_id: str | None = event.get("id")
    if event_id and db.query(StripeEvent).filter(StripeEvent.id == event_id).first():
        return {"status": "duplicate"}

    event_type = event.get("type")
    event_obj = event.get("data", {}).get("object", {})
    user: User | None = None

    if event_type in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
        user_id = event_obj.get("client_reference_id")
        if user_id:
            user = db.query(User).filter(User.id == user_id).first()
        if user:
            user.plan = Plan.pro
            user.stripe_customer_id = event_obj.get("customer")
            user.stripe_subscription_id = event_obj.get("subscription")
    elif event_type in (
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
        "customer.subscription.paused",
        "customer.subscription.resumed",
    ):
        subscription_id = event_obj.get("id")
        if subscription_id:
            user = db.query(User).filter(User.stripe_subscription_id == subscription_id).first()
        if user:
            status_value = event_obj.get("status")
            user.plan = Plan.pro if status_value in ("active", "trialing") else Plan.free
    elif event_type in ("invoice.payment_failed", "invoice.paid"):
        subscription_id = event_obj.get("subscription")
        if subscription_id:
            user = db.query(User).filter(User.stripe_subscription_id == subscription_id).first()
        if user:
            user.plan = Plan.pro if event_type == "invoice.paid" else Plan.free

    if event_id:
        db.add(StripeEvent(id=event_id))
    try:
        db.commit()
    except Exception:
        # Concurrent duplicate deliveries may race on the event primary key.
        db.rollback()
        if event_id and db.query(StripeEvent).filter(StripeEvent.id == event_id).first():
            return {"status": "duplicate"}
        raise

    return {"status": "success"}

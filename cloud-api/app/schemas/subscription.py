"""Subscription schemas."""

from pydantic import BaseModel


class PlanOut(BaseModel):
    id: str
    name: str
    price_monthly: int
    features: list[str]


class CheckoutSession(BaseModel):
    plan: str
    success_url: str
    cancel_url: str

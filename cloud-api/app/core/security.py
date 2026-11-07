"""Password hashing and JWT utilities."""

import base64
import hashlib
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt

from app.core.config import settings

# bcrypt hashes at most 72 bytes of input and silently ignores the rest.
# Pre-hashing the password to a fixed-length SHA-256 digest means every
# byte of the password contributes and two distinct passwords can never
# collide through truncation.
def _prepare(password: str) -> bytes:
    return base64.b64encode(hashlib.sha256(password.encode("utf-8")).digest())


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_prepare(password), bcrypt.gensalt(rounds=12)).decode("ascii")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(_prepare(plain), hashed.encode("ascii"))
    except (ValueError, TypeError):
        return False


def create_access_token(
    subject: str,
    token_version: int = 0,
    expires_minutes: int | None = None,
    token_type: str = "access",
) -> str:
    if expires_minutes is None:
        expires_minutes = settings.access_token_ttl_minutes
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": subject,
        "tv": token_version,
        "typ": token_type,
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "iat": now,
        "nbf": now,
        "exp": now + timedelta(minutes=expires_minutes),
    }
    return jwt.encode(
        payload,
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        headers={"kid": settings.jwt_kid},
    )


def create_mfa_challenge_token(subject: str, token_version: int) -> str:
    """Issue a short-lived token that cannot authenticate API requests."""
    return create_access_token(
        subject,
        token_version=token_version,
        expires_minutes=5,
        token_type="mfa_challenge",
    )

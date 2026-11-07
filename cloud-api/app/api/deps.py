"""FastAPI dependencies: DB session, current user."""

from typing import Annotated

from fastapi import Depends, Header, HTTPException
import jwt
from sqlalchemy.orm import Session

from app.core.audit import log_audit
from app.core.config import settings
from app.core.database import get_db  # noqa: F401  (re-exported for routes/tests)
from app.models.user import User


def _reject(reason: str, user_id: str | None = None) -> HTTPException:
    """Record why a token was refused, and refuse it."""
    log_audit("auth.token", decision="rejected", reason=reason, user_id=user_id)
    return HTTPException(status_code=401, detail="invalid token")


def get_current_user(authorization: str | None = Header(None), db: Session = Depends(get_db)) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        log_audit("auth.token", decision="rejected", reason="missing_authorization")
        raise HTTPException(status_code=401, detail="missing or invalid authorization header")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
        )
        user_id: str | None = payload.get("sub")
        if not user_id:
            raise _reject("no_subject")
        if payload.get("typ") != "access":
            raise _reject("wrong_token_type", user_id)
        token_version = payload.get("tv")
    except jwt.PyJWTError:
        raise _reject("bad_signature") from None

    user = db.query(User).filter(User.id == user_id).first()
    if not user or not user.is_active:
        raise _reject("unknown_or_inactive_user", user_id)
    # Tokens minted before the column existed, or after a revoke bump, are rejected.
    if not isinstance(token_version, int) or token_version != user.token_version:
        raise _reject("revoked", user_id)
    return user

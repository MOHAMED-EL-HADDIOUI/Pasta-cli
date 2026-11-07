"""Auth routes: register, login, me."""

import hashlib
import hmac
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
import jwt
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.core.audit import log_audit
from app.core.config import settings
from app.core.license import generate_license_key
from app.core.security import (
    create_access_token,
    create_mfa_challenge_token,
    hash_password,
    verify_password,
)
from app.core import mfa
from app.models.auth_rate_limit import AuthRateLimitEvent
from app.models.user import User
from app.schemas.user import MfaCode, MfaDisable, MfaVerify, UserLogin, UserOut, UserRegister

router = APIRouter(prefix="/auth", tags=["auth"])

# Failed-auth events are stored in the shared database so every API worker
# observes the same budgets. Identifiers are keyed digests, not raw emails or IPs.
_AUTH_WINDOW_SECONDS = 15 * 60
_AUTH_MAX_ATTEMPTS = 5
_AUTH_MAX_REGISTRATIONS = 10
_AUTH_ACCOUNT_WINDOW_SECONDS = 60
_AUTH_MAX_ACCOUNT_FAILURES = 5
_RATE_EVENT_RETENTION_SECONDS = 24 * 60 * 60


def _client_host(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _audit(request: Request, event: str, decision: str, **fields) -> None:
    """Write auth decisions without recording credentials."""
    log_audit(event, decision=decision, host=_client_host(request), **fields)


def _rate_key(scope: str, value: str) -> str:
    normalized = value.strip().lower()
    message = f"pasta-auth-rate:{scope}:{normalized}".encode("utf-8")
    return hmac.new(settings.jwt_secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def _prune_rate_events(db: Session, now: datetime) -> None:
    """Bound retained rate-limit data to one day."""
    cutoff = now - timedelta(seconds=_RATE_EVENT_RETENTION_SECONDS)
    deleted = db.query(AuthRateLimitEvent).filter(AuthRateLimitEvent.created_at < cutoff).delete(
        synchronize_session=False
    )
    if deleted:
        db.commit()


def _event_count(db: Session, scope: str, key: str, window_seconds: int, now: datetime) -> int:
    cutoff = now - timedelta(seconds=window_seconds)
    return int(
        db.query(func.count(AuthRateLimitEvent.id))
        .filter(
            AuthRateLimitEvent.scope == scope,
            AuthRateLimitEvent.key_digest == key,
            AuthRateLimitEvent.created_at >= cutoff,
        )
        .scalar()
        or 0
    )


def _add_event(db: Session, scope: str, key: str, now: datetime) -> None:
    db.add(
        AuthRateLimitEvent(
            id=str(uuid.uuid4()),
            scope=scope,
            key_digest=key,
            created_at=now,
        )
    )


def _check_mfa_budget(db: Session, user_id: str, now: datetime) -> str:
    key = _rate_key("mfa", user_id)
    _prune_rate_events(db, now)
    if _event_count(db, "mfa_failure", key, 300, now) >= 5:
        raise HTTPException(status_code=429, detail="too many MFA attempts, try again shortly")
    return key


def _record_mfa_failure(db: Session, key: str, now: datetime) -> None:
    _add_event(db, "mfa_failure", key, now)
    db.commit()


def _clear_mfa_failures(db: Session, key: str) -> None:
    db.query(AuthRateLimitEvent).filter(
        AuthRateLimitEvent.scope == "mfa_failure",
        AuthRateLimitEvent.key_digest == key,
    ).delete(synchronize_session=False)


def _bad_mfa_code(db: Session, key: str, now: datetime, *, audited_user_id: str | None = None):
    _record_mfa_failure(db, key, now)
    if audited_user_id:
        log_audit("auth.mfa", decision="failure", user_id=audited_user_id)
    raise HTTPException(status_code=401, detail="invalid MFA code")


def _check_locked(db: Session, request: Request) -> None:
    """Raise 429 once this source has five failures in the sliding window."""
    now = datetime.now(timezone.utc)
    _prune_rate_events(db, now)
    if _event_count(db, "host_failure", _rate_key("host", _client_host(request)), _AUTH_WINDOW_SECONDS, now) >= _AUTH_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="too many attempts, try again in a few minutes",
        )


def _account_is_throttled(db: Session, email: str) -> bool:
    now = datetime.now(timezone.utc)
    _prune_rate_events(db, now)
    return _event_count(
        db, "account_failure", _rate_key("account", email), _AUTH_ACCOUNT_WINDOW_SECONDS, now
    ) >= _AUTH_MAX_ACCOUNT_FAILURES


def _record_login_failure(db: Session, request: Request, email: str) -> None:
    """Persist source and account failures for all API workers."""
    now = datetime.now(timezone.utc)
    _prune_rate_events(db, now)
    _add_event(db, "host_failure", _rate_key("host", _client_host(request)), now)
    _add_event(db, "account_failure", _rate_key("account", email), now)
    db.commit()
    if _event_count(
        db, "host_failure", _rate_key("host", _client_host(request)), _AUTH_WINDOW_SECONDS, now
    ) >= _AUTH_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="too many attempts, try again in a few minutes",
        )


def _clear_login_failures(db: Session, request: Request, email: str) -> None:
    host_key = _rate_key("host", _client_host(request))
    account_key = _rate_key("account", email)
    db.query(AuthRateLimitEvent).filter(
        AuthRateLimitEvent.scope == "host_failure",
        AuthRateLimitEvent.key_digest == host_key,
    ).delete(synchronize_session=False)
    db.query(AuthRateLimitEvent).filter(
        AuthRateLimitEvent.scope == "account_failure",
        AuthRateLimitEvent.key_digest == account_key,
    ).delete(synchronize_session=False)
    db.commit()


def _check_registration_budget(db: Session, request: Request) -> None:
    """Cap registrations per source across all API workers."""
    now = datetime.now(timezone.utc)
    _prune_rate_events(db, now)
    key = _rate_key("host", _client_host(request))
    if _event_count(db, "registration", key, _AUTH_WINDOW_SECONDS, now) >= _AUTH_MAX_REGISTRATIONS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="too many registrations, try again in a few minutes",
        )


def _record_registration(db: Session, request: Request) -> None:
    now = datetime.now(timezone.utc)
    _add_event(db, "registration", _rate_key("host", _client_host(request)), now)


@router.post("/register", status_code=202)
def register(payload: UserRegister, request: Request, db: Session = Depends(get_db)):
    """Create an account.

    The response is identical whether the address was new or already
    registered, so this endpoint cannot be used to enumerate accounts.
    Callers authenticate with POST /auth/login afterwards.
    """
    _check_locked(db, request)
    _check_registration_budget(db, request)
    if db.query(User).filter(User.email == payload.email).first():
        # Already registered — deliberately indistinguishable from success.
        _record_registration(db, request)
        db.commit()
        _audit(request, "auth.register", "duplicate", actor=payload.email)
        return {"status": "accepted"}
    user = User(
        id=str(uuid.uuid4()),
        email=payload.email,
        password_hash=hash_password(payload.password),
        license_key=generate_license_key(),
    )
    db.add(user)
    _record_registration(db, request)
    db.commit()
    _audit(request, "auth.register", "created", actor=payload.email, user_id=user.id)
    return {"status": "accepted"}


@router.post("/login")
def login(payload: UserLogin, request: Request, db: Session = Depends(get_db)):
    try:
        _check_locked(db, request)
    except HTTPException:
        _audit(request, "auth.login", "locked", actor=payload.email)
        raise
    # The account budget is checked before the password is verified: an
    # over-budget account must not get another guess, from any address.
    if _account_is_throttled(db, payload.email):
        _audit(request, "auth.login", "throttled", actor=payload.email)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="too many attempts, try again shortly",
        )
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        # Generic message to avoid email enumeration. A failed attempt
        # counts against the brute-force budget; a successful one does not.
        try:
            _record_login_failure(db, request, payload.email)
        except HTTPException:
            _audit(request, "auth.login", "locked", actor=payload.email)
            raise
        _audit(request, "auth.login", "failure", actor=payload.email)
        raise HTTPException(status_code=401, detail="invalid credentials")
    _clear_login_failures(db, request, payload.email)
    _audit(request, "auth.login", "success", actor=payload.email, user_id=user.id)
    if user.mfa_enabled:
        return {
            "mfa_required": True,
            "challenge_token": create_mfa_challenge_token(user.id, user.token_version),
        }
    token = create_access_token(user.id, token_version=user.token_version)
    return {"access_token": token, "token_type": "bearer"}


@router.post("/mfa/enroll")
def enroll_mfa(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Begin TOTP enrollment; the plaintext secret is returned only once."""
    if current_user.mfa_enabled:
        raise HTTPException(status_code=409, detail="MFA is already enabled")
    secret = mfa.generate_secret()
    current_user.mfa_secret_ciphertext = mfa.encrypt_secret(secret)
    current_user.mfa_pending_expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    current_user.mfa_last_counter = None
    current_user.mfa_recovery_hashes = None
    db.add(current_user)
    db.commit()
    return {"secret": secret, "otpauth_url": mfa.provisioning_uri(secret, current_user.email)}


@router.post("/mfa/enable")
def enable_mfa(
    payload: MfaCode,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Confirm enrollment and return one-time recovery codes."""
    expires_at = current_user.mfa_pending_expires_at
    if (
        not current_user.mfa_secret_ciphertext
        or not expires_at
        or expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc)
    ):
        raise HTTPException(status_code=409, detail="MFA enrollment has expired; start again")
    now = datetime.now(timezone.utc)
    rate_key = _check_mfa_budget(db, current_user.id, now)
    secret = mfa.decrypt_secret(current_user.mfa_secret_ciphertext)
    counter = mfa.verify_totp(secret, payload.code)
    if counter is None:
        _bad_mfa_code(db, rate_key, now)
    codes = mfa.generate_recovery_codes()
    current_user.mfa_enabled = True
    current_user.mfa_last_counter = counter
    current_user.mfa_pending_expires_at = None
    current_user.mfa_recovery_hashes = mfa.serialize_recovery_hashes(
        [mfa.hash_recovery_code(code) for code in codes]
    )
    # Enabling MFA revokes the bearer token used to enroll; all later access
    # must pass through the new password + second-factor login flow.
    current_user.token_version += 1
    db.add(current_user)
    _clear_mfa_failures(db, rate_key)
    db.commit()
    return {"enabled": True, "recovery_codes": codes}


@router.post("/mfa/verify")
def verify_mfa(payload: MfaVerify, request: Request, db: Session = Depends(get_db)):
    """Complete a password-authenticated challenge with TOTP or recovery code."""
    try:
        token_data = jwt.decode(
            payload.challenge_token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
            options={"require": ["sub", "tv", "typ", "exp", "iat", "iss", "aud"]},
        )
    except (jwt.PyJWTError, AttributeError):
        raise HTTPException(status_code=401, detail="invalid MFA challenge") from None
    if token_data.get("typ") != "mfa_challenge":
        raise HTTPException(status_code=401, detail="invalid MFA challenge")
    user = db.query(User).filter(User.id == token_data.get("sub")).first()
    if (
        not user
        or not user.is_active
        or not user.mfa_enabled
        or token_data.get("tv") != user.token_version
    ):
        raise HTTPException(status_code=401, detail="invalid MFA challenge")

    now = datetime.now(timezone.utc)
    key = _check_mfa_budget(db, user.id, now)

    new_counter = None
    recovery_hashes = mfa.consume_recovery_code(user.mfa_recovery_hashes, payload.code)
    used_recovery = recovery_hashes is not None
    if used_recovery:
        user.mfa_recovery_hashes = recovery_hashes
    else:
        secret = mfa.decrypt_secret(user.mfa_secret_ciphertext or "")
        new_counter = mfa.verify_totp(
            secret, payload.code, after_counter=user.mfa_last_counter
        )
    if not used_recovery and new_counter is None:
        _bad_mfa_code(db, key, now, audited_user_id=user.id)

    if new_counter is not None:
        user.mfa_last_counter = new_counter
    # One challenge is single-use even when a recovery code is not used.
    user.token_version += 1
    _clear_mfa_failures(db, key)
    db.add(user)
    db.commit()
    token = create_access_token(user.id, token_version=user.token_version)
    _audit(request, "auth.mfa", "success", user_id=user.id)
    return {"access_token": token, "token_type": "bearer"}


@router.post("/mfa/disable")
def disable_mfa(
    payload: MfaDisable,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Require password plus a second factor before removing MFA."""
    if not current_user.mfa_enabled:
        raise HTTPException(status_code=401, detail="invalid credentials or MFA code")
    now = datetime.now(timezone.utc)
    rate_key = _check_mfa_budget(db, current_user.id, now)
    if not verify_password(payload.password, current_user.password_hash):
        _record_mfa_failure(db, rate_key, now)
        raise HTTPException(status_code=401, detail="invalid credentials or MFA code")
    recovery_hashes = mfa.consume_recovery_code(current_user.mfa_recovery_hashes, payload.code)
    used_recovery = recovery_hashes is not None
    if used_recovery:
        current_user.mfa_recovery_hashes = recovery_hashes
    else:
        secret = mfa.decrypt_secret(current_user.mfa_secret_ciphertext or "")
        counter = mfa.verify_totp(
            secret, payload.code, after_counter=current_user.mfa_last_counter
        )
        if counter is None:
            _record_mfa_failure(db, rate_key, now)
            raise HTTPException(status_code=401, detail="invalid credentials or MFA code")
    current_user.mfa_enabled = False
    current_user.mfa_secret_ciphertext = None
    current_user.mfa_pending_expires_at = None
    current_user.mfa_last_counter = None
    current_user.mfa_recovery_hashes = None
    current_user.token_version += 1
    db.add(current_user)
    _clear_mfa_failures(db, rate_key)
    db.commit()
    return {"status": "MFA disabled"}


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # Stateless JWTs cannot be deleted server-side; bumping token_version
    # invalidates every outstanding token for this user immediately.
    current_user.token_version += 1
    db.add(current_user)
    db.commit()
    log_audit(
        "auth.logout",
        decision="success",
        actor=current_user.email,
        user_id=current_user.id,
    )
    return {"status": "logged out"}


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user

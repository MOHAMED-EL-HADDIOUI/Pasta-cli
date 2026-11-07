"""Pasta cloud backend — auth, subscriptions (Stripe), license keys."""

import ipaddress
from urllib.parse import urlsplit

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, subscriptions, workspaces
from app.core.audit import (
    RequestIdMiddleware,
    configure_audit_logging,
    install_request_id_factory,
)
from app.core.config import settings
from app.core.mfa import validate_encryption_key
from app.core.payload_limits import install_validation_handler
from app.core.security_headers import apply_security_headers
from app.core.request_body_limit import RequestBodyLimitMiddleware

# Fail fast at app import (production entrypoint) if running with an
# insecure JWT secret or a non-HS256 algorithm. Kept here, not in
# config.py, so tooling (alembic, scripts) can import settings without a
# secret configured.
_WEAK_SECRETS = {
    "change-me",
    "change-me-in-production",
    "changeme",
    "secret",
    "jwt-secret",
    "password",
}
if (
    not settings.jwt_secret
    or settings.jwt_secret.lower() in _WEAK_SECRETS
    or len(settings.jwt_secret) < 32
):
    raise RuntimeError(
        "JWT_SECRET must be set to a strong random value of at least 32 "
        "characters. Generate one with: openssl rand -hex 32"
    )
if settings.jwt_algorithm != "HS256":
    raise RuntimeError("JWT_ALGORITHM must remain HS256.")
if not settings.mfa_encryption_key:
    raise RuntimeError(
        "MFA_ENCRYPTION_KEY must be set. Generate one with "
        "python -c \"from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())\""
    )
validate_encryption_key()

# Production-safe origin defaults; local development explicitly opts into
# its Vite origin through the development .env.example configuration.
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in settings.allowed_origins.split(",")
    if origin.strip()
]
if settings.pasta_env not in {"production", "development", "test"}:
    raise RuntimeError("PASTA_ENV must be production, development, or test.")
if "*" in ALLOWED_ORIGINS:
    raise RuntimeError("ALLOWED_ORIGINS must not contain a wildcard.")
if settings.pasta_env == "production":
    tauri_origins = {"tauri://localhost", "http://tauri.localhost"}
    for origin in ALLOWED_ORIGINS:
        if origin in tauri_origins:
            continue
        parsed_origin = urlsplit(origin)
        hostname = (parsed_origin.hostname or "").lower()
        try:
            is_loopback = ipaddress.ip_address(hostname).is_loopback
        except ValueError:
            is_loopback = hostname == "localhost" or hostname.endswith(".localhost")
        if parsed_origin.scheme != "https" or is_loopback:
            raise RuntimeError(
                "Production ALLOWED_ORIGINS must use HTTPS, except for the Tauri origins."
            )

    redirect_hosts = {
        host.strip().lower().rstrip(".")
        for host in settings.allowed_redirect_hosts.split(",")
        if host.strip()
    }
    for host in redirect_hosts:
        try:
            is_loopback = ipaddress.ip_address(host).is_loopback
        except ValueError:
            is_loopback = host == "localhost" or host.endswith(".localhost")
        if is_loopback:
            raise RuntimeError(
                "Production ALLOWED_REDIRECT_HOSTS must not include loopback hosts."
            )


app = FastAPI(
    title="Pasta Cloud API",
    version="0.1.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,  # disabling docs does not disable the schema — do it explicitly
)
# Bound raw bodies before FastAPI, including Stripe webhooks, buffers them.
app.add_middleware(RequestBodyLimitMiddleware, max_body_bytes=1_048_576)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    # Authentication uses explicit Bearer headers, never ambient cookies.
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
)

# Every request carries an id: the caller's if it sent a usable one,
# otherwise a fresh random one. It is echoed in the response header and
# appears in the log records written while the request is handled.
configure_audit_logging("cloud-api")
install_request_id_factory()
app.add_middleware(RequestIdMiddleware)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(subscriptions.router, prefix="/api/v1")
app.include_router(workspaces.router, prefix="/api/v1")

# A body that is too large is 413, and a validation error does not echo
# the input that failed it back to the caller.
install_validation_handler(app)


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    # One shared definition of the header set (shared/security_headers.py).
    # The cloud API is served over TLS, so it also sends HSTS.
    apply_security_headers(
        response, request.url.path, transport_security=True
    )
    return response


@app.get("/health")
def health():
    return {"status": "ok"}

"""Pasta RAG sidecar — FastAPI service for local indexing and chat."""

import hmac
import logging
import os
import sys

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import routes
from app.core.audit import (
    RequestIdMiddleware,
    configure_audit_logging,
    current_request_id,
    install_request_id_factory,
    log_audit,
)
from app.core.payload_limits import install_validation_handler
from app.core.security_headers import apply_security_headers
from app.core.request_body_limit import RequestBodyLimitMiddleware

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger("pasta.sidecar")

app = FastAPI(
    title="Pasta RAG Sidecar",
    version="0.1.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
# Index manifests and chat payloads are small; reject oversized bodies early.
app.add_middleware(RequestBodyLimitMiddleware, max_body_bytes=2_097_152)

# Restrict CORS to the Tauri dev server and production webview origin.
# Do not allow arbitrary origins to reach the local indexing engine.
ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "tauri://localhost",   # macOS / Linux Tauri webview origin
    "http://tauri.localhost",  # Windows WebView2 origin (Tauri 2)
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Pasta-Token"],
)

# Local trust guard: the sidecar can read arbitrary files (/index) and the
# indexed corpus (/chat), so it must only answer loopback clients that
# present the per-session token the Rust host generated at spawn time.
# "testserver" is pytest's TestClient Host and harmless here (an attacker
# can always send any Host header; this blocks *browser* DNS rebinding,
# where the browser sets Host to the attacker's domain).
_SIDECAR_TOKEN = os.getenv("PASTA_SIDECAR_TOKEN", "")
# Manual/dev runs without the Rust host may opt in explicitly; production
# always sets PASTA_SIDECAR_TOKEN (the host generates one per spawn).
_ALLOW_UNAUTHED = os.getenv("SIDECAR_ALLOW_UNAUTHED", "") == "1"
if _ALLOW_UNAUTHED:
    logger.warning(
        "SIDECAR_ALLOW_UNAUTHED=1 — the sidecar is serving unauthenticated "
        "file reads and chat. Never use this outside local development."
    )
    if os.getenv("PASTA_ENV", "dev") == "production":
        raise RuntimeError(
            "SIDECAR_ALLOW_UNAUTHED is not permitted when PASTA_ENV=production"
        )
_ALLOWED_HOSTS = {"127.0.0.1", "localhost", "[::1]", "testserver"}

# Two capabilities, two tokens.
#
# PASTA_SIDECAR_TOKEN        — read the corpus and chat. This one reaches
#                             the webview, so it must not be able to touch
#                             the file system.
# PASTA_SIDECAR_INDEX_TOKEN  — index files. Held only by the Rust host.
#
# The index token is optional: when it is unset the chat token is accepted
# for /index as well, which keeps single-token dev runs working. The Rust
# host always sets both, so a packaged app has the split.
_SIDECAR_INDEX_TOKEN = os.getenv("PASTA_SIDECAR_INDEX_TOKEN", "")
# /health/ready is the readiness probe the Rust host uses to confirm it is
# talking to the sidecar it started. It carries the token, so a sidecar
# left over from an earlier run cannot answer for this one.
_TOKEN_PATHS = {"/index", "/workspace/delete", "/chat", "/chat/stream", "/health/ready", "/metrics"}


def _guarded_path(path: str) -> str:
    """The path the guard matches on.

    Trailing slashes are stripped so that "/index/" cannot slip past the
    token check on its way to the redirect that would reach it.
    """
    if len(path) > 1:
        stripped = path.rstrip("/")
        return stripped or "/"
    return path


def _hostname(host: str) -> str:
    host = host.strip().lower()
    if host.startswith("["):  # IPv6 literal with optional port
        return host.split("]", 1)[0] + "]"
    return host.split(":", 1)[0]


def _required_token(path: str) -> str:
    """The token a path needs, resolved at request time."""
    if path in {"/index", "/workspace/delete"}:
        return _SIDECAR_INDEX_TOKEN or _SIDECAR_TOKEN
    return _SIDECAR_TOKEN


def _missing_token_detail(path: str) -> str:
    if path in {"/index", "/workspace/delete"}:
        return "sidecar requires PASTA_SIDECAR_INDEX_TOKEN"
    return "sidecar requires PASTA_SIDECAR_TOKEN"


@app.middleware("http")
async def guard_local_api(request, call_next):
    if _hostname(request.headers.get("host", "")) not in _ALLOWED_HOSTS:
        log_audit(
            "sidecar.access",
            decision="denied",
            reason="host_not_allowed",
            path=request.url.path,
        )
        return JSONResponse(status_code=403, content={"detail": "forbidden"})
    # OPTIONS preflights do not carry custom headers — CORS still applies.
    guarded_path = _guarded_path(request.url.path)
    if request.method != "OPTIONS" and guarded_path in _TOKEN_PATHS:
        if not _ALLOW_UNAUTHED:
            expected = _required_token(guarded_path)
            if not expected:
                # Fail closed: never serve the file-indexing surface unauthenticated.
                log_audit(
                    "sidecar.access",
                    decision="unavailable",
                    reason="no_token_configured",
                    path=request.url.path,
                )
                return JSONResponse(
                    status_code=503,
                    content={"detail": _missing_token_detail(guarded_path)},
                )
            provided = request.headers.get("x-pasta-token", "")
            if not hmac.compare_digest(provided, expected):
                log_audit(
                    "sidecar.access",
                    decision="denied",
                    reason="token_mismatch",
                    path=request.url.path,
                )
                return JSONResponse(status_code=403, content={"detail": "forbidden"})
            log_audit(
                "sidecar.access",
                decision="allowed",
                path=request.url.path,
            )
    return await call_next(request)


app.include_router(routes.router, prefix="")

# A body that is too large is 413, and a validation error does not echo
# the input that failed it back to the caller.
install_validation_handler(app)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/metrics")
def metrics():
    """Aggregate local diagnostics; protected by the chat token guard."""
    return routes.chat_metrics()


@app.get("/health/ready")
def health_ready():
    """The readiness probe, guarded by the chat token.

    The Rust host probes this to be sure the sidecar answering on the port
    is the one it started: a sidecar left over from an earlier run would
    answer /health, but it holds a different token and is refused here.
    """
    return {"status": "ready"}


@app.middleware("http")
async def log_requests(request, call_next):
    request_id = current_request_id() or "-"
    logger.info("%s %s [%s]", request.method, request.url.path, request_id)
    try:
        response = await call_next(request)
    except Exception:
        logger.exception(
            "Unhandled error handling %s %s [%s]",
            request.method,
            request.url.path,
            request_id,
        )
        raise
    logger.info(
        "%s %s -> %s [%s]", request.method, request.url.path, response.status_code, request_id
    )
    return response


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    # One shared definition of the header set (shared/security_headers.py).
    apply_security_headers(response, request.url.path)
    return response


# Added last so it is the outermost middleware: every response carries a
# request id, including the ones the guard refuses, and the id is bound
# to the log records of every request.
configure_audit_logging("sidecar")
install_request_id_factory()
app.add_middleware(RequestIdMiddleware)

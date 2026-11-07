"""Structured audit logging with a request id, for both Pasta services.

Every request gets an id: the caller's `X-Request-ID` if it sent a
usable one, otherwise a fresh random one. The id is echoed in the
response header, attached to the log records written while the request
is being handled, and carried in every audit record. So a log line, a
rejected login and a support ticket can all be tied to the same
request.

Audit records are one JSON object per line, so they can be shipped and
queried without parsing free text. Callers log *identifiers* — who, what
was decided, why — never payloads; anything whose field name looks like a
credential is masked before it is written.

A client-supplied request id is only honoured when it looks like an id:
it is echoed back in a response header and written to a log file, so an
arbitrary string in that header is a response-splitting and log-forging
risk, not a feature.
"""

from __future__ import annotations

import json
import logging
import re
import secrets
import sys
import time
from contextvars import ContextVar
from typing import Any

from starlette.datastructures import Headers, MutableHeaders

REQUEST_ID_HEADER = "X-Request-ID"

# A request id that is safe to echo in a header and to write to a log.
_SAFE_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

# Field names whose values are never written to a log.
_SECRET_FIELDS = frozenset(
    {
        "password",
        "passwd",
        "secret",
        "token",
        "access_token",
        "refresh_token",
        "id_token",
        "client_secret",
        "api_key",
        "apikey",
        "authorization",
        "cookie",
        "set-cookie",
        "private_key",
        "license_key",
        "session",
    }
)

_request_id: ContextVar[str | None] = ContextVar("pasta_request_id", default=None)
_service: str = "unknown"


def new_request_id() -> str:
    """A fresh, unguessable id for one request."""
    return secrets.token_hex(8)


def clean_request_id(candidate: str | None) -> str | None:
    """Return the id if it is safe to reuse, else None."""
    if candidate and _SAFE_REQUEST_ID.match(candidate):
        return candidate
    return None


def current_request_id() -> str | None:
    """The id of the request being handled, if there is one."""
    return _request_id.get()


def sanitize(fields: dict[str, Any]) -> dict[str, Any]:
    """Mask anything whose field name says it is a credential."""
    clean: dict[str, Any] = {}
    for key, value in fields.items():
        clean[key] = "[REDACTED]" if key.lower() in _SECRET_FIELDS else value
    return clean


class RequestIdMiddleware:
    """Give every request an id, echo it back, and bind it to the logs.

    Written as plain ASGI so both services can use the same copy
    without depending on each other.
    """

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request_id = clean_request_id(
            Headers(scope=scope).get(REQUEST_ID_HEADER)
        ) or new_request_id()
        scope.setdefault("state", {})["request_id"] = request_id
        token = _request_id.set(request_id)

        async def send_wrapper(message):
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message)[REQUEST_ID_HEADER] = request_id
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            _request_id.reset(token)


def install_request_id_factory() -> None:
    """Make every log record carry the current request id.

    A record factory is used rather than a filter because a filter on a
    parent logger never sees the records of its children — and the
    request id has to be on the uvicorn and application records too.
    """
    previous = logging.getLogRecordFactory()

    def factory(*args, **kwargs):
        record = previous(*args, **kwargs)
        if not hasattr(record, "request_id"):
            record.request_id = current_request_id() or "-"
        return record

    logging.setLogRecordFactory(factory)


def configure_audit_logging(service: str, stream: Any = None) -> logging.Logger:
    """Send audit records to stdout, one JSON object per line."""
    global _service
    _service = service
    logger = logging.getLogger("pasta.audit")
    logger.setLevel(logging.INFO)
    logger.propagate = False
    handler = logging.StreamHandler(stream or sys.stdout)
    handler.setFormatter(logging.Formatter("%(message)s"))
    logger.handlers = [handler]
    return logger


def log_audit(event: str, request_id: str | None = None, **fields: Any) -> None:
    """Write one structured audit record."""
    record: dict[str, Any] = {
        "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "service": _service,
        "event": event,
        "request_id": request_id or current_request_id() or "",
    }
    record.update(sanitize(fields))
    logging.getLogger("pasta.audit").info(json.dumps(record, default=str, sort_keys=True))

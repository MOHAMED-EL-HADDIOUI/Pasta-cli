"""One answer for a body that is too large or malformed.

FastAPI's default validation handler answers 422 and echoes the input
that failed validation. For a body that exceeds a declared size limit
that is the wrong answer twice over: 422 invites the caller to reshape
the request when the only problem is its size, and echoing a 5,000-item
payload turns a rejected request into a 148 KB response.

So: a collection that is too long is 413 (Payload Too Large), and no
validation error carries the offending input back to the caller.

This file is the canonical copy; `scripts/sync_shared.py` generates it
into each service and fails the build when a copy drifts.
"""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

# Pydantic's error type for a collection that exceeds its max_length.
# A string that is too long is "string_too_long" — that is a shape
# problem, not a size problem, and stays a 422.
COLLECTION_TOO_LONG = "too_long"


def _strip_input(errors: list[dict]) -> list[dict]:
    """The error list without the input that triggered it."""
    return [
        {key: value for key, value in error.items() if key != "input"}
        for error in errors
    ]


async def validation_error_handler(
    request, exc: RequestValidationError
) -> JSONResponse:
    """Answer a request whose body failed validation."""
    try:
        errors = exc.errors()
    except Exception:  # noqa: BLE001
        errors = []

    if any(error.get("type") == COLLECTION_TOO_LONG for error in errors):
        return JSONResponse(status_code=413, content={"detail": "payload too large"})

    try:
        detail = jsonable_encoder(_strip_input(errors))
    except Exception:  # noqa: BLE001
        detail = [{"type": "validation_error", "msg": "invalid request body"}]
    return JSONResponse(status_code=422, content={"detail": detail})


def install_validation_handler(app: FastAPI) -> None:
    """Use the shared validation answer for this app."""
    app.add_exception_handler(RequestValidationError, validation_error_handler)

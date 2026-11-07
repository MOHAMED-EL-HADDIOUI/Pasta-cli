"""The security headers both Pasta services send.

The two services are deployed independently, so neither can import the
other's code. This file is the canonical copy: it is generated into
each service by `scripts/sync_shared.py`, and
`scripts/sync_shared.py --check` fails the build when a copy
drifts. Each service's test suite asserts the exact set that goes out.

One definition, so the two services cannot slowly disagree about what
they send.
"""

from __future__ import annotations

# Sent on every response.
BASE_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": (
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    ),
}

# Only meaningful for a service reachable over TLS (the cloud API). A
# browser ignores the header when it arrives over plain HTTP, so the
# sidecar leaves it off.
TRANSPORT_SECURITY = {
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
}

# API responses can contain authentication tokens or private account data;
# never retain them in a proxy or shared machine cache.
NO_STORE_PREFIXES = ("/api/v1",)


def apply_security_headers(
    response,
    path: str = "",
    *,
    transport_security: bool = False,
) -> None:
    """Add the standard header set to a response."""
    for header, value in BASE_HEADERS.items():
        response.headers.setdefault(header, value)
    if transport_security:
        for header, value in TRANSPORT_SECURITY.items():
            response.headers.setdefault(header, value)
    if any(path.startswith(prefix) for prefix in NO_STORE_PREFIXES):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"

#!/usr/bin/env python3
"""Keep the desktop shell's capability set minimal.

Two files decide what the webview may do: the Tauri capability list
(every permission in it is a door the page can open) and the CSP in
tauri.conf.json (what the page may load and where it may send data).
Both are easy to widen by accident — one line of JSON — and hard to
notice in review, so CI checks them.

    python scripts/check_capabilities.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAPABILITIES_DIR = ROOT / "src-tauri" / "capabilities"
TAURI_CONF = ROOT / "src-tauri" / "tauri.conf.json"

# The webview needs to open a folder picker and nothing else. A new
# permission is a security review item, not a convenience.
ALLOWED_PERMISSIONS = {"core:default", "dialog:default"}

# The production webview talks to exactly these origins: the sidecar,
# the cloud API, and Tauri's own IPC channel.
REQUIRED_CONNECT_SRC = {
    "'self'",
    "http://localhost:8000",
    "http://localhost:8001",
    "http://ipc.localhost",
}

# Directives that must be present in the production CSP (and, for
# parity, in the dev CSP).
REQUIRED_DIRECTIVES = (
    ("object-src", "'none'"),
    ("base-uri", "'self'"),
    ("frame-ancestors", "'none'"),
)

# The dev CSP may be looser (Vite needs eval and a websocket for HMR),
# but it must not be looser about what it can reach: every source it
# allows has to be the machine the app is running on.
DEV_ALLOWED_HOSTS = ("localhost", "ipc.localhost", "127.0.0.1")


def parse_csp(value: str) -> dict[str, list[str]]:
    """A CSP string as {directive: [sources]}."""
    directives: dict[str, list[str]] = {}
    for part in value.split(";"):
        part = part.strip()
        if not part:
            continue
        pieces = part.split()
        directives[pieces[0].lower()] = [p.lower() for p in pieces[1:]]
    return directives


def check_capabilities() -> list[str]:
    problems: list[str] = []
    if not CAPABILITIES_DIR.is_dir():
        return [f"missing {CAPABILITIES_DIR}"]

    for path in sorted(CAPABILITIES_DIR.glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            problems.append(f"{path.name}: not valid JSON ({exc})")
            continue
        for permission in data.get("permissions", []):
            if permission not in ALLOWED_PERMISSIONS:
                problems.append(
                    f"{path.name}: permission {permission!r} is not in the "
                    f"allowed set {sorted(ALLOWED_PERMISSIONS)}"
                )
    return problems


def check_csp() -> list[str]:
    problems: list[str] = []
    try:
        conf = json.loads(TAURI_CONF.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [f"cannot read {TAURI_CONF}: {exc}"]

    security = (conf.get("app") or {}).get("security") or {}
    prod = parse_csp(security.get("csp", ""))
    dev = parse_csp(security.get("devCsp", ""))

    for name, source in REQUIRED_DIRECTIVES:
        if source not in prod.get(name, []):
            problems.append(f"production CSP is missing {name} {source}")
        if source not in dev.get(name, []):
            problems.append(f"dev CSP is missing {name} {source}")

    connect = set(prod.get("connect-src", []))
    if connect != REQUIRED_CONNECT_SRC:
        problems.append(
            "production CSP connect-src is "
            f"{sorted(connect)}, expected {sorted(REQUIRED_CONNECT_SRC)}"
        )

    for source in dev.get("connect-src", []):
        if source == "'self'":
            continue
        host = source.split("//", 1)[-1].split("/", 1)[0].split(":", 1)[0]
        host = host.rstrip("*")
        if not any(host.endswith(allowed) for allowed in DEV_ALLOWED_HOSTS):
            problems.append(f"dev CSP connect-src allows the remote origin {source!r}")
    return problems


def main() -> int:
    problems = check_capabilities() + check_csp()
    if problems:
        for problem in problems:
            print(f"problem: {problem}", file=sys.stderr)
        print(
            "the webview's capability set is a security boundary; a change "
            "there needs a review, not just a commit",
            file=sys.stderr,
        )
        return 1
    print("capability set and CSP look minimal")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

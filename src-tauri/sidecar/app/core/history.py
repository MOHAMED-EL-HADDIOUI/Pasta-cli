"""Persistent per-workspace chat history under ~/.pasta/data/history."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from threading import Lock

HISTORY_DIR = Path.home() / ".pasta" / "data" / "history"
_lock = Lock()


def _safe_name(workspace_id: str) -> str:
    slug = re.sub(r"[^a-z0-9_-]", "_", workspace_id.lower())[:40]
    digest = hashlib.sha256(workspace_id.encode("utf-8")).hexdigest()[:12]
    return f"{slug}_{digest}" or "default"


def _history_path(workspace_id: str) -> Path:
    HISTORY_DIR.mkdir(parents=True, exist_ok=True)
    return HISTORY_DIR / f"{_safe_name(workspace_id)}.json"


def load_history(workspace_id: str) -> list[dict]:
    path = _history_path(workspace_id)
    try:
        with _lock:
            if not path.exists():
                return []
            data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def save_history(workspace_id: str, history: list[dict]) -> None:
    path = _history_path(workspace_id)
    try:
        with _lock:
            path.write_text(json.dumps(history, ensure_ascii=False), encoding="utf-8")
    except OSError:
        # Persistence is best-effort; chat must keep working in memory.
        pass


def delete_history(workspace_id: str) -> None:
    path = _history_path(workspace_id)
    try:
        with _lock:
            path.unlink(missing_ok=True)
    except OSError:
        pass

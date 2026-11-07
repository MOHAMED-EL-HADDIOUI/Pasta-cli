"""The single egress filter for everything that leaves this machine.

Redaction at index time is not enough on its own: a corpus indexed
before this filter existed still holds whatever it was given, and a
secret whose shape is not in the pattern list would be stored verbatim.
So the same filter is applied at every boundary where data leaves the
process:

  * the text that becomes a prompt for Ollama (which may be a cloud model),
  * the retrieved chunks that become citations for the UI,
  * the model answer that is returned or streamed to the caller,
  * the transcript that is persisted to disk.

One implementation means a new caller cannot bypass the filter by
forgetting to call the right helper.
"""

from __future__ import annotations

import re
from typing import Any

REDACTED = "[REDACTED]"

# Credential shapes that must never leave the machine.
_SECRET_PATTERNS: tuple[re.Pattern[str], ...] = (
    # GitHub personal/OAuth/refresh tokens and fine-grained PATs
    re.compile(r"gh[pousr]_[A-Za-z0-9]{16,}"),
    re.compile(r"github_pat_[A-Za-z0-9_]{20,}"),
    # GitLab, npm
    re.compile(r"glpat-[A-Za-z0-9_-]{20,}"),
    re.compile(r"npm_[A-Za-z0-9]{36}"),
    # Slack
    re.compile(r"xox[baprs]-[A-Za-z0-9-]{10,}"),
    # AWS access key ids (long-lived and temporary)
    re.compile(r"(?:AKIA|ASIA)[0-9A-Z]{16}"),
    # Google API key and OAuth access token
    re.compile(r"AIza[0-9A-Za-z_-]{35}"),
    re.compile(r"ya29\.[A-Za-z0-9_-]{20,}"),
    # OpenAI-style and OpenRouter keys
    re.compile(r"sk-[A-Za-z0-9_-]{20,}"),
    # JSON Web Tokens
    re.compile(r"eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}"),
    # PEM private keys: the complete block first, then an unterminated one.
    re.compile(
        r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"
    ),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*"),
    # Secret-bearing JSON fields
    re.compile(
        r'"(?:private_key|client_secret|refresh_token|access_token|api_key|apikey'
        r'|secret_key)"\s*:\s*"(?:\\.|[^"\\]){8,}"'
    ),
)


def redact(text: str) -> str:
    """Replace credential-shaped substrings with a marker."""
    if not text:
        return text
    for pattern in _SECRET_PATTERNS:
        text = pattern.sub(REDACTED, text)
    return text


_STREAM_PREFIX = re.compile(
    r"github_pat_|gh[pousr]_|glpat-|npm_|xox[baprs]-|AKIA|ASIA|AIza|ya29\.|sk-|eyJ"
)
_STREAM_JSON_PREFIX = re.compile(
    r'"(?:private_key|client_secret|refresh_token|access_token|api_key|apikey|secret_key)"\s*:\s*"'
)
_STREAM_PEM_HEADER = re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")
_STREAM_PEM_END = re.compile(r"-----END [A-Z ]*PRIVATE KEY-----")
_MAX_STREAM_PREFIX = 32
_STREAM_JSON_KEY = re.compile(
    r'"(?:private_key|client_secret|refresh_token|access_token|api_key|apikey|secret_key)"'
)


def _closing_json_quote(text: str, start: int) -> int | None:
    escaped = False
    for index in range(start, len(text)):
        char = text[index]
        if escaped:
            escaped = False
        elif char == "\\":
            escaped = True
        elif char == '"':
            return index
    return None


class StreamingRedactor:
    """Redact complete secrets while releasing safe prefixes incrementally.

    Potentially sensitive constructs are retained until their boundary is
    known. This covers unbounded token bodies, JSON values and PEM blocks;
    ordinary text is emitted as soon as it cannot become the start of one.
    """

    def __init__(self) -> None:
        self._pending = ""

    def _hold_start(self) -> int | None:
        holds: list[int] = []

        for match in _STREAM_PREFIX.finditer(self._pending):
            body_start = match.end()
            body_end = body_start
            while body_end < len(self._pending) and (
                self._pending[body_end].isalnum()
                or self._pending[body_end] in "_.-"
            ):
                body_end += 1
            if body_end == len(self._pending):
                holds.append(match.start())

        for match in _STREAM_JSON_KEY.finditer(self._pending):
            suffix = self._pending[match.end():]
            # Hold sensitive keys while the JSON value prefix is incomplete.
            if re.fullmatch(r'\s*(?::\s*(?:"[^"]*)?|)', suffix):
                holds.append(match.start())
        for match in _STREAM_JSON_PREFIX.finditer(self._pending):
            if _closing_json_quote(self._pending, match.end()) is None:
                holds.append(match.start())

        for match in re.finditer(r"-----BEGIN ", self._pending):
            header = _STREAM_PEM_HEADER.search(self._pending, match.start())
            if header is None or _STREAM_PEM_END.search(self._pending, header.end()) is None:
                holds.append(match.start())

        return min(holds) if holds else None

    def feed(self, chunk: str, *, final: bool = False) -> str:
        self._pending += chunk
        # Complete JSON values can be replaced immediately. Keep PEM blocks
        # on their own boundary path because an unfinished block is sensitive.
        json_secret = _SECRET_PATTERNS[-1]
        self._pending = json_secret.sub(REDACTED, self._pending)
        if final:
            safe = redact(self._pending)
            self._pending = ""
            return safe

        safe_end = max(0, len(self._pending) - _MAX_STREAM_PREFIX)
        hold_start = self._hold_start()
        if hold_start is not None:
            safe_end = min(safe_end, hold_start)

        # Never cut through a complete match: its prefix would otherwise be
        # emitted as ordinary text while its secret suffix remained buffered.
        for pattern in _SECRET_PATTERNS:
            for match in pattern.finditer(self._pending):
                if match.start() < safe_end < match.end():
                    safe_end = match.start()

        if safe_end <= 0:
            return ""
        safe = self._pending[:safe_end]
        self._pending = self._pending[safe_end:]
        return redact(safe)


def redact_chunks(chunks: list[dict]) -> list[dict]:
    """Redact retrieved chunks before they are used in a prompt or shown."""
    return [
        {**chunk, "text": redact(str(chunk.get("text", "")))}
        for chunk in chunks
    ]


def redact_payload(value: Any) -> Any:
    """Recursively redact every string inside a JSON-ish structure."""
    if isinstance(value, str):
        return redact(value)
    if isinstance(value, dict):
        return {key: redact_payload(item) for key, item in value.items()}
    if isinstance(value, list):
        return [redact_payload(item) for item in value]
    return value

"""Bound request body bytes before application handlers parse them.

Canonical source copied into both Python services by scripts/sync_shared.py.
"""

from __future__ import annotations

import json


class RequestBodyLimitMiddleware:
    """Reject requests that exceed a service-specific body byte limit."""

    def __init__(self, app, *, max_body_bytes: int) -> None:
        if max_body_bytes <= 0:
            raise ValueError("max_body_bytes must be positive")
        self.app = app
        self.max_body_bytes = max_body_bytes

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        declared_lengths = [
            value
            for name, value in scope.get("headers", [])
            if name.lower() == b"content-length"
        ]
        if declared_lengths:
            try:
                declared = int(declared_lengths[-1])
            except ValueError:
                await self._respond(send, 400, "invalid content length")
                return
            if declared < 0:
                await self._respond(send, 400, "invalid content length")
                return
            if declared > self.max_body_bytes:
                await self._respond(send, 413, "payload too large")
                return

        chunks: list[dict] = []
        size = 0
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunks.append(message)
            size += len(message.get("body", b""))
            if size > self.max_body_bytes:
                await self._respond(send, 413, "payload too large")
                return
            if not message.get("more_body", False):
                break

        next_chunk = 0

        async def replay_receive():
            nonlocal next_chunk
            if next_chunk < len(chunks):
                message = chunks[next_chunk]
                next_chunk += 1
                return message
            return await receive()

        await self.app(scope, replay_receive, send)

    @staticmethod
    async def _respond(send, status: int, detail: str) -> None:
        payload = json.dumps({"detail": detail}, separators=(",", ":")).encode()
        await send(
            {
                "type": "http.response.start",
                "status": status,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(payload)).encode()),
                    (b"cache-control", b"no-store"),
                ],
            }
        )
        await send({"type": "http.response.body", "body": payload})

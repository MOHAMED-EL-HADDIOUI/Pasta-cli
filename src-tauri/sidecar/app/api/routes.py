"""HTTP routes for indexing and chat."""

import logging
import json
import threading
import time
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.core.history import delete_history, load_history, save_history
from app.core.indexer import IndexLimitError, SearchIndexError, delete_workspace_index, index_paths, search_index
from app.core.ollama_client import generate_answer, generate_answer_stream
from app.core.redaction import redact, redact_chunks

logger = logging.getLogger("pasta.sidecar.routes")

router = APIRouter()

# Conversation history per workspace, loaded from disk on first use.
_chat_history: dict[str, list[dict]] = {}
MAX_HISTORY_MESSAGES = 20
_metrics_lock = threading.Lock()
_metrics = {
    "chat_requests": 0,
    "chat_failures": 0,
    "chat_fallbacks": 0,
    "stream_interruptions": 0,
    "retrieved_chunks": 0,
    "response_chars": 0,
    "latency_ms_total": 0,
}


def chat_metrics() -> dict[str, int | float]:
    """Return low-cardinality operational metrics without user content."""
    with _metrics_lock:
        result = dict(_metrics)
    result["average_latency_ms"] = round(
        result["latency_ms_total"] / result["chat_requests"], 2
    ) if result["chat_requests"] else 0.0
    result["fallback_rate"] = round(
        result["chat_fallbacks"] / result["chat_requests"], 4
    ) if result["chat_requests"] else 0.0
    return result


def _record_chat(*, elapsed: float, chunks: int, chars: int, fallback: bool = False,
                 failure: bool = False, interrupted: bool = False) -> None:
    with _metrics_lock:
        _metrics["chat_requests"] += 1
        _metrics["chat_failures"] += int(failure)
        _metrics["chat_fallbacks"] += int(fallback)
        _metrics["stream_interruptions"] += int(interrupted)
        _metrics["retrieved_chunks"] += chunks
        _metrics["response_chars"] += chars
        _metrics["latency_ms_total"] += round(elapsed * 1000)


def _hist(workspace_id: str) -> list[dict]:
    if workspace_id not in _chat_history:
        _chat_history[workspace_id] = load_history(workspace_id)
    return _chat_history[workspace_id]


def _record_turn(workspace_id: str, user_message: str, answer: str) -> None:
    ws_hist = _hist(workspace_id)
    ws_hist.append({"role": "user", "content": redact(user_message)})
    ws_hist.append({"role": "assistant", "content": answer})
    if len(ws_hist) > MAX_HISTORY_MESSAGES:
        ws_hist = ws_hist[-MAX_HISTORY_MESSAGES:]
        _chat_history[workspace_id] = ws_hist
    save_history(workspace_id, ws_hist)


_WORKSPACE_ID = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


class IndexRequest(BaseModel):
    workspace_id: str = _WORKSPACE_ID
    paths: list[str] = Field(max_length=500)


class IndexResponse(BaseModel):
    status: str
    indexed: int


class DeleteWorkspaceRequest(BaseModel):
    workspace_id: str = _WORKSPACE_ID


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    workspace_id: str = _WORKSPACE_ID
    message: str = Field(min_length=1, max_length=4000)
    history: list[ChatMessage] | None = Field(default=None, max_length=20)


class Citation(BaseModel):
    source: str
    snippet: str


class ChatResponse(BaseModel):
    answer: str
    citations: list[Citation]
    fallback: bool = False


def _route_history(request: ChatRequest) -> list[dict]:
    """The server's transcript is authoritative.

    A client may echo history for display, but it must never replace the
    model's context: otherwise a caller can forge assistant turns.
    """
    server_history = _hist(request.workspace_id)
    if request.history is None:
        return server_history
    user_turns = [m.model_dump() for m in request.history if m.role == "user"]
    return (server_history + user_turns)[-MAX_HISTORY_MESSAGES:]


def _manifest_files(paths: list[str]) -> list[str]:
    """The sidecar indexes exactly the files it is handed.

    Directories are rejected over HTTP: the desktop app resolves the
    folder the user picked into a reviewed manifest of individual files,
    so the sidecar never walks an arbitrary tree of its own accord. The
    per-file safety checks in the indexer still run on every entry.
    """
    files: list[str] = []
    for raw in paths:
        if not Path(raw).is_file():
            raise HTTPException(
                status_code=422,
                detail="index accepts a manifest of files, not directories",
            )
        files.append(str(Path(raw)))
    return files


@router.post("/index", response_model=IndexResponse)
def index(request: IndexRequest):
    files = _manifest_files(request.paths)
    try:
        count = index_paths(request.workspace_id, files)
        logger.info("Indexed %d chunks for workspace %s", count, request.workspace_id)
        return IndexResponse(status="ok", indexed=count)
    except IndexLimitError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception("Indexing failed for workspace %s", request.workspace_id)
        raise HTTPException(status_code=500, detail="indexing failed") from exc


@router.post("/workspace/delete")
def delete_workspace(request: DeleteWorkspaceRequest):
    try:
        delete_workspace_index(request.workspace_id)
        delete_history(request.workspace_id)
        _chat_history.pop(request.workspace_id, None)
        return {"status": "deleted"}
    except Exception as exc:  # noqa: BLE001
        logger.exception("Workspace cleanup failed for %s", request.workspace_id)
        raise HTTPException(status_code=500, detail="workspace cleanup failed") from exc


@router.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    started = time.perf_counter()
    chunks = []
    try:
        # Retrieval boundary: the chunks are filtered before they are used
        # in a prompt, turned into citations, or shown in the UI.
        chunks = redact_chunks(
            search_index(request.workspace_id, request.message, top_k=5)
        )
        history = _route_history(request)
        answer, citations, used_fallback = generate_answer(
            request.message, chunks, history=history
        )

        # Egress boundary: the model's own output leaves the machine too.
        answer = redact(answer)
        citations = [
            {
                "source": str(c.get("source", "unknown")),
                "snippet": redact(str(c.get("snippet", ""))),
            }
            for c in citations
        ]

        _record_turn(request.workspace_id, request.message, answer)

        _record_chat(
            elapsed=time.perf_counter() - started,
            chunks=len(chunks),
            chars=len(answer),
            fallback=used_fallback,
        )
        return ChatResponse(answer=answer, citations=citations, fallback=used_fallback)
    except SearchIndexError as exc:
        _record_chat(elapsed=time.perf_counter() - started, chunks=len(chunks), chars=0, failure=True)
        logger.exception("Retrieval failed for workspace %s", request.workspace_id)
        raise HTTPException(status_code=503, detail="retrieval unavailable") from exc
    except Exception as exc:  # noqa: BLE001
        _record_chat(elapsed=time.perf_counter() - started, chunks=len(chunks), chars=0, failure=True)
        logger.exception("Chat failed for workspace %s", request.workspace_id)
        raise HTTPException(status_code=500, detail="chat failed") from exc


@router.post("/chat/stream")
def chat_stream(request: ChatRequest):
    started = time.perf_counter()
    chunks = []
    try:
        # Retrieval boundary: the chunks are filtered before they reach
        # the model or the UI.
        chunks = redact_chunks(
            search_index(request.workspace_id, request.message, top_k=5)
        )
        history = _route_history(request)

        def event_generator():
            accumulated: list[str] = []
            metadata = {}
            for token in generate_answer_stream(request.message, chunks, history=history):
                if token.startswith('{"__citations__":'):
                    metadata = json.loads(token)
                if token.startswith('{"__citations__":'):
                    yield f"data: {token}\n\n"
                else:
                    # Egress boundary: the streamed tokens leave the machine
                    # one at a time, so each one is filtered as it goes.
                    token = redact(token)
                    accumulated.append(token)
                    yield f"data: {token}\n\n"

            # Record turn in history (persisted to disk)
            answer = "".join(accumulated)
            _record_turn(request.workspace_id, request.message, answer)
            _record_chat(
                elapsed=time.perf_counter() - started,
                chunks=len(chunks),
                chars=len(answer),
                fallback=bool(metadata.get("fallback")),
                failure=bool(metadata.get("error")),
                interrupted=bool(metadata.get("error")),
            )

            yield "data: [DONE]\n\n"

        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )
    except SearchIndexError as exc:
        _record_chat(elapsed=time.perf_counter() - started, chunks=len(chunks), chars=0, failure=True)
        logger.exception("Retrieval failed for workspace %s", request.workspace_id)
        raise HTTPException(status_code=503, detail="retrieval unavailable") from exc
    except Exception as exc:  # noqa: BLE001
        _record_chat(elapsed=time.perf_counter() - started, chunks=len(chunks), chars=0, failure=True)
        logger.exception("Chat stream failed for workspace %s", request.workspace_id)
        raise HTTPException(status_code=500, detail="chat stream failed") from exc

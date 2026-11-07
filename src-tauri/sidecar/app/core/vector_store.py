"""Small, local SQLite vector store used by the sidecar.

Embeddings are computed by the bundled sentence-transformer model. SQLite
stores document chunks and normalized float vectors; search uses cosine
similarity without exposing a separate vector database network service.
"""

from __future__ import annotations

import heapq
import os
import sqlite3
from pathlib import Path

import numpy as np


class LocalVectorStore:
    def __init__(self, database_path: Path) -> None:
        self.database_path = database_path
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=30)
        connection.execute("PRAGMA busy_timeout = 30000")
        return connection

    def _initialize(self) -> None:
        with self._connect() as connection:
            connection.execute("PRAGMA journal_mode = WAL")
            connection.execute(
                """CREATE TABLE IF NOT EXISTS chunks (
                    workspace_id TEXT NOT NULL,
                    chunk_id TEXT NOT NULL,
                    source TEXT NOT NULL,
                    chunk_number INTEGER NOT NULL,
                    document TEXT NOT NULL,
                    embedding BLOB NOT NULL,
                    PRIMARY KEY (workspace_id, chunk_id)
                )"""
            )
            connection.execute(
                "CREATE INDEX IF NOT EXISTS ix_chunks_workspace_source "
                "ON chunks (workspace_id, source)"
            )
        if os.name != "nt":
            self.database_path.chmod(0o600)

    def replace_sources(
        self,
        workspace_id: str,
        sources: set[str],
        records: list[tuple[str, str, int, str, bytes]],
    ) -> None:
        """Atomically replace all indexed chunks for the supplied sources."""
        with self._connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            for source in sources:
                connection.execute(
                    "DELETE FROM chunks WHERE workspace_id = ? AND source = ?",
                    (workspace_id, source),
                )
            connection.executemany(
                """INSERT INTO chunks
                   (workspace_id, chunk_id, source, chunk_number, document, embedding)
                   VALUES (?, ?, ?, ?, ?, ?)
                   ON CONFLICT(workspace_id, chunk_id) DO UPDATE SET
                     source = excluded.source,
                     chunk_number = excluded.chunk_number,
                     document = excluded.document,
                     embedding = excluded.embedding""",
                [
                    (workspace_id, chunk_id, source, chunk_number, document, embedding)
                    for chunk_id, source, chunk_number, document, embedding in records
                ],
            )

    def delete_workspace(self, workspace_id: str) -> None:
        with self._connect() as connection:
            connection.execute(
                "DELETE FROM chunks WHERE workspace_id = ?", (workspace_id,)
            )

    def search(
        self,
        workspace_id: str,
        query_embedding: list[float],
        top_k: int,
    ) -> list[dict]:
        """Return the most similar chunks with bounded result memory."""
        query = np.asarray(query_embedding, dtype=np.float32)
        limit = max(1, min(int(top_k), 100))
        heap: list[tuple[float, int, str, str]] = []
        sequence = 0
        with self._connect() as connection:
            cursor = connection.execute(
                "SELECT document, source, embedding FROM chunks WHERE workspace_id = ?",
                (workspace_id,),
            )
            for document, source, embedding in cursor:
                vector = np.frombuffer(embedding, dtype=np.float32)
                if vector.shape != query.shape:
                    continue
                score = float(np.dot(query, vector))
                item = (score, sequence, document, source)
                sequence += 1
                if len(heap) < limit:
                    heapq.heappush(heap, item)
                elif item > heap[0]:
                    heapq.heapreplace(heap, item)
        return [
            {"text": document, "source": source}
            for _, _, document, source in sorted(heap, reverse=True)
        ]

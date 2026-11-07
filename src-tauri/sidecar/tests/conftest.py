"""Hermetic test setup: temp vector store, fake embedding model, no network.

Tests must never download models (sentence-transformers) or
talk to a running Ollama — that made the suite slow and machine-dependent.
"""

import hashlib
from pathlib import Path

import pytest

from app.core import indexer


class _FakeMatrix(list):
    def tolist(self):
        return [list(row) for row in self]


class _FakeModel:
    """Deterministic bag-of-bytes embedding — no downloads, stable ordering."""

    DIM = 8

    def encode(self, texts, normalize_embeddings=True):
        rows = []
        for text in texts:
            digest = hashlib.md5(
                text.encode("utf-8", errors="ignore")
            ).digest()
            rows.append(
                [digest[i % len(digest)] / 255.0 for i in range(self.DIM)]
            )
        return _FakeMatrix(rows)


@pytest.fixture(autouse=True)
def hermetic_indexer(tmp_path):
    """Point the indexer at a fresh temp store and swap in the fake model."""
    store = tmp_path / "vector-store"
    store.mkdir(parents=True, exist_ok=True)
    indexer.DB_DIR = Path(store)
    indexer._store = None
    indexer._model = _FakeModel()
    yield
    indexer._store = None
    indexer._model = None

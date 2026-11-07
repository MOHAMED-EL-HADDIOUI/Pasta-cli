"""Document indexing with an embedded SQLite vector store."""

from __future__ import annotations

import os
import zipfile
from pathlib import Path

import numpy as np

from app.core.redaction import redact
from app.core.vector_store import LocalVectorStore

DB_DIR = Path.home() / ".pasta" / "data"
DB_DIR.mkdir(parents=True, exist_ok=True)
if os.name != "nt":
    DB_DIR.chmod(0o700)

MAX_FILE_BYTES = 5 * 1024 * 1024  # skip files larger than 5 MB
MAX_INDEX_FILES = 500
MAX_INDEX_BYTES = 100 * 1024 * 1024


class IndexLimitError(ValueError):
    """The requested manifest exceeds the bounded indexing budget."""


class SearchIndexError(RuntimeError):
    """The vector search failed instead of returning an empty result."""

EXCLUDED_DIR_NAMES = {
    "node_modules", ".git", ".venv", "venv", "dist", "build", "target",
    "__pycache__", ".next", ".cache", ".idea", ".vscode", ".turbo",
    "coverage", ".pytest_cache", ".mypy_cache", ".ruff_cache",
    # Credential stores — indexing these would copy live secrets into
    # the vector store and from there into the model prompt.
    ".ssh", ".gnupg", ".aws", ".kube", ".docker", ".azure", ".gcloud",
    ".config", ".password-store", "keyrings",
}

# Well-known secret files that are not themselves hidden.
SECRET_FILE_NAMES = {
    "credentials", "hosts.yml", "known_hosts", "id_rsa", "id_ed25519",
    ".netrc", ".npmrc", ".pypirc", ".git-credentials", "secrets.json",
    "application_default_credentials.json", "service-account.json",
    "keystore.jks", "truststore.jks", "credentials.json",
}

# File extensions that only ever carry key material.
SECRET_FILE_SUFFIXES = {
    ".pem", ".key", ".p12", ".pfx", ".crt", ".cer", ".der", ".jks",
    ".keystore", ".kdbx", ".ppk", ".asc", ".gpg", ".env",
}

# XML parts of a .docx that declare a DTD or entities are never legitimate.
_ENTITY_MARKERS = (b"<!DOCTYPE", b"<!ENTITY")


def _is_indexable(path: Path) -> bool:
    """Reject hidden paths, credential directories and known secret files.

    A hidden component ANYWHERE in the path disqualifies the file: the
    old check only looked at the file's own name, so
    ~/.config/gh/hosts.yml was indexed even though the .env in the same
    tree was not.
    """
    for part in path.parts:
        if part in EXCLUDED_DIR_NAMES:
            return False
        if part.startswith("."):
            return False
    if path.name in SECRET_FILE_NAMES:
        return False
    if path.suffix.lower() in SECRET_FILE_SUFFIXES:
        return False
    return True


def _docx_is_safe(path: Path) -> bool:
    """Reject DOCX XML with DTD/entities, including declarations after padding."""
    try:
        with zipfile.ZipFile(path) as zf:
            for info in zf.infolist():
                if not info.filename.lower().endswith(".xml"):
                    continue
                if info.file_size > MAX_FILE_BYTES:
                    return False
                tail = b""
                total = 0
                with zf.open(info) as handle:
                    while chunk := handle.read(65536):
                        total += len(chunk)
                        if total > MAX_FILE_BYTES:
                            return False
                        content = tail + chunk
                        if any(marker in content for marker in _ENTITY_MARKERS):
                            return False
                        tail = content[-16:]
        return True
    except (zipfile.BadZipFile, OSError, RuntimeError):
        return False

_store = None
_model = None


def _get_store() -> LocalVectorStore:
    global _store
    if _store is None:
        _store = LocalVectorStore(DB_DIR / "vectors.sqlite3")
    return _store


def _get_model():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer

        # Pinned commit: the embedding model must never silently change,
        # or query/index vector spaces would stop matching.
        bundled_model = os.getenv("PASTA_EMBEDDING_MODEL_PATH")
        if bundled_model and Path(bundled_model).is_dir():
            _model = SentenceTransformer(bundled_model, local_files_only=True)
        else:
            _model = SentenceTransformer(
                "all-MiniLM-L6-v2",
                revision="1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
            )
    return _model


def _read_file(path: Path) -> str | None:
    suffix = path.suffix.lower()
    try:
        if suffix == ".pdf":
            from pdfminer.high_level import extract_text
            return extract_text(str(path)) or ""
        if suffix in {".docx", ".doc"}:
            if suffix == ".docx" and not _docx_is_safe(path):
                return None
            import docx
            doc = docx.Document(str(path))
            return "\n".join(p.text for p in doc.paragraphs if p.text)
        if suffix in {".csv", ".tsv"}:
            import csv
            delimiter = "\t" if suffix == ".tsv" else ","
            with path.open("r", encoding="utf-8", errors="ignore") as f:
                reader = csv.reader(f, delimiter=delimiter)
                return "\n".join(" | ".join(row) for row in reader if any(row))
        if suffix in {".txt", ".md", ".py", ".ts", ".tsx", ".js", ".jsx", ".json", ".html", ".css", ".log", ".yaml", ".yml", ".toml", ".ini"}:
            return path.read_text(encoding="utf-8", errors="ignore")
    except Exception:  # noqa: BLE001
        return None
    return None


def _chunk(text: str, size: int = 800, overlap: int = 100) -> list[str]:
    """Recursively split text by natural structural boundaries (paragraphs, sentences, words)."""
    text = text.strip()
    if not text:
        return []

    if len(text) <= size:
        return [text]

    separators = ["\n\n", "\n", ". ", "? ", "! ", "; ", " "]

    def _split_text(content: str, seps: list[str]) -> list[str]:
        if not seps or len(content) <= size:
            if len(content) <= size:
                return [content] if content else []
            sub_chunks: list[str] = []
            s = 0
            while s < len(content):
                e = min(s + size, len(content))
                sub_chunks.append(content[s:e])
                if e >= len(content):
                    break
                s = max(e - overlap, s + 1)
            return sub_chunks

        sep = seps[0]
        remaining_seps = seps[1:]
        splits = content.split(sep)

        chunks: list[str] = []
        current = ""

        for part in splits:
            if not part:
                continue
            test_chunk = f"{current}{sep}{part}" if current else part
            if len(test_chunk) <= size:
                current = test_chunk
            else:
                if current:
                    chunks.append(current)
                if len(part) > size:
                    deeper = _split_text(part, remaining_seps)
                    chunks.extend(deeper)
                    current = ""
                else:
                    current = part

        if current:
            chunks.append(current)

        return chunks

    raw_chunks = _split_text(text, separators)

    if not overlap or len(raw_chunks) <= 1:
        return raw_chunks

    final_chunks: list[str] = []
    for i, chunk in enumerate(raw_chunks):
        if i == 0 or len(chunk) >= size:
            final_chunks.append(chunk)
        else:
            prev = raw_chunks[i - 1]
            overlap_prefix = prev[-overlap:] if len(prev) > overlap else prev
            merged = f"{overlap_prefix} {chunk}".strip()
            final_chunks.append(merged if len(merged) <= size + overlap else chunk)

    return final_chunks


def index_paths(workspace_id: str, paths: list[str]) -> int:
    """Index files under the given paths for a workspace.

    Re-indexing the same path replaces previously stored chunks for the
    files under it (upsert + stale-chunk cleanup), so edited files never
    duplicate or collide on deterministic ids.
    """
    if len(paths) > MAX_INDEX_FILES:
        raise IndexLimitError(f"manifest exceeds the {MAX_INDEX_FILES}-file limit")

    documents: list[str] = []
    sources: set[str] = set()
    records: list[tuple[str, int, str]] = []
    total_bytes = 0

    for base in paths:
        root = Path(base)
        files: list[Path] = []
        if root.is_file():
            if _is_indexable(root):
                files = [root]
        elif root.is_dir():
            for p in root.rglob("*"):
                if not p.is_file():
                    continue
                if not _is_indexable(p):
                    continue
                files.append(p)

        for file_path in files:
            # Clear old chunks even when the file is now empty, unreadable, or
            # over the size limit; otherwise removed content stays searchable.
            source = str(file_path)
            sources.add(source)
            try:
                file_size = file_path.stat().st_size
                if file_size > MAX_FILE_BYTES:
                    continue
                total_bytes += file_size
                if total_bytes > MAX_INDEX_BYTES:
                    raise IndexLimitError(
                        f"manifest exceeds the {MAX_INDEX_BYTES // (1024 * 1024)} MiB indexing limit"
                    )
            except OSError:
                continue
            text = _read_file(file_path)
            if not text:
                continue
            text = redact(text)
            if not text:
                continue
            for chunk_number, chunk in enumerate(_chunk(text)):
                documents.append(chunk)
                records.append((f"{file_path}:{chunk_number}", chunk_number, source))

    # Generate vectors before the transaction so an embedding failure leaves
    # the previous index intact. SQLite commits the replacement atomically.
    batch_size = 64
    encoded_records: list[tuple[str, int, str, bytes]] = []
    for start in range(0, len(documents), batch_size):
        batch = documents[start : start + batch_size]
        vectors = _get_model().encode(batch, normalize_embeddings=True).tolist()
        for offset, vector in enumerate(vectors):
            chunk_id, chunk_number, source = records[start + offset]
            encoded_records.append(
                (
                    chunk_id,
                    source,
                    chunk_number,
                    documents[start + offset],
                    np.asarray(vector, dtype=np.float32).tobytes(),
                )
            )

    _get_store().replace_sources(workspace_id, sources, encoded_records)
    return len(documents)


def delete_workspace_index(workspace_id: str) -> None:
    """Remove a workspace's local vectors and document chunks."""
    _get_store().delete_workspace(workspace_id)


def search_index(workspace_id: str, query: str, top_k: int = 5) -> list[dict]:
    try:
        query_embedding = np.asarray(
            _get_model().encode([query], normalize_embeddings=True)[0],
            dtype=np.float32,
        ).tolist()
        return _get_store().search(workspace_id, query_embedding, top_k)
    except Exception as exc:  # noqa: BLE001
        raise SearchIndexError("vector search is unavailable") from exc

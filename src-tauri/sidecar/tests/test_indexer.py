"""Tests for the local RAG indexer (chunking, file reading, search)."""

import hashlib
import os
import tempfile
from pathlib import Path

from app.core.indexer import _chunk, index_paths, search_index


def test_chunk_splits_long_text():
    text = "word " * 2000
    chunks = _chunk(text, size=800, overlap=100)
    assert len(chunks) > 1
    # Each chunk (except the last) should be roughly the chunk size.
    for c in chunks[:-1]:
        assert len(c) <= 800 + 100


def test_chunk_empty_text():
    assert _chunk("") == []


def test_index_and_search_roundtrip(tmp_path):
    # Create a temp file with known content.
    f = tmp_path / "client.txt"
    f.write_text("Acme Corp scope: deliver a website by October 31. Budget $5000.")

    count = index_paths("ws-test-1", [str(f)])
    assert count >= 1

    results = search_index("ws-test-1", "budget", top_k=3)
    assert len(results) >= 1
    assert any("$5000" in r["text"] for r in results)
    assert all("source" in r for r in results)


def test_chunk_preserves_sentence_boundaries():
    text = (
        "Paragraph one has important contract details. It specifies Net 30 terms.\n\n"
        "Paragraph two discusses deliverables. Deliverable A is due next week."
    )
    chunks = _chunk(text, size=100, overlap=20)
    assert len(chunks) >= 2
    # Verify that sentences or paragraphs were not split arbitrarily
    assert any("Paragraph one" in c for c in chunks)
    assert any("Paragraph two" in c for c in chunks)


def test_read_csv_file(tmp_path):
    from app.core.indexer import _read_file
    csv_file = tmp_path / "invoices.csv"
    csv_file.write_text("Item,Quantity,Rate\nConsulting,10,150\nDevelopment,20,120")
    content = _read_file(csv_file)
    assert content is not None
    assert "Consulting | 10 | 150" in content
    assert "Development | 20 | 120" in content


def test_reindex_replaces_stale_chunks(tmp_path):
    """Re-indexing an edited file must not raise DuplicateIDError or keep stale text."""
    f = tmp_path / "scope.txt"
    f.write_text("Original scope statement for the engagement.")
    assert index_paths("ws-reindex", [str(f)]) >= 1

    f.write_text("Revised scope statement with brand new terms.")
    # Deterministic chunk ids remain safe across repeated atomic replacements.
    assert index_paths("ws-reindex", [str(f)]) >= 1

    texts = [r["text"] for r in search_index("ws-reindex", "scope", top_k=10)]
    assert any("Revised" in t for t in texts)
    assert not any("Original scope" in t for t in texts)


def test_reindex_empty_file_removes_old_chunks(tmp_path):
    f = tmp_path / "removed-content.txt"
    f.write_text("The confidential launch code is ORBIT-731.")
    assert index_paths("ws-empty-file", [str(f)]) >= 1
    assert search_index("ws-empty-file", "confidential launch code", top_k=5)

    f.write_text("")
    assert index_paths("ws-empty-file", [str(f)]) == 0
    assert search_index("ws-empty-file", "confidential launch code", top_k=5) == []


def test_index_enforces_total_byte_budget(tmp_path, monkeypatch):
    import pytest
    from app.core import indexer
    from app.core.indexer import IndexLimitError

    first = tmp_path / "one.txt"
    second = tmp_path / "two.txt"
    first.write_text("first")
    second.write_text("second")
    monkeypatch.setattr(indexer, "MAX_INDEX_BYTES", 8)

    with pytest.raises(IndexLimitError):
        index_paths("ws-byte-limit", [str(first), str(second)])


def test_index_excludes_junk_files(tmp_path):
    (tmp_path / "node_modules").mkdir()
    (tmp_path / "node_modules" / "dep.js").write_text("skipped dependency code")
    (tmp_path / ".env").write_text("SECRET_KEY=skipped")
    (tmp_path / ".secret").write_text("dotfile content")
    (tmp_path / "keep.txt").write_text("keep this client content")

    count = index_paths("ws-excl", [str(tmp_path)])
    assert count >= 1

    results = search_index("ws-excl", "content", top_k=10)
    sources = {r["source"] for r in results}
    assert sources, "expected the kept file to be searchable"
    assert all("node_modules" not in s for s in sources)
    assert all(not s.endswith(".env") for s in sources)
    assert all(not s.endswith(".secret") for s in sources)
    assert any(s.endswith("keep.txt") for s in sources)


def test_index_skips_oversized_files(tmp_path):
    big = tmp_path / "huge.txt"
    big.write_bytes(b"x" * (5 * 1024 * 1024 + 2))
    small = tmp_path / "small.txt"
    small.write_text("small but useful content")

    count = index_paths("ws-size", [str(tmp_path)])
    results = search_index("ws-size", "content", top_k=10)
    sources = {r["source"] for r in results}
    assert count >= 1
    assert all("huge.txt" not in s for s in sources)
    assert any("small.txt" in s for s in sources)


def test_hidden_directory_contents_are_not_indexed(tmp_path):
    """A hidden component ANYWHERE in the path disqualifies the file.

    ~/.config/gh/hosts.yml (a live GitHub OAuth token) used to be
    indexed even though dotfiles were skipped, because the old check
    only looked at the file's own name.
    """
    gh = tmp_path / ".config" / "gh"
    gh.mkdir(parents=True)
    (gh / "hosts.yml").write_text("oauth_token: ghp_" + "A" * 36)
    (tmp_path / "keep.txt").write_text("keep this client content")

    index_paths("ws-hidden", [str(tmp_path)])

    results = search_index("ws-hidden", "content", top_k=10)
    sources = {r["source"] for r in results}
    assert sources, "expected the kept file to be searchable"
    assert all(".config" not in s for s in sources)
    assert all("hosts.yml" not in s for s in sources)
    assert any(s.endswith("keep.txt") for s in sources)


def test_secret_file_names_are_not_indexed(tmp_path):
    """Well-known secret file names are skipped even in plain directories."""
    # pasta:allow-secret
    (tmp_path / "credentials.json").write_text('{"client_secret": "abcdefghij"}')
    (tmp_path / "secrets.json").write_text('{"password": "hunter2hunter2"}')
    (tmp_path / "notes.txt").write_text("ordinary consulting notes")

    index_paths("ws-secretnames", [str(tmp_path)])

    results = search_index("ws-secretnames", "notes", top_k=10)
    sources = {r["source"] for r in results}
    assert any(s.endswith("notes.txt") for s in sources)
    assert all(not s.endswith("credentials.json") for s in sources)
    assert all(not s.endswith("secrets.json") for s in sources)


def test_explicit_secret_file_is_not_indexed(tmp_path):
    """The single-file branch applies the same checks as the directory walk."""
    # pasta:allow-secret
    secret = tmp_path / "credentials.json"
    secret.write_text('{"client_secret": "abcdefghij"}')

    assert index_paths("ws-explicit-secret", [str(secret)]) == 0


def test_credential_text_is_redacted(tmp_path):
    """Credential-shaped strings are replaced before the text is stored."""
    token = "ghp_" + "A" * 36
    f = tmp_path / "notes.txt"
    f.write_text(f"Deploy the site with {token} and keep it out of the log.\n")

    index_paths("ws-redact", [str(tmp_path)])

    results = search_index("ws-redact", "Deploy", top_k=10)
    assert results, "expected the file to still be indexed"
    text = results[0]["text"]
    assert token not in text
    assert "[REDACTED]" in text
    assert "Deploy" in text


def test_private_key_block_is_redacted(tmp_path):
    """A PEM private key must never reach the vector store."""
    # pasta:allow-secret
    key = (
        "-----BEGIN RSA PRIVATE KEY-----\n"
        "MIIEowIBAAKCAQEA0Z3VS5JJcds3xfn/ygWyF0qJg8Zq5t\n"
        "-----END RSA PRIVATE KEY-----\n"
    )
    f = tmp_path / "notes.txt"
    f.write_text("Key material follows.\n" + key + "trailing prose.\n")

    index_paths("ws-redact-key", [str(tmp_path)])

    results = search_index("ws-redact-key", "prose", top_k=10)
    assert results
    text = results[0]["text"]
    assert "BEGIN RSA PRIVATE KEY" not in text
    assert "[REDACTED]" in text


def test_json_secret_field_is_redacted(tmp_path):
    """Refresh tokens in JSON config files are redacted, not indexed verbatim."""
    # pasta:allow-secret
    f = tmp_path / "config.json"
    f.write_text('{"refresh_token": "1//0abcdefghijklmnop"}')

    index_paths("ws-redact-json", [str(tmp_path)])

    results = search_index("ws-redact-json", "refresh", top_k=10)
    assert results
    text = results[0]["text"]
    assert "1//0abcdefghijklmnop" not in text
    assert "[REDACTED]" in text


def test_docx_with_entity_declaration_is_rejected(tmp_path):
    """A .docx whose XML parts declare a DTD/entities is refused (XXE)."""
    import zipfile

    evil = tmp_path / "evil.docx"
    with zipfile.ZipFile(evil, "w") as zf:
        zf.writestr(
            "[Content_Types].xml",
            '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/'
            'package/2006/content-types"/>',
        )
        zf.writestr(
            "word/document.xml",
            '<?xml version="1.0"?>\n'
            '<!DOCTYPE document [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>\n'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/'
            'wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>&xxe;</w:t>'
            "</w:r></w:p></w:body></w:document>",
        )

    from app.core.indexer import _docx_is_safe

    assert _docx_is_safe(evil) is False
    assert index_paths("ws-xxe", [str(evil)]) == 0


def test_docx_entity_declaration_after_padding_is_rejected(tmp_path):
    """DTD detection scans the complete bounded XML part, not only its prefix."""
    import zipfile

    malicious = tmp_path / "padded-evil.docx"
    with zipfile.ZipFile(malicious, "w") as zf:
        zf.writestr(
            "word/document.xml",
            '<?xml version="1.0"?>\n<!--' + ("x" * 70_000) + '-->\n'
            '<!DOCTYPE document [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>'
            '<document>&xxe;</document>',
        )

    from app.core.indexer import _docx_is_safe

    assert _docx_is_safe(malicious) is False


def test_plain_docx_passes_the_safety_check(tmp_path):
    """A normal .docx (no DTD) is not blocked by the entity check."""
    import zipfile

    docx_file = tmp_path / "notes.docx"
    with zipfile.ZipFile(docx_file, "w") as zf:
        zf.writestr(
            "word/document.xml",
            '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/'
            'wordprocessingml/2006/main"><w:body/></w:document>',
        )

    from app.core.indexer import _docx_is_safe

    assert _docx_is_safe(docx_file) is True


def test_workspace_ids_differing_only_by_case_are_isolated(tmp_path):
    """SQLite workspace keys preserve case-sensitive workspace identity."""
    first = tmp_path / "first.txt"
    second = tmp_path / "second.txt"
    first.write_text("Acme workspace has the red secret marker.")
    second.write_text("acme workspace has the blue secret marker.")

    index_paths("Acme", [str(first)])
    index_paths("acme", [str(second)])

    upper = search_index("Acme", "red marker", top_k=5)
    lower = search_index("acme", "blue marker", top_k=5)
    assert upper and all("red" in item["text"] for item in upper)
    assert lower and all("blue" in item["text"] for item in lower)

def test_history_file_name_distinguishes_ids_differing_only_by_case():
    """Ids that differ only by case must not share a history file."""
    from app.core import history

    assert history._safe_name("Acme") != history._safe_name("acme")
    assert history._safe_name("Acme") == (
        "acme_" + hashlib.sha256(b"Acme").hexdigest()[:12]
    )


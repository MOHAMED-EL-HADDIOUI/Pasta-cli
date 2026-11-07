"""The egress filter: one implementation, applied at every boundary.

The sidecar must not let a credential-shaped string leave the machine —
not into a prompt, not into a citation, not into an answer, and not into
the transcript on disk.
"""

from app.core.redaction import (
    REDACTED,
    StreamingRedactor,
    redact,
    redact_chunks,
    redact_payload,
)


def test_github_token_is_redacted():
    token = "ghp_" + "A" * 36
    assert token not in redact(f"deploy with {token} now")
    assert REDACTED in redact(f"deploy with {token} now")


def test_aws_access_key_is_redacted():
    # pasta:allow-secret
    assert "AKIAIOSFODNN7EXAMPLE" not in redact("key AKIAIOSFODNN7EXAMPLE here")


def test_openai_style_key_is_redacted():
    key = "sk-" + "a" * 32
    assert key not in redact(f"OPENAI_API_KEY={key}")


def test_json_web_token_is_redacted():
    # pasta:allow-secret
    jwt = (
        "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0"
        ".dBjftJeZ4CVPmB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    )
    assert jwt not in redact(f"authorization: {jwt}")


def test_private_key_block_is_redacted():
    # pasta:allow-secret
    key = (
        "-----BEGIN RSA PRIVATE KEY-----\n"
        "MIIEowIBAAKCAQEA0Z3VS5JJcds3xfn/ygWyF0qJg8Zq5t\n"
        "-----END RSA PRIVATE KEY-----\n"
    )
    out = redact(f"material:\n{key}")
    assert "BEGIN RSA PRIVATE KEY" not in out
    assert "MIIEowIBAAKCAQEA" not in out
    assert REDACTED in out


def test_unterminated_private_key_is_redacted():
    """A truncated key block is still key material."""
    # pasta:allow-secret
    out = redact("-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA")
    assert "BEGIN OPENSSH PRIVATE KEY" not in out
    assert REDACTED in out


def test_json_secret_field_is_redacted():
    # pasta:allow-secret
    out = redact('{"client_secret": "abcdefghijklmnop"}')
    assert "abcdefghijklmnop" not in out
    assert REDACTED in out


def test_streaming_redaction_holds_split_credentials_and_releases_safe_text():
    token = "ghp_" + "A" * 36
    redactor = StreamingRedactor()
    output = []
    output.append(redactor.feed("Ordinary answer text is visible immediately. " * 2))
    for part in (token[:5], token[5:19], token[19:]):
        output.append(redactor.feed(part))
    output.append(redactor.feed(" after the token."))
    output.append(redactor.feed("", final=True))

    combined = "".join(output)
    assert "Ordinary answer text" in output[0]
    assert token not in combined
    assert REDACTED in combined
    assert combined.endswith(" after the token.")


def test_streaming_redaction_holds_split_json_secret_values():
    redactor = StreamingRedactor()
    parts = [
        redactor.feed('{"client_secret": "long-secret-'),
        redactor.feed('value"} and ordinary text'),
        redactor.feed("", final=True),
    ]
    combined = "".join(parts)

    assert "long-secret-value" not in combined
    assert REDACTED in combined


def test_streaming_redaction_holds_sensitive_key_with_split_whitespace_prefix():
    redactor = StreamingRedactor()
    prefix = '{"refresh_token"' + (" " * 64)
    parts = [redactor.feed(prefix), redactor.feed(': "sensitive-value"}')]
    parts.append(redactor.feed("", final=True))
    combined = "".join(parts)

    assert "sensitive-value" not in combined
    assert REDACTED in combined


def test_ordinary_text_is_untouched():
    text = "Invoice #42 for Acme Corp totals 1500 EUR, due Net 30."
    assert redact(text) == text


def test_redact_chunks_copies_without_mutating_the_input():
    token = "ghp_" + "B" * 36
    chunks = [{"text": f"token {token}", "source": "notes.md"}]
    out = redact_chunks(chunks)
    assert token not in out[0]["text"]
    assert token in chunks[0]["text"], "the caller's chunk must not be mutated"
    assert out[0]["source"] == "notes.md"


def test_redact_payload_walks_nested_structures():
    token = "ghp_" + "C" * 36
    payload = {"answer": f"see {token}", "citations": [{"snippet": token}]}
    out = redact_payload(payload)
    assert token not in out["answer"]
    assert token not in out["citations"][0]["snippet"]

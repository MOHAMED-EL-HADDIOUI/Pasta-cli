"""TOTP generation, verification, and encrypted secret handling."""

import base64
import hashlib
import hmac
import json
import secrets
import struct
import time
from urllib.parse import quote

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

_STEP_SECONDS = 30
_DIGITS = 6
_WINDOW = 1


def _fernet() -> Fernet:
    try:
        key = settings.mfa_encryption_key.encode("ascii")
        return Fernet(key)
    except (UnicodeEncodeError, ValueError, TypeError) as exc:
        raise RuntimeError("MFA_ENCRYPTION_KEY must be a valid Fernet key.") from exc


def validate_encryption_key() -> None:
    """Fail at startup when the configured MFA key is malformed."""
    _fernet()


def generate_secret() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def encrypt_secret(secret: str) -> str:
    return _fernet().encrypt(secret.encode("ascii")).decode("ascii")


def decrypt_secret(ciphertext: str) -> str:
    try:
        return _fernet().decrypt(ciphertext.encode("ascii")).decode("ascii")
    except (InvalidToken, UnicodeDecodeError, ValueError) as exc:
        raise RuntimeError("Stored MFA secret cannot be decrypted.") from exc


def _totp(secret: str, counter: int) -> str:
    key = base64.b32decode(secret + "=" * ((8 - len(secret) % 8) % 8))
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    value = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(value % (10**_DIGITS)).zfill(_DIGITS)


def verify_totp(secret: str, code: str, *, now: float | None = None, after_counter: int | None = None) -> int | None:
    if len(code) != _DIGITS or not code.isascii() or not code.isdigit():
        return None
    current = int((time.time() if now is None else now) // _STEP_SECONDS)
    for counter in range(current - _WINDOW, current + _WINDOW + 1):
        if counter >= 0 and (after_counter is None or counter > after_counter):
            if hmac.compare_digest(_totp(secret, counter), code):
                return counter
    return None


def provisioning_uri(secret: str, email: str) -> str:
    label = quote(f"Pasta:{email}", safe="")
    issuer = quote("Pasta", safe="")
    return f"otpauth://totp/{label}?secret={secret}&issuer={issuer}&algorithm=SHA1&digits=6&period=30"


def generate_recovery_codes() -> list[str]:
    return [secrets.token_hex(6).upper() for _ in range(10)]


def hash_recovery_code(code: str) -> str:
    normalized = code.replace("-", "").strip().upper().encode("ascii", errors="ignore")
    return hmac.new(settings.jwt_secret.encode("utf-8"), b"pasta-mfa-recovery:" + normalized, hashlib.sha256).hexdigest()


def serialize_recovery_hashes(hashes: list[str]) -> str:
    return json.dumps(hashes, separators=(",", ":"))


def consume_recovery_code(serialized_hashes: str | None, code: str) -> str | None:
    if not serialized_hashes:
        return None
    try:
        hashes = json.loads(serialized_hashes)
    except (TypeError, json.JSONDecodeError):
        return None
    candidate = hash_recovery_code(code)
    for index, value in enumerate(hashes):
        if isinstance(value, str) and hmac.compare_digest(candidate, value):
            del hashes[index]
            return serialize_recovery_hashes(hashes)
    return None

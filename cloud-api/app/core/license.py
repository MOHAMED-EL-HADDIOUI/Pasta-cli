"""License key generation and validation."""

import secrets


def generate_license_key() -> str:
    """Generate a 32-char hex license key."""
    return secrets.token_hex(16)


def validate_license_key(key: str) -> bool:
    """Basic format check; real validation happens against the DB."""
    return bool(key) and len(key) == 32 and all(c in "0123456789abcdef" for c in key)

"""Remote PostgreSQL connections must not silently fall back to plaintext."""
import pytest

from app.core.database import secure_database_url


def test_remote_postgresql_defaults_to_encrypted_transport():
    url = secure_database_url("postgresql://pasta_app@db.example.net:5432/pasta")

    assert url.query["sslmode"] == "verify-full"


@pytest.mark.parametrize("sslmode", ["disable", "allow", "prefer", "require"])
def test_remote_postgresql_rejects_unverified_tls_modes(sslmode):
    with pytest.raises(RuntimeError, match="verify the server certificate"):
        secure_database_url(
            f"postgresql://pasta_app@db.example.net:5432/pasta?sslmode={sslmode}"
        )


def test_remote_postgresql_preserves_certificate_verification():
    url = secure_database_url(
        "postgresql://pasta_app@db.example.net:5432/pasta?sslmode=verify-full"
    )

    assert url.query["sslmode"] == "verify-full"


def test_loopback_postgresql_remains_usable_for_local_development():
    url = secure_database_url("postgresql://pasta_app@localhost:5432/pasta")

    assert "sslmode" not in url.query

"""Pytest configuration: file-based SQLite override for the cloud API DB."""

import os
import tempfile

# Force SQLite file-based (shared across threads) and a test JWT secret before importing the app.
tmpdb = tempfile.NamedTemporaryFile(delete=False, suffix=".db")
tmpdb.close()
os.environ["DATABASE_URL"] = f"sqlite:///{tmpdb.name}"
os.environ["PASTA_ENV"] = "test"
os.environ["ALLOWED_REDIRECT_HOSTS"] = "pasta.app,app.pasta.app,localhost,127.0.0.1"
os.environ["JWT_SECRET"] = "test-secret-do-not-use-in-production"
os.environ["MFA_ENCRYPTION_KEY"] = "MDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDA="

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.core.database import engine, SessionLocal, Base  # noqa: E402


@pytest.fixture(autouse=True)
def create_schema():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture(autouse=True)
def clear_auth_rate_limits(create_schema):
    """Clear shared database rate-limit events between tests."""
    from app.core.database import SessionLocal
    from app.models.auth_rate_limit import AuthRateLimitEvent

    db = SessionLocal()
    try:
        db.query(AuthRateLimitEvent).delete()
        db.commit()
    finally:
        db.close()


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

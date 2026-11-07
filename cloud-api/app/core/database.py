"""Database session setup."""

from sqlalchemy import create_engine
from sqlalchemy.engine import URL, make_url
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

from app.core.config import settings

if not settings.database_url:
    raise RuntimeError(
        "DATABASE_URL is not set. Copy .env.example to .env and configure "
        "it (generate the Postgres password for docker-compose with: "
        "openssl rand -hex 24)."
    )


def secure_database_url(value: str) -> URL:
    """Require verified TLS for remote PostgreSQL connections.

    Loopback PostgreSQL is used for local development; remote connections
    verify the server certificate and hostname by default. Configure
    sslrootcert for private database certificate authorities.
    """
    url = make_url(value)
    if not url.drivername.startswith("postgresql"):
        return url
    host = (url.host or "").strip("[]").lower()
    if host in {"", "localhost", "127.0.0.1", "::1"}:
        return url
    sslmode = str(url.query.get("sslmode", "")).lower()
    if sslmode in {"disable", "allow", "prefer", "require"}:
        raise RuntimeError(
            "Remote PostgreSQL connections must verify the server certificate."
        )
    if not sslmode:
        return url.set(query={**url.query, "sslmode": "verify-full"})
    return url


engine = create_engine(secure_database_url(settings.database_url), pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Create all tables defined on the SQLAlchemy Base metadata."""
    Base.metadata.create_all(bind=engine)

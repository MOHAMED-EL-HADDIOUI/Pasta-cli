"""Application configuration from environment variables."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Safe by default: production must opt into development-only redirects/origins.
    pasta_env: str = "production"
    # No default DB credentials in source: configure DATABASE_URL via .env
    # or the environment (database.py fails fast when it is missing).
    database_url: str = ""
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    jwt_secret: str = ""
    # Fernet key for encrypting TOTP seeds at rest; set separately from JWT_SECRET.
    mfa_encryption_key: str = ""
    jwt_algorithm: str = "HS256"
    # Token identity claims — keeps tokens bound to this service (F-7).
    jwt_issuer: str = "pasta-cloud"
    jwt_audience: str = "pasta-desktop"
    jwt_kid: str = "pasta-1"
    # Short-lived access tokens; bump user.token_version to revoke outstanding ones.
    access_token_ttl_minutes: int = 60
    allowed_origins: str = "tauri://localhost,http://tauri.localhost,https://pasta.app"
    # Hosts that Stripe may redirect to after checkout. Without this
    # allowlist, success_url/cancel_url would be an open redirect.
    allowed_redirect_hosts: str = "pasta.app,app.pasta.app"

    class Config:
        env_file = ".env"


settings = Settings()

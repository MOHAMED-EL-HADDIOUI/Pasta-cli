"""Entry point to run the cloud API directly."""

import os

import uvicorn

if __name__ == "__main__":
    # Loopback by default: the cloud API holds Postgres credentials, Stripe
    # secrets and user accounts. Set PASTA_HOST only when the service is
    # deliberately exposed (e.g. behind a TLS-terminating reverse proxy).
    uvicorn.run(
        "app.main:app",
        host=os.getenv("PASTA_HOST", "127.0.0.1"),
        port=8001,
        reload=False,
    )

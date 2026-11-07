"""Entry point to run the RAG sidecar directly."""

import os
import uvicorn

if __name__ == "__main__":
    port = int(os.getenv("PASTA_SIDECAR_PORT", os.getenv("PORT", "8000")))
    uvicorn.run("app.main:app", host="127.0.0.1", port=port, reload=False)

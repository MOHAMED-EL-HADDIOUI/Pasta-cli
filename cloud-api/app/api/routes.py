"""Cloud API routes."""

from fastapi import APIRouter

from app.api import auth, subscriptions, workspaces

router = APIRouter()

router.include_router(auth.router)
router.include_router(subscriptions.router)
router.include_router(workspaces.router)


@router.get("/health")
def health():
    return {"status": "ok"}

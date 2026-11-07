"""Workspace synchronization and management endpoints."""

import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import Plan, User, Workspace
from app.schemas.workspace import (
    WorkspaceCreate,
    WorkspaceOut,
    WorkspaceSyncRequest,
    WorkspaceSyncResponse,
)

router = APIRouter(prefix="/workspaces", tags=["workspaces"])

# Free tier: max 2 cloud-synced workspaces; Pro tier unlimited.
FREE_PLAN_MAX_WORKSPACES = 2

_FREE_PLAN_LIMIT_DETAIL = (
    "Free plan supports up to 2 cloud-synced workspaces. "
    "Upgrade to Pro for unlimited sync."
)


def _enforce_plan_limit(db: Session, current_user: User, new_count: int) -> None:
    """Server-side plan gating based on persisted state (not request size).

    Counting rows in the DB makes the limit impossible to dodge by splitting
    the sync payload across requests.
    """
    if current_user.plan == Plan.pro or new_count <= 0:
        return
    existing_count = (
        db.query(Workspace).filter(Workspace.owner_id == current_user.id).count()
    )
    if existing_count + new_count > FREE_PLAN_MAX_WORKSPACES:
        raise HTTPException(status_code=403, detail=_FREE_PLAN_LIMIT_DETAIL)


@router.get("", response_model=list[WorkspaceOut])
def list_workspaces(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve all workspaces belonging to the authenticated user."""
    return db.query(Workspace).filter(Workspace.owner_id == current_user.id).all()


@router.post("", response_model=WorkspaceOut, status_code=201)
def create_workspace(
    payload: WorkspaceCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new workspace."""
    workspace_id = payload.id or str(uuid.uuid4())
    existing = (
        db.query(Workspace)
        .filter(
            Workspace.id == workspace_id,
            Workspace.owner_id == current_user.id,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="workspace already exists")

    _enforce_plan_limit(db, current_user, new_count=1)

    ws = Workspace(
        id=workspace_id,
        owner_id=current_user.id,
        name=payload.name,
    )
    db.add(ws)
    db.commit()
    db.refresh(ws)
    return ws


@router.post("/sync", response_model=WorkspaceSyncResponse)
def sync_workspaces(
    payload: WorkspaceSyncRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Synchronize workspaces from desktop client to cloud storage."""
    incoming_ids = [item.id for item in payload.workspaces if item.id]
    owner_rows = db.query(Workspace.id).filter(
        Workspace.owner_id == current_user.id,
        Workspace.id.in_(incoming_ids),
    ).all()
    owner_ids = {row[0] for row in owner_rows}
    # Workspace ids are scoped to their owner, so another tenant's id is
    # simply a different row — there is nothing to reject, and refusing
    # would turn this endpoint into an existence oracle for other tenants.

    new_count = sum(
        1
        for item in payload.workspaces
        if not item.id or item.id not in owner_ids
    )
    _enforce_plan_limit(db, current_user, new_count=new_count)

    synced_workspaces: list[Workspace] = []
    for item in payload.workspaces:
        ws_id = item.id or str(uuid.uuid4())
        existing = (
            db.query(Workspace)
            .filter(Workspace.id == ws_id, Workspace.owner_id == current_user.id)
            .first()
        )
        if existing:
            existing.name = item.name
            existing.local_path = None
            synced_workspaces.append(existing)
        else:
            ws = Workspace(
                id=ws_id,
                owner_id=current_user.id,
                name=item.name,
            )
            db.add(ws)
            synced_workspaces.append(ws)

    db.commit()
    for ws in synced_workspaces:
        db.refresh(ws)

    return WorkspaceSyncResponse(
        synced=len(synced_workspaces),
        workspaces=synced_workspaces,
    )


@router.delete("/{workspace_id}")
def delete_workspace(
    workspace_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a workspace."""
    ws = (
        db.query(Workspace)
        .filter(Workspace.id == workspace_id, Workspace.owner_id == current_user.id)
        .first()
    )
    if not ws:
        raise HTTPException(status_code=404, detail="workspace not found")

    db.delete(ws)
    db.commit()
    return {"status": "deleted", "id": workspace_id}

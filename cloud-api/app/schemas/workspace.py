"""Workspace schemas."""

from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class WorkspaceBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)

    model_config = ConfigDict(extra="forbid")


class WorkspaceCreate(WorkspaceBase):
    # max_length matches the workspaces.id column width — a longer id would
    # be accepted by validation and then rejected by the database.
    id: str | None = Field(default=None, max_length=36, pattern=r"^[A-Za-z0-9_-]+$")


class WorkspaceOut(BaseModel):
    id: str
    owner_id: str
    name: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class WorkspaceSyncRequest(BaseModel):
    # Bounded so one request cannot drive unbounded write amplification
    # (a 5,000-item payload cost 4.5s of synchronous DB work).
    workspaces: list[WorkspaceCreate] = Field(max_length=100)


class WorkspaceSyncResponse(BaseModel):
    synced: int
    workspaces: list[WorkspaceOut]

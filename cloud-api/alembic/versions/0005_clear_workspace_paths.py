"""Clear machine-specific paths from cloud workspace records.

Revision ID: 0005_clear_workspace_paths
Revises: 0004_owner_scoped_workspaces
Create Date: 2026-10-27 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0005_clear_workspace_paths"
down_revision: Union[str, None] = "0004_owner_scoped_workspaces"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("UPDATE workspaces SET local_path = NULL")


def downgrade() -> None:
    # Cleared local filesystem paths cannot be restored.
    pass

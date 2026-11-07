"""widen users.email and scope workspace ids to their owner

Revision ID: 0004_owner_scoped_workspaces
Revises: 0003_stripe_events
Create Date: 2026-10-21 00:00:00.000000

Note: the downgrade restores a single-column primary key on
``workspaces.id``, which fails if two owners happen to hold the same
workspace id. Rename or delete the colliding rows before downgrading.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "0004_owner_scoped_workspaces"
down_revision: Union[str, None] = "0003_stripe_events"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # pydantic's EmailStr accepts up to 320 characters while the column
    # was 255, so a schema-valid address could be rejected by the database.
    with op.batch_alter_table("users") as batch_op:
        batch_op.alter_column(
            "email",
            existing_type=sa.String(length=255),
            type_=sa.String(length=320),
            existing_nullable=False,
        )

    # Workspace ids become owner-scoped. They used to be globally unique,
    # which let one tenant block another's id and turned the "already in
    # use" error into an existence oracle for other tenants.
    with op.batch_alter_table(
        "workspaces", naming_convention={"pk": "%(table_name)s_pkey"}
    ) as batch_op:
        batch_op.drop_constraint("workspaces_pkey", type_="primary")
        batch_op.create_primary_key("workspaces_pkey", ["id", "owner_id"])


def downgrade() -> None:
    with op.batch_alter_table(
        "workspaces", naming_convention={"pk": "%(table_name)s_pkey"}
    ) as batch_op:
        batch_op.drop_constraint("workspaces_pkey", type_="primary")
        batch_op.create_primary_key("workspaces_pkey", ["id"])
    with op.batch_alter_table("users") as batch_op:
        batch_op.alter_column(
            "email",
            existing_type=sa.String(length=320),
            type_=sa.String(length=255),
            existing_nullable=False,
        )

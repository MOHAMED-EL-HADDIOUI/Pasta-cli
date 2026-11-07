"""persist shared authentication rate-limit events

Revision ID: 0006_auth_rate_limits
Revises: 0005_clear_workspace_paths
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0006_auth_rate_limits"
down_revision: Union[str, None] = "0005_clear_workspace_paths"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "auth_rate_limit_events",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("scope", sa.String(length=24), nullable=False),
        sa.Column("key_digest", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_auth_rate_scope_key_time",
        "auth_rate_limit_events",
        ["scope", "key_digest", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_auth_rate_created_at",
        "auth_rate_limit_events",
        ["created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_auth_rate_created_at", table_name="auth_rate_limit_events")
    op.drop_index("ix_auth_rate_scope_key_time", table_name="auth_rate_limit_events")
    op.drop_table("auth_rate_limit_events")

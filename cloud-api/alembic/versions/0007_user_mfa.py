"""add encrypted TOTP and recovery-code fields to users

Revision ID: 0007_user_mfa
Revises: 0006_auth_rate_limits
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0007_user_mfa"
down_revision: Union[str, None] = "0006_auth_rate_limits"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("mfa_secret_ciphertext", sa.Text(), nullable=True))
    op.add_column(
        "users",
        sa.Column("mfa_enabled", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column(
        "users", sa.Column("mfa_pending_expires_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("users", sa.Column("mfa_last_counter", sa.Integer(), nullable=True))
    op.add_column("users", sa.Column("mfa_recovery_hashes", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "mfa_recovery_hashes")
    op.drop_column("users", "mfa_last_counter")
    op.drop_column("users", "mfa_pending_expires_at")
    op.drop_column("users", "mfa_enabled")
    op.drop_column("users", "mfa_secret_ciphertext")

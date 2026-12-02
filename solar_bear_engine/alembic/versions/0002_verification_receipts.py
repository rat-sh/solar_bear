"""Add verification_receipts table for immutable sandbox runs.

Revision ID: 0002_verification_receipts
Revises: 0001_initial_graph_schema
Create Date: 2026-12-02 22:02:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_verification_receipts"
down_revision: str | None = "0001_initial_graph_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "verification_receipts",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("receipt_id", sa.String(length=64), nullable=False),
        sa.Column("project_id", sa.String(length=128), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("command", sa.String(length=512), nullable=False),
        sa.Column("image", sa.String(length=256), nullable=False),
        sa.Column("network_mode", sa.String(length=32), nullable=False),
        sa.Column("workspace_hash", sa.String(length=64), nullable=False),
        sa.Column("file_hashes_json", sa.Text(), nullable=False),
        sa.Column("isolation_spec_json", sa.Text(), nullable=False),
        sa.Column("exit_code", sa.Integer(), nullable=True),
        sa.Column("stdout", sa.Text(), nullable=False),
        sa.Column("stderr", sa.Text(), nullable=False),
        sa.Column("duration_ms", sa.Integer(), nullable=True),
        sa.Column("timed_out", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_verification_receipts_receipt_id",
        "verification_receipts",
        ["receipt_id"],
        unique=True,
    )
    op.create_index(
        "ix_verification_receipts_project_id",
        "verification_receipts",
        ["project_id"],
    )
    op.create_index(
        "ix_verification_receipts_project_idempotency",
        "verification_receipts",
        ["project_id", "idempotency_key"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_verification_receipts_project_idempotency",
        table_name="verification_receipts",
    )
    op.drop_index("ix_verification_receipts_project_id", table_name="verification_receipts")
    op.drop_index("ix_verification_receipts_receipt_id", table_name="verification_receipts")
    op.drop_table("verification_receipts")

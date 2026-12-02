"""Initial graph intelligence schema.

Revision ID: 0001_initial_graph_schema
Revises:
Create Date: 2026-12-02 20:20:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001_initial_graph_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "graph_snapshots",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("project_id", sa.String(length=128), nullable=False),
        sa.Column("source_hash", sa.String(length=64), nullable=False),
        sa.Column("revision", sa.String(length=64), nullable=True),
        sa.Column("stats_json", sa.Text(), nullable=False),
        sa.Column("warnings_json", sa.Text(), nullable=False),
        sa.Column("indexed_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_graph_snapshots_project_id", "graph_snapshots", ["project_id"])

    op.create_table(
        "graph_nodes",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("snapshot_id", sa.Integer(), nullable=False),
        sa.Column("node_id", sa.String(length=512), nullable=False),
        sa.Column("type", sa.String(length=32), nullable=False),
        sa.Column("kind", sa.String(length=32), nullable=True),
        sa.Column("name", sa.String(length=256), nullable=True),
        sa.Column("label", sa.String(length=512), nullable=False),
        sa.Column("path", sa.String(length=512), nullable=True),
        sa.Column("line", sa.Integer(), nullable=True),
        sa.Column("language", sa.String(length=32), nullable=True),
        sa.Column("ecosystem", sa.String(length=32), nullable=True),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("extractor", sa.String(length=64), nullable=False),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.ForeignKeyConstraint(["snapshot_id"], ["graph_snapshots.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_graph_nodes_snapshot_node", "graph_nodes", ["snapshot_id", "node_id"])
    op.create_index("ix_graph_nodes_snapshot_path", "graph_nodes", ["snapshot_id", "path"])

    op.create_table(
        "graph_edges",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("snapshot_id", sa.Integer(), nullable=False),
        sa.Column("type", sa.String(length=32), nullable=False),
        sa.Column("source", sa.String(length=512), nullable=False),
        sa.Column("target", sa.String(length=512), nullable=False),
        sa.Column("specifier", sa.String(length=512), nullable=True),
        sa.Column("line", sa.Integer(), nullable=True),
        sa.Column("tier", sa.String(length=32), nullable=True),
        sa.Column("resolved", sa.Boolean(), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("extractor", sa.String(length=64), nullable=False),
        sa.Column("candidates_json", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["snapshot_id"], ["graph_snapshots.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_graph_edges_snapshot_source", "graph_edges", ["snapshot_id", "source"])
    op.create_index("ix_graph_edges_snapshot_target", "graph_edges", ["snapshot_id", "target"])

    op.create_table(
        "file_extraction_cache",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("project_id", sa.String(length=128), nullable=False),
        sa.Column("rel_path", sa.String(length=512), nullable=False),
        sa.Column("stat_stamp", sa.String(length=128), nullable=False),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.Column("extracted_json", sa.Text(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_file_cache_project_path",
        "file_extraction_cache",
        ["project_id", "rel_path"],
        unique=True,
    )

    op.create_table(
        "api_tokens",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(length=128), nullable=False),
        sa.Column("token_hash_sha256", sa.String(length=64), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_api_tokens_token_hash_sha256", "api_tokens", ["token_hash_sha256"], unique=True
    )


def downgrade() -> None:
    op.drop_index("ix_api_tokens_token_hash_sha256", table_name="api_tokens")
    op.drop_table("api_tokens")
    op.drop_index("ix_file_cache_project_path", table_name="file_extraction_cache")
    op.drop_table("file_extraction_cache")
    op.drop_index("ix_graph_edges_snapshot_target", table_name="graph_edges")
    op.drop_index("ix_graph_edges_snapshot_source", table_name="graph_edges")
    op.drop_table("graph_edges")
    op.drop_index("ix_graph_nodes_snapshot_path", table_name="graph_nodes")
    op.drop_index("ix_graph_nodes_snapshot_node", table_name="graph_nodes")
    op.drop_table("graph_nodes")
    op.drop_index("ix_graph_snapshots_project_id", table_name="graph_snapshots")
    op.drop_table("graph_snapshots")

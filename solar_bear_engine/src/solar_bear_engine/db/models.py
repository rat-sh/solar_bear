from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utc_now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    """Declarative base for all Solar Bear Engine SQLAlchemy 2.0 models."""


class GraphSnapshot(Base):
    """Immutable code graph snapshot for a project workspace."""

    __tablename__ = "graph_snapshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    source_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    revision: Mapped[str | None] = mapped_column(String(64), nullable=True)
    stats_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    warnings_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    indexed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )

    nodes: Mapped[list["GraphNodeModel"]] = relationship(
        back_populates="snapshot", cascade="all, delete-orphan"
    )
    edges: Mapped[list["GraphEdgeModel"]] = relationship(
        back_populates="snapshot", cascade="all, delete-orphan"
    )


class GraphNodeModel(Base):
    """Node entry inside a snapshot (file, symbol, runtime, package, unresolved)."""

    __tablename__ = "graph_nodes"
    __table_args__ = (
        Index("ix_graph_nodes_snapshot_node", "snapshot_id", "node_id"),
        Index("ix_graph_nodes_snapshot_path", "snapshot_id", "path"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    snapshot_id: Mapped[int] = mapped_column(
        ForeignKey("graph_snapshots.id", ondelete="CASCADE"), nullable=False
    )
    node_id: Mapped[str] = mapped_column(String(512), nullable=False)
    type: Mapped[str] = mapped_column(String(32), nullable=False)
    kind: Mapped[str | None] = mapped_column(String(32), nullable=True)
    name: Mapped[str | None] = mapped_column(String(256), nullable=True)
    label: Mapped[str] = mapped_column(String(512), nullable=False)
    path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    line: Mapped[int | None] = mapped_column(Integer, nullable=True)
    language: Mapped[str | None] = mapped_column(String(32), nullable=True)
    ecosystem: Mapped[str | None] = mapped_column(String(32), nullable=True)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    extractor: Mapped[str] = mapped_column(String(64), nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)

    snapshot: Mapped[GraphSnapshot] = relationship(back_populates="nodes")


class GraphEdgeModel(Base):
    """Directed dependency/call/definition edge inside a snapshot."""

    __tablename__ = "graph_edges"
    __table_args__ = (
        Index("ix_graph_edges_snapshot_source", "snapshot_id", "source"),
        Index("ix_graph_edges_snapshot_target", "snapshot_id", "target"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    snapshot_id: Mapped[int] = mapped_column(
        ForeignKey("graph_snapshots.id", ondelete="CASCADE"), nullable=False
    )
    type: Mapped[str] = mapped_column(String(32), nullable=False)
    source: Mapped[str] = mapped_column(String(512), nullable=False)
    target: Mapped[str] = mapped_column(String(512), nullable=False)
    specifier: Mapped[str | None] = mapped_column(String(512), nullable=True)
    line: Mapped[int | None] = mapped_column(Integer, nullable=True)
    tier: Mapped[str | None] = mapped_column(String(32), nullable=True)
    resolved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    extractor: Mapped[str] = mapped_column(String(64), nullable=False)
    candidates_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    snapshot: Mapped[GraphSnapshot] = relationship(back_populates="edges")


class FileExtractionCache(Base):
    """Per-file incremental extraction cache keyed by project, path, and stamp."""

    __tablename__ = "file_extraction_cache"
    __table_args__ = (
        Index("ix_file_cache_project_path", "project_id", "rel_path", unique=True),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[str] = mapped_column(String(128), nullable=False)
    rel_path: Mapped[str] = mapped_column(String(512), nullable=False)
    stat_stamp: Mapped[str] = mapped_column(String(128), nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    extracted_json: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class ApiToken(Base):
    """Hashed API bearer tokens (SHA-256 hex digest only)."""

    __tablename__ = "api_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    token_hash_sha256: Mapped[str] = mapped_column(
        String(64), unique=True, index=True, nullable=False
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class VerificationReceipt(Base):
    """Immutable sandbox execution receipt with workspace SHA-256 and idempotency key."""

    __tablename__ = "verification_receipts"
    __table_args__ = (
        Index(
            "ix_verification_receipts_project_idempotency",
            "project_id",
            "idempotency_key",
            unique=True,
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    receipt_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    project_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="queued")
    command: Mapped[str] = mapped_column(String(512), nullable=False)
    image: Mapped[str] = mapped_column(String(256), nullable=False)
    network_mode: Mapped[str] = mapped_column(String(32), nullable=False, default="none")
    workspace_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    file_hashes_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    isolation_spec_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    exit_code: Mapped[int | None] = mapped_column(Integer, nullable=True)
    stdout: Mapped[str] = mapped_column(Text, nullable=False, default="")
    stderr: Mapped[str] = mapped_column(Text, nullable=False, default="")
    duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    timed_out: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

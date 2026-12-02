from dataclasses import asdict
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from solar_bear_engine.auth import verify_api_token
from solar_bear_engine.db.models import GraphNodeModel
from solar_bear_engine.db.session import get_db
from solar_bear_engine.indexer.graph_builder import (
    SnapshotFileInput,
    index_snapshot_files,
    index_workspace_path,
)
from solar_bear_engine.query.graph_queries import (
    IndexedGraph,
    load_latest_graph,
    query_callees,
    query_callers,
    query_defines,
    query_impact,
    query_path,
    query_scope,
    query_search,
    resolve_ref,
)

router = APIRouter(
    prefix="/v1",
    tags=["code-intelligence"],
    dependencies=[Depends(verify_api_token)],
)


class SnapshotFileSchema(BaseModel):
    path: str = Field(min_length=1)
    content: str = ""


class IndexSnapshotRequest(BaseModel):
    project_id: str = Field(min_length=1)
    files: list[SnapshotFileSchema]
    revision: str | None = None


class IndexWorkspaceRequest(BaseModel):
    project_id: str = Field(min_length=1)
    root_path: str = Field(min_length=1)
    full: bool = False


def _require_graph(db: Session, project_id: str) -> IndexedGraph:
    graph = load_latest_graph(db, project_id)
    if graph is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No indexed graph found for project '{project_id}'",
        )
    return graph


def _resolve_single(
    graph: IndexedGraph, ref: str
) -> tuple[GraphNodeModel, list[str]]:
    found = resolve_ref(graph, ref)
    if not found:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No file or symbol matches '{ref}'",
        )
    ambiguous = [n.node_id for n in found] if len(found) > 1 else []
    return found[0], ambiguous


@router.post("/index/snapshot")
def index_snapshot(
    payload: IndexSnapshotRequest,
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    summary = index_snapshot_files(
        db=db,
        project_id=payload.project_id,
        files=[SnapshotFileInput(path=f.path, content=f.content) for f in payload.files],
        revision=payload.revision,
    )
    return asdict(summary)


@router.post("/index/workspace")
def index_workspace(
    payload: IndexWorkspaceRequest,
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    root = Path(payload.root_path)
    if not root.exists() or not root.is_dir():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Workspace root_path does not exist or is not a directory",
        )
    summary = index_workspace_path(
        db=db,
        project_id=payload.project_id,
        root_path=root,
        full=payload.full,
    )
    return asdict(summary)


@router.get("/impact")
def get_impact(
    project_id: str = Query(..., min_length=1),
    path: str = Query(..., min_length=1),
    hops: int = Query(6, ge=1, le=20),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    graph = _require_graph(db, project_id)
    target, ambiguous = _resolve_single(graph, path)
    results = query_impact(graph, target, hops=hops, limit=limit)
    return {
        "target": target.node_id,
        "ambiguous_matches": ambiguous,
        "count": len(results),
        "results": results,
    }


@router.get("/callers")
def get_callers(
    project_id: str = Query(..., min_length=1),
    ref: str = Query(..., min_length=1),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    graph = _require_graph(db, project_id)
    target, ambiguous = _resolve_single(graph, ref)
    results = query_callers(graph, target, limit=limit)
    return {"target": target.node_id, "ambiguous_matches": ambiguous, "results": results}


@router.get("/callees")
def get_callees(
    project_id: str = Query(..., min_length=1),
    ref: str = Query(..., min_length=1),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    graph = _require_graph(db, project_id)
    target, ambiguous = _resolve_single(graph, ref)
    results = query_callees(graph, target, limit=limit)
    return {"target": target.node_id, "ambiguous_matches": ambiguous, "results": results}


@router.get("/search")
def search_graph(
    project_id: str = Query(..., min_length=1),
    q: str = Query(..., min_length=1),
    limit: int = Query(40, ge=1, le=200),
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    graph = _require_graph(db, project_id)
    results = query_search(graph, q, limit=limit)
    return {"query": q, "results": results}


@router.get("/defines")
def get_defines(
    project_id: str = Query(..., min_length=1),
    path: str = Query("", min_length=0),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    graph = _require_graph(db, project_id)
    results = query_defines(graph, path, limit=limit)
    return {"path": path, "results": results}


@router.get("/scope")
def get_scope(
    project_id: str = Query(..., min_length=1),
    path: str = Query("", min_length=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    graph = _require_graph(db, project_id)
    return query_scope(graph, path, limit=limit)


@router.get("/path")
def get_dependency_path(
    project_id: str = Query(..., min_length=1),
    from_ref: str = Query(..., min_length=1),
    to_ref: str = Query(..., min_length=1),
    hops: int = Query(8, ge=1, le=20),
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    graph = _require_graph(db, project_id)
    source_node, _ = _resolve_single(graph, from_ref)
    target_node, _ = _resolve_single(graph, to_ref)
    steps = query_path(graph, source_node, target_node, hops=hops)
    return {
        "from": source_node.node_id,
        "to": target_node.node_id,
        "found": steps is not None,
        "steps": steps or [],
    }

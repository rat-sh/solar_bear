import json
from dataclasses import dataclass, field

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from solar_bear_engine.db.models import GraphEdgeModel, GraphNodeModel, GraphSnapshot


@dataclass(slots=True)
class IndexedGraph:
    snapshot_id: int
    project_id: str
    by_id: dict[str, GraphNodeModel]
    out_edges: dict[str, list[GraphEdgeModel]] = field(default_factory=dict)
    in_edges: dict[str, list[GraphEdgeModel]] = field(default_factory=dict)
    nodes: list[GraphNodeModel] = field(default_factory=list)
    edges: list[GraphEdgeModel] = field(default_factory=list)


def load_latest_graph(db: Session, project_id: str) -> IndexedGraph | None:
    snapshot = db.scalar(
        select(GraphSnapshot)
        .where(GraphSnapshot.project_id == project_id)
        .order_by(desc(GraphSnapshot.id))
        .limit(1)
    )
    if snapshot is None:
        return None

    nodes = list(
        db.scalars(select(GraphNodeModel).where(GraphNodeModel.snapshot_id == snapshot.id))
    )
    edges = list(
        db.scalars(select(GraphEdgeModel).where(GraphEdgeModel.snapshot_id == snapshot.id))
    )

    by_id = {n.node_id: n for n in nodes}
    out_edges: dict[str, list[GraphEdgeModel]] = {}
    in_edges: dict[str, list[GraphEdgeModel]] = {}

    for e in edges:
        out_edges.setdefault(e.source, []).append(e)
        in_edges.setdefault(e.target, []).append(e)

    return IndexedGraph(
        snapshot_id=snapshot.id,
        project_id=project_id,
        by_id=by_id,
        out_edges=out_edges,
        in_edges=in_edges,
        nodes=nodes,
        edges=edges,
    )


def describe_node(node: GraphNodeModel | None, fallback_id: str | None = None) -> dict[str, object]:
    if node is None:
        return {
            "id": fallback_id,
            "kind": "missing",
            "name": fallback_id or "(unknown)",
            "path": None,
        }
    if node.type == "symbol":
        return {
            "id": node.node_id,
            "kind": node.kind,
            "name": node.name,
            "path": node.path,
            "line": node.line,
        }
    return {
        "id": node.node_id,
        "kind": node.type,
        "name": node.label,
        "path": node.path,
    }


def resolve_ref(graph: IndexedGraph, ref: str) -> list[GraphNodeModel]:
    if ref in graph.by_id:
        return [graph.by_id[ref]]

    norm_ref = ref.replace("\\", "/").lstrip("./")
    file_node = graph.by_id.get(f"file:{norm_ref}")
    if file_node:
        return [file_node]

    head: str | None = None
    tail = norm_ref
    if "#" in norm_ref:
        head, tail = norm_ref.split("#", 1)

    matches: list[GraphNodeModel] = []
    for node in graph.nodes:
        if node.type == "symbol" and node.name == tail:
            if not head or (node.path and (node.path == head or node.path.endswith(f"/{head}"))):
                matches.append(node)
        elif node.type == "file" and not head and node.path:
            if node.path == tail or node.path.endswith(f"/{tail}"):
                matches.append(node)

    if matches:
        return matches

    tail_lower = tail.lower()
    return [
        n
        for n in graph.nodes
        if n.type == "symbol" and n.name and n.name.lower() == tail_lower
    ]


def query_impact(
    graph: IndexedGraph, node: GraphNodeModel, hops: int = 6, limit: int = 200
) -> list[dict[str, object]]:
    seen: dict[str, int] = {node.node_id: 0}
    frontier = [node.node_id]

    for hop in range(1, hops + 1):
        if not frontier:
            break
        next_frontier: list[str] = []
        for curr_id in frontier:
            for edge in graph.in_edges.get(curr_id, []):
                if edge.type != "imports" or edge.source in seen:
                    continue
                seen[edge.source] = hop
                next_frontier.append(edge.source)
        frontier = next_frontier

    seen.pop(node.node_id, None)
    ordered = sorted(seen.items(), key=lambda pair: (pair[1], pair[0]))[:limit]
    return [{**describe_node(graph.by_id.get(nid), nid), "distance": dist} for nid, dist in ordered]


def _format_call_edge(
    graph: IndexedGraph, edge: GraphEdgeModel, node_id: str
) -> dict[str, object]:
    payload: dict[str, object] = {
        **describe_node(graph.by_id.get(node_id), node_id),
        "tier": edge.tier,
        "confidence": edge.confidence,
    }
    if edge.candidates_json:
        payload["candidates"] = json.loads(edge.candidates_json)
    return payload


def query_callers(
    graph: IndexedGraph, node: GraphNodeModel, limit: int = 50
) -> list[dict[str, object]]:
    edges = [e for e in graph.in_edges.get(node.node_id, []) if e.type == "calls"][:limit]
    return [_format_call_edge(graph, e, e.source) for e in edges]


def query_callees(
    graph: IndexedGraph, node: GraphNodeModel, limit: int = 50
) -> list[dict[str, object]]:
    edges = [e for e in graph.out_edges.get(node.node_id, []) if e.type == "calls"][:limit]
    return [_format_call_edge(graph, e, e.target) for e in edges]


def query_defines(
    graph: IndexedGraph, path_prefix: str, limit: int = 200
) -> list[dict[str, object]]:
    prefix = path_prefix.replace("\\", "/").strip("/")
    matched = [
        n
        for n in graph.nodes
        if n.type == "symbol"
        and n.path
        and (not prefix or n.path == prefix or n.path.startswith(f"{prefix}/"))
    ]
    matched.sort(key=lambda n: (n.path or "", n.line or 0))
    return [describe_node(n) for n in matched[:limit]]


def query_scope(
    graph: IndexedGraph, path_prefix: str, limit: int = 20
) -> dict[str, object]:
    prefix = path_prefix.replace("\\", "/").strip("/")

    def inside(p: str | None) -> bool:
        if not p:
            return False
        return not prefix or p == prefix or p.startswith(f"{prefix}/")

    file_ids = {n.node_id for n in graph.nodes if n.type == "file" and inside(n.path)}
    symbol_count = sum(1 for n in graph.nodes if n.type == "symbol" and inside(n.path))

    depends_on: dict[str, int] = {}
    depended_on_by: dict[str, int] = {}
    for edge in graph.edges:
        if edge.type != "imports":
            continue
        if edge.source in file_ids and edge.target not in file_ids:
            lbl = edge.target.removeprefix("file:")
            depends_on[lbl] = depends_on.get(lbl, 0) + 1
        if edge.target in file_ids and edge.source not in file_ids:
            lbl = edge.source.removeprefix("file:")
            depended_on_by[lbl] = depended_on_by.get(lbl, 0) + 1

    def top(counts: dict[str, int]) -> list[dict[str, object]]:
        items = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:limit]
        return [{"target": k, "weight": v} for k, v in items]

    return {
        "prefix": prefix,
        "files": len(file_ids),
        "symbol_count": symbol_count,
        "depends_on": top(depends_on),
        "depended_on_by": top(depended_on_by),
    }


def query_search(
    graph: IndexedGraph, text: str, limit: int = 40
) -> list[dict[str, object]]:
    needle = text.strip().lower()
    scored: list[tuple[int, GraphNodeModel]] = []

    for node in graph.nodes:
        if node.type not in {"symbol", "file"}:
            continue
        hay = ((node.name if node.type == "symbol" else node.path) or "").lower()
        at = hay.find(needle)
        if at == -1:
            continue
        rank = 0 if hay == needle else 1 if at == 0 else 2
        scored.append((rank * 1000 + len(hay), node))

    scored.sort(key=lambda pair: (pair[0], pair[1].node_id))
    return [describe_node(node) for _, node in scored[:limit]]


def query_path(
    graph: IndexedGraph,
    from_node: GraphNodeModel,
    to_node: GraphNodeModel,
    hops: int = 8,
) -> list[dict[str, object]] | None:
    previous: dict[str, GraphEdgeModel | None] = {from_node.node_id: None}
    frontier = [from_node.node_id]

    for _ in range(hops):
        if not frontier:
            break
        next_frontier: list[str] = []
        for curr_id in frontier:
            for edge in graph.out_edges.get(curr_id, []):
                if edge.target in previous:
                    continue
                previous[edge.target] = edge
                if edge.target == to_node.node_id:
                    frontier = []
                    next_frontier = []
                    break
                next_frontier.append(edge.target)
        if to_node.node_id in previous:
            break
        frontier = next_frontier

    if to_node.node_id not in previous:
        return None

    steps: list[dict[str, object]] = []
    at = to_node.node_id
    while (step_edge := previous.get(at)) is not None:
        steps.append(
            {
                "from": step_edge.source,
                "to": step_edge.target,
                "type": step_edge.type,
                "tier": step_edge.tier,
                "confidence": step_edge.confidence,
            }
        )
        at = step_edge.source

    steps.reverse()
    return steps

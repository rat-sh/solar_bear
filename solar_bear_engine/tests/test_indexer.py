from pathlib import Path

from sqlalchemy.orm import Session

from solar_bear_engine.db.models import Base
from solar_bear_engine.db.session import build_engine, get_session_factory
from solar_bear_engine.indexer.graph_builder import (
    SnapshotFileInput,
    index_snapshot_files,
    index_workspace_path,
)
from solar_bear_engine.query.graph_queries import (
    load_latest_graph,
    query_callees,
    query_callers,
    query_impact,
    query_path,
    query_search,
    resolve_ref,
)


def _memory_session(tmp_path: Path) -> Session:
    db_url = f"sqlite:///{tmp_path / 'idx.db'}"
    engine = build_engine(db_url)
    Base.metadata.create_all(bind=engine)
    return get_session_factory(db_url)()


def test_python_and_ts_indexer_accuracy_and_tiers(tmp_path: Path) -> None:
    db = _memory_session(tmp_path)
    try:
        files = [
            SnapshotFileInput(
                path="tsconfig.json",
                content='{"compilerOptions": {"baseUrl": ".", "paths": {"@/*": ["src/*"]}}}',
            ),
            SnapshotFileInput(
                path="src/utils/math.ts",
                content="export function add(a: number, b: number) { return a + b; }\n",
            ),
            SnapshotFileInput(
                path="src/services/billing.ts",
                content=(
                    'import { add } from "@/utils/math";\n'
                    "export const calculateTotal = (x: number) => add(x, 10);\n"
                ),
            ),
            SnapshotFileInput(
                path="src/app/checkout.tsx",
                content=(
                    'import { calculateTotal } from "../services/billing";\n'
                    "export function Checkout() { return calculateTotal(5); }\n"
                ),
            ),
            SnapshotFileInput(
                path="py/helpers.py",
                content="def format_user(name: str) -> str:\n    return name.strip()\n",
            ),
            SnapshotFileInput(
                path="py/service.py",
                content=(
                    "from .helpers import format_user\n"
                    "class BaseSvc:\n    pass\n"
                    "class UserSvc(BaseSvc):\n"
                    "    def greet(self, u: str) -> str:\n"
                    "        return format_user(u)\n"
                ),
            ),
        ]

        summary = index_snapshot_files(db, "proj-1", files)
        assert summary.extracted_count == 5
        assert summary.reused_count == 0

        graph = load_latest_graph(db, "proj-1")
        assert graph is not None

        # Transitive blast radius for src/utils/math.ts -> billing.ts (1 hop), checkout.tsx (2 hops)
        math_node = resolve_ref(graph, "src/utils/math.ts")[0]
        impact = query_impact(graph, math_node)
        assert [(row["path"], row["distance"]) for row in impact] == [
            ("src/services/billing.ts", 1),
            ("src/app/checkout.tsx", 2),
        ]

        # Proven cross-file TypeScript call via tsconfig @/* alias
        add_node = resolve_ref(graph, "src/utils/math.ts#add")[0]
        callers = query_callers(graph, add_node)
        assert len(callers) == 1
        assert callers[0]["name"] == "calculateTotal"
        assert callers[0]["tier"] == "proven"

        # Proven Python AST call + class inheritance
        greet_node = resolve_ref(graph, "py/service.py#UserSvc.greet")[0]
        callees = query_callees(graph, greet_node)
        assert [c["name"] for c in callees] == ["format_user"]
        assert callees[0]["tier"] == "proven"

        # Shortest dependency path from checkout.tsx to math.ts
        checkout_node = resolve_ref(graph, "src/app/checkout.tsx")[0]
        path_steps = query_path(graph, checkout_node, math_node)
        assert path_steps is not None
        assert len(path_steps) == 2

        # Scoring order in search
        hits = query_search(graph, "add")
        assert hits[0]["name"] == "add"
    finally:
        db.close()


def test_incremental_workspace_cache_reuses_unchanged_files(tmp_path: Path) -> None:
    repo = tmp_path / "repo"
    repo.mkdir()
    (repo / "a.py").write_text("def alpha():\n    return 1\n", encoding="utf-8")
    (repo / "b.py").write_text(
        "from a import alpha\ndef beta():\n    return alpha()\n",
        encoding="utf-8",
    )

    db = _memory_session(tmp_path)
    try:
        first = index_workspace_path(db, "ws-1", repo)
        assert first.extracted_count == 2
        assert first.reused_count == 0

        second = index_workspace_path(db, "ws-1", repo)
        assert second.extracted_count == 0
        assert second.reused_count == 2
    finally:
        db.close()

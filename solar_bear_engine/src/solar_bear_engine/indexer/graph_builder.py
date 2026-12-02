import hashlib
import json
import os
import posixpath
import subprocess  # nosec B404
from dataclasses import asdict, dataclass
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from solar_bear_engine.db.models import (
    FileExtractionCache,
    GraphEdgeModel,
    GraphNodeModel,
    GraphSnapshot,
)
from solar_bear_engine.indexer.extractor_js import extract_js_ts
from solar_bear_engine.indexer.extractor_python import extract_python
from solar_bear_engine.indexer.models import (
    ExtractedBinding,
    ExtractedCallSite,
    ExtractedImport,
    ExtractedSymbol,
    FileExtraction,
    GraphEdge,
    GraphNode,
)
from solar_bear_engine.indexer.resolver import (
    NODE_BUILTINS,
    TsconfigAlias,
    package_name,
    parse_tsconfig_aliases,
    resolve_js_import,
    resolve_python_import,
)

IGNORE_DIRS = {
    ".cache",
    ".genesis",
    ".git",
    ".next",
    ".turbo",
    ".venv",
    "__pycache__",
    "build",
    "coverage",
    "dist",
    "node_modules",
    "out",
    "target",
    "venv",
}
CODE_EXTS = {".cjs", ".js", ".jsx", ".mjs", ".py", ".ts", ".tsx"}
CONFIG_NAMES = {"jsconfig.json", "tsconfig.json"}


@dataclass(slots=True)
class SnapshotFileInput:
    path: str
    content: str


@dataclass(slots=True)
class IndexSummary:
    snapshot_id: int
    project_id: str
    source_hash: str
    revision: str | None
    nodes_count: int
    edges_count: int
    extracted_count: int
    reused_count: int
    unresolved_calls: int
    warnings: list[str]


def _sha256(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _serialize_extraction(ext: FileExtraction) -> str:
    return json.dumps(
        {
            "language": ext.language,
            "content_hash": ext.content_hash,
            "symbols": [asdict(s) for s in ext.symbols],
            "imports": [asdict(i) for i in ext.imports],
            "bindings": [asdict(b) for b in ext.bindings],
            "calls": [asdict(c) for c in ext.calls],
            "error": ext.error,
        }
    )


def _deserialize_extraction(raw: str) -> FileExtraction:
    data = json.loads(raw)
    return FileExtraction(
        language=data["language"],
        content_hash=data["content_hash"],
        symbols=[ExtractedSymbol(**s) for s in data.get("symbols", [])],
        imports=[ExtractedImport(**i) for i in data.get("imports", [])],
        bindings=[ExtractedBinding(**b) for b in data.get("bindings", [])],
        calls=[ExtractedCallSite(**c) for c in data.get("calls", [])],
        error=data.get("error"),
    )


def _extract_file_source(rel_path: str, source: str) -> FileExtraction:
    _, ext = posixpath.splitext(rel_path.lower())
    if ext == ".py":
        return extract_python(source, rel_path)
    return extract_js_ts(source, ext)


def _assemble_and_persist(
    db: Session,
    project_id: str,
    entries: dict[str, FileExtraction],
    aliases: list[TsconfigAlias],
    revision: str | None,
    extracted_count: int,
    reused_count: int,
) -> IndexSummary:
    known_files = set(entries.keys())
    nodes: dict[str, GraphNode] = {}
    edges: dict[str, GraphEdge] = {}
    warnings: list[str] = []

    def add_node(node: GraphNode) -> None:
        nodes[node.id] = node

    def add_edge(edge: GraphEdge) -> None:
        key = f"{edge.type}:{edge.source}->{edge.target}:{edge.specifier or ''}"
        edges[key] = edge

    file_symbols: dict[str, list[dict[str, object]]] = {}
    file_imports: dict[str, dict[str, tuple[str, str]]] = {}

    for rel in sorted(entries.keys()):
        entry = entries[rel]
        add_node(
            GraphNode(
                id=f"file:{rel}",
                type="file",
                label=rel,
                path=rel,
                language=entry.language,
                confidence=1.0,
                extractor="filesystem",
                content_hash=entry.content_hash,
            )
        )
        if entry.error:
            warnings.append(f"{rel}: {entry.error}")
            continue

        is_python = entry.language == "python"
        sym_extractor = "python-stdlib-ast" if is_python else "tree-sitter-ast"
        named: list[dict[str, object]] = []
        for sym in entry.symbols:
            display_name = sym.qualified_name if is_python else sym.name
            named.append({"kind": sym.kind, "name": display_name, "line": sym.line})
            sym_id = f"symbol:{rel}#{sym.kind}:{display_name}"
            add_node(
                GraphNode(
                    id=sym_id,
                    type="symbol",
                    kind=sym.kind,
                    name=display_name,
                    label=display_name,
                    path=rel,
                    line=sym.line,
                    language=entry.language,
                    confidence=1.0 if is_python else 0.9,
                    extractor=sym_extractor,
                    content_hash=_sha256(f"{sym.kind}:{display_name}"),
                )
            )
            add_edge(
                GraphEdge(
                    type="defines",
                    source=f"file:{rel}",
                    target=sym_id,
                    line=sym.line,
                    resolved=True,
                    confidence=1.0 if is_python else 0.9,
                    extractor=sym_extractor,
                )
            )
        file_symbols[rel] = named

        imp_extractor = f"{entry.language}-imports"
        for imp in entry.imports:
            if is_python:
                target, looked_local = resolve_python_import(rel, imp.specifier, known_files)
            else:
                target, looked_local = resolve_js_import(rel, imp.specifier, known_files, aliases)

            if target:
                add_edge(
                    GraphEdge(
                        type="imports",
                        source=f"file:{rel}",
                        target=f"file:{target}",
                        specifier=imp.specifier,
                        line=imp.line,
                        resolved=True,
                        confidence=0.9,
                        extractor=imp_extractor,
                    )
                )
                continue

            pkg = package_name(imp.specifier.removeprefix("node:").lstrip("."))
            if imp.standard or (not is_python and pkg in NODE_BUILTINS):
                rt_id = f"runtime:{entry.language}:{pkg}"
                add_node(
                    GraphNode(
                        id=rt_id,
                        type="runtime",
                        label=pkg,
                        language=entry.language,
                        confidence=0.9,
                        extractor="standard-library",
                        content_hash=_sha256(rt_id),
                    )
                )
                add_edge(
                    GraphEdge(
                        type="imports",
                        source=f"file:{rel}",
                        target=rt_id,
                        specifier=imp.specifier,
                        line=imp.line,
                        resolved=True,
                        confidence=0.9,
                        extractor=imp_extractor,
                    )
                )
            elif not looked_local:
                eco = "pypi" if is_python else "npm"
                pkg_id = f"package:{eco}:{pkg}"
                add_node(
                    GraphNode(
                        id=pkg_id,
                        type="package",
                        label=pkg,
                        ecosystem=eco,
                        confidence=0.8,
                        extractor="import",
                        content_hash=_sha256(pkg_id),
                    )
                )
                add_edge(
                    GraphEdge(
                        type="imports",
                        source=f"file:{rel}",
                        target=pkg_id,
                        specifier=imp.specifier,
                        line=imp.line,
                        resolved=False,
                        confidence=0.5,
                        extractor=imp_extractor,
                    )
                )
            else:
                un_id = f"unresolved:{rel}:{imp.specifier}"
                add_node(
                    GraphNode(
                        id=un_id,
                        type="unresolved",
                        label=imp.specifier,
                        confidence=0.4,
                        extractor="import",
                        content_hash=_sha256(un_id),
                    )
                )
                add_edge(
                    GraphEdge(
                        type="imports",
                        source=f"file:{rel}",
                        target=un_id,
                        specifier=imp.specifier,
                        line=imp.line,
                        resolved=False,
                        confidence=0.4,
                        extractor=imp_extractor,
                    )
                )

        bound_map: dict[str, tuple[str, str]] = {}
        for b in entry.bindings:
            if is_python:
                target, _ = resolve_python_import(rel, b.specifier, known_files)
            else:
                target, _ = resolve_js_import(rel, b.specifier, known_files, aliases)
            if target:
                bound_map[b.local] = (target, b.imported)
        file_imports[rel] = bound_map

    # Language-isolated global symbol lookup
    by_language: dict[str, dict[str, list[str]]] = {"python": {}, "javascript": {}}
    for rel, syms in file_symbols.items():
        lang = entries[rel].language
        lang_idx = by_language[lang]
        for s in syms:
            sname = str(s["name"])
            skind = str(s["kind"])
            sid = f"symbol:{rel}#{skind}:{sname}"
            for key in {sname, sname.split(".")[-1]}:
                lang_idx.setdefault(key, []).append(sid)

    def find_symbol_id(rel_path: str, name: str) -> str | None:
        syms = file_symbols.get(rel_path, [])
        for s in syms:
            if str(s["name"]) == name:
                return f"symbol:{rel_path}#{s['kind']}:{s['name']}"
        for s in syms:
            if str(s["name"]).split(".")[-1] == name:
                return f"symbol:{rel_path}#{s['kind']}:{s['name']}"
        return None

    unresolved_calls = 0
    for rel, entry in entries.items():
        if not entry.calls:
            continue
        syms = file_symbols.get(rel, [])
        imports_map = file_imports.get(rel, {})
        by_name = by_language[entry.language]
        is_python = entry.language == "python"
        call_ext = "python-stdlib-ast-calls" if is_python else "tree-sitter-calls"
        confident = 1.0 if is_python else 0.85

        for idx, site in enumerate(entry.calls):
            if idx >= len(syms):
                continue
            call_sym = syms[idx]
            from_id = f"symbol:{rel}#{call_sym['kind']}:{call_sym['name']}"

            if site.inherits:
                binding = imports_map.get(site.inherits)
                if binding:
                    target_file, imported_name = binding
                    lookup = (
                        site.inherits
                        if imported_name in {"default", "*"}
                        else imported_name
                    )
                    parent_id = find_symbol_id(target_file, lookup)
                else:
                    parent_id = find_symbol_id(rel, site.inherits)

                if parent_id and parent_id != from_id:
                    add_edge(
                        GraphEdge(
                            type="inherits",
                            source=from_id,
                            target=parent_id,
                            tier="proven",
                            resolved=True,
                            confidence=1.0 if is_python else 0.85,
                            extractor=call_ext,
                        )
                    )

            for name in site.names:
                local_target = find_symbol_id(rel, name)
                if local_target:
                    add_edge(
                        GraphEdge(
                            type="calls",
                            source=from_id,
                            target=local_target,
                            tier="proven",
                            resolved=True,
                            confidence=confident,
                            extractor=call_ext,
                        )
                    )
                    continue

                binding = imports_map.get(name)
                if binding:
                    target_file, imported_name = binding
                    lookup = name if imported_name in {"default", "*"} else imported_name
                    imported_target = find_symbol_id(target_file, lookup)
                    if imported_target:
                        add_edge(
                            GraphEdge(
                                type="calls",
                                source=from_id,
                                target=imported_target,
                                tier="proven",
                                resolved=True,
                                confidence=0.8,
                                extractor=call_ext,
                            )
                        )
                        continue

                matches = by_name.get(name, [])
                if 1 <= len(matches) <= 8:
                    add_edge(
                        GraphEdge(
                            type="calls",
                            source=from_id,
                            target=matches[0],
                            tier="ambiguous",
                            candidates=matches[:8],
                            resolved=False,
                            confidence=0.35,
                            extractor=call_ext,
                        )
                    )
                else:
                    unresolved_calls += 1

    sorted_nodes = [nodes[k] for k in sorted(nodes.keys())]
    sorted_edges = [edges[k] for k in sorted(edges.keys())]

    source_hash = _sha256(
        "\n".join(f"{n.id}:{n.content_hash}" for n in sorted_nodes if n.type == "file")
    )

    snapshot = GraphSnapshot(
        project_id=project_id,
        source_hash=source_hash,
        revision=revision,
        stats_json=json.dumps(
            {
                "files": sum(1 for n in sorted_nodes if n.type == "file"),
                "symbols": sum(1 for n in sorted_nodes if n.type == "symbol"),
                "unresolvedCalls": unresolved_calls,
                "extracted": extracted_count,
                "reused": reused_count,
            }
        ),
        warnings_json=json.dumps(sorted(warnings)),
    )
    db.add(snapshot)
    db.flush()

    db.add_all(
        [
            GraphNodeModel(
                snapshot_id=snapshot.id,
                node_id=n.id,
                type=n.type,
                kind=n.kind,
                name=n.name,
                label=n.label,
                path=n.path,
                line=n.line,
                language=n.language,
                ecosystem=n.ecosystem,
                confidence=n.confidence,
                extractor=n.extractor,
                content_hash=n.content_hash,
            )
            for n in sorted_nodes
        ]
    )
    db.add_all(
        [
            GraphEdgeModel(
                snapshot_id=snapshot.id,
                type=e.type,
                source=e.source,
                target=e.target,
                specifier=e.specifier,
                line=e.line,
                tier=e.tier,
                resolved=e.resolved,
                confidence=e.confidence,
                extractor=e.extractor,
                candidates_json=json.dumps(e.candidates) if e.candidates else None,
            )
            for e in sorted_edges
        ]
    )
    db.commit()

    return IndexSummary(
        snapshot_id=snapshot.id,
        project_id=project_id,
        source_hash=source_hash,
        revision=revision,
        nodes_count=len(sorted_nodes),
        edges_count=len(sorted_edges),
        extracted_count=extracted_count,
        reused_count=reused_count,
        unresolved_calls=unresolved_calls,
        warnings=sorted(warnings),
    )


def index_snapshot_files(
    db: Session,
    project_id: str,
    files: list[SnapshotFileInput],
    revision: str | None = None,
) -> IndexSummary:
    """Indexes an in-memory project snapshot with incremental DB extraction caching."""
    existing_cache = {
        row.rel_path: row
        for row in db.scalars(
            select(FileExtractionCache).where(FileExtractionCache.project_id == project_id)
        )
    }

    tsconfig_files: dict[str, str] = {}
    entries: dict[str, FileExtraction] = {}
    extracted_count = 0
    reused_count = 0

    for item in files:
        rel = item.path.replace("\\", "/").lstrip("./")
        base = posixpath.basename(rel)
        if base in CONFIG_NAMES:
            tsconfig_files[rel] = item.content
            continue

        _, ext = posixpath.splitext(rel.lower())
        if ext not in CODE_EXTS:
            continue

        content_hash = _sha256(item.content)
        cached = existing_cache.get(rel)
        if cached and cached.content_hash == content_hash:
            entries[rel] = _deserialize_extraction(cached.extracted_json)
            reused_count += 1
            continue

        extraction = _extract_file_source(rel, item.content)
        entries[rel] = extraction
        extracted_count += 1

        serialized = _serialize_extraction(extraction)
        if cached:
            cached.stat_stamp = content_hash[:16]
            cached.content_hash = content_hash
            cached.extracted_json = serialized
        else:
            db.add(
                FileExtractionCache(
                    project_id=project_id,
                    rel_path=rel,
                    stat_stamp=content_hash[:16],
                    content_hash=content_hash,
                    extracted_json=serialized,
                )
            )

    aliases = parse_tsconfig_aliases(tsconfig_files)
    return _assemble_and_persist(
        db=db,
        project_id=project_id,
        entries=entries,
        aliases=aliases,
        revision=revision,
        extracted_count=extracted_count,
        reused_count=reused_count,
    )


def index_workspace_path(
    db: Session,
    project_id: str,
    root_path: Path,
    full: bool = False,
) -> IndexSummary:
    """Walks a workspace directory on disk and builds/caches its code graph."""
    root = root_path.resolve()
    existing_cache = (
        {}
        if full
        else {
            row.rel_path: row
            for row in db.scalars(
                select(FileExtractionCache).where(FileExtractionCache.project_id == project_id)
            )
        }
    )

    tsconfig_files: dict[str, str] = {}
    entries: dict[str, FileExtraction] = {}
    extracted_count = 0
    reused_count = 0

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(
            d for d in dirnames if d not in IGNORE_DIRS and not d.startswith(".DS")
        )
        for fname in sorted(filenames):
            fpath = Path(dirpath) / fname
            if fpath.is_symlink():
                continue
            rel = fpath.relative_to(root).as_posix()
            if fname in CONFIG_NAMES:
                try:
                    tsconfig_files[rel] = fpath.read_text(encoding="utf-8", errors="replace")
                except OSError:
                    continue
                continue

            if fpath.suffix.lower() not in CODE_EXTS:
                continue

            try:
                stat = fpath.stat()
            except OSError:
                continue

            stamp = f"{stat.st_size}:{stat.st_mtime_ns}"
            cached = existing_cache.get(rel)
            if cached and cached.stat_stamp == stamp:
                entries[rel] = _deserialize_extraction(cached.extracted_json)
                reused_count += 1
                continue

            source = fpath.read_text(encoding="utf-8", errors="replace")
            extraction = _extract_file_source(rel, source)
            entries[rel] = extraction
            extracted_count += 1

            serialized = _serialize_extraction(extraction)
            if cached:
                cached.stat_stamp = stamp
                cached.content_hash = extraction.content_hash
                cached.extracted_json = serialized
            else:
                db.add(
                    FileExtractionCache(
                        project_id=project_id,
                        rel_path=rel,
                        stat_stamp=stamp,
                        content_hash=extraction.content_hash,
                        extracted_json=serialized,
                    )
                )

    revision: str | None = None
    try:
        res = subprocess.run(  # nosec B603 B607
            ["git", "-C", str(root), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
        if res.returncode == 0:
            revision = res.stdout.strip()
    except OSError:
        revision = None

    aliases = parse_tsconfig_aliases(tsconfig_files)
    return _assemble_and_persist(
        db=db,
        project_id=project_id,
        entries=entries,
        aliases=aliases,
        revision=revision,
        extracted_count=extracted_count,
        reused_count=reused_count,
    )

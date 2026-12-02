import hashlib
import re

import tree_sitter
import tree_sitter_javascript
import tree_sitter_typescript

from solar_bear_engine.indexer.models import (
    ExtractedBinding,
    ExtractedCallSite,
    ExtractedImport,
    ExtractedSymbol,
    FileExtraction,
)

_CALL_KEYWORDS = {
    "if",
    "for",
    "while",
    "switch",
    "catch",
    "return",
    "typeof",
    "function",
    "await",
    "new",
    "delete",
    "void",
    "yield",
    "super",
    "this",
    "import",
    "require",
    "do",
    "else",
    "in",
    "of",
    "instanceof",
    "case",
    "throw",
}

_LANG_CACHE: dict[str, tree_sitter.Language] = {}


def _get_language(ext: str) -> tree_sitter.Language:
    key = "tsx" if ext == ".tsx" else "ts" if ext in {".ts", ".mts", ".cts"} else "js"
    if key not in _LANG_CACHE:
        if key == "tsx":
            _LANG_CACHE[key] = tree_sitter.Language(tree_sitter_typescript.language_tsx())
        elif key == "ts":
            _LANG_CACHE[key] = tree_sitter.Language(tree_sitter_typescript.language_typescript())
        else:
            _LANG_CACHE[key] = tree_sitter.Language(tree_sitter_javascript.language())
    return _LANG_CACHE[key]


def _node_text(node: tree_sitter.Node, source_bytes: bytes) -> str:
    return source_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def _strip_quotes(raw: str) -> str:
    return raw.strip().strip("'\"")


def _collect_calls(root: tree_sitter.Node, source_bytes: bytes, self_name: str) -> list[str]:
    names: list[str] = []
    seen: set[str] = set()
    stack: list[tree_sitter.Node] = [root]

    while stack:
        node = stack.pop()
        if node.type == "call_expression":
            fn = node.child_by_field_name("function")
            if fn is not None:
                raw = _node_text(fn, source_bytes)
                callee = raw.split(".")[-1].strip()
                if (
                    callee
                    and re.match(r"^[A-Za-z_$][\w$]*$", callee)
                    and callee not in _CALL_KEYWORDS
                    and callee != self_name
                    and callee not in seen
                ):
                    seen.add(callee)
                    names.append(callee)
        stack.extend(reversed(node.children))

    return names


def _parse_import_bindings(
    clause_text: str, specifier: str
) -> list[ExtractedBinding]:
    bindings: list[ExtractedBinding] = []
    named_match = re.search(r"\{([^}]*)\}", clause_text)
    if named_match:
        for part in named_match.group(1).split(","):
            item = part.strip()
            if not item:
                continue
            m = re.match(
                r"^(?:type\s+)?([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$",
                item,
            )
            if m:
                bindings.append(
                    ExtractedBinding(
                        local=m.group(2) or m.group(1),
                        imported=m.group(1),
                        specifier=specifier,
                    )
                )

    star_match = re.search(r"\*\s+as\s+([A-Za-z_$][\w$]*)", clause_text)
    if star_match:
        bindings.append(
            ExtractedBinding(local=star_match.group(1), imported="*", specifier=specifier)
        )

    rest = re.sub(r"\{[^}]*\}", "", clause_text)
    rest = re.sub(r"\*\s*as\s+[A-Za-z_$][\w$]*", "", rest)
    rest = re.sub(r"^\s*type\s+", "", rest).strip()
    default_match = re.match(r"^([A-Za-z_$][\w$]*)", rest)
    if default_match:
        bindings.append(
            ExtractedBinding(
                local=default_match.group(1),
                imported="default",
                specifier=specifier,
            )
        )
    return bindings


def _extract_declaration(
    node: tree_sitter.Node, source_bytes: bytes
) -> list[tuple[ExtractedSymbol, ExtractedCallSite]]:
    results: list[tuple[ExtractedSymbol, ExtractedCallSite]] = []
    node_type = node.type
    line = node.start_point.row + 1

    if node_type in {"function_declaration", "generator_function_declaration"}:
        name_node = node.child_by_field_name("name")
        if name_node:
            name = _node_text(name_node, source_bytes)
            calls = _collect_calls(node, source_bytes, name)
            results.append(
                (
                    ExtractedSymbol(name=name, qualified_name=name, kind="function", line=line),
                    ExtractedCallSite(names=calls),
                )
            )
    elif node_type == "class_declaration":
        name_node = node.child_by_field_name("name")
        if name_node:
            name = _node_text(name_node, source_bytes)
            inherits: str | None = None
            text = _node_text(node, source_bytes).split("{", 1)[0]
            ext_match = re.search(r"\bextends\s+([A-Za-z_$][\w$]*)", text)
            if ext_match:
                inherits = ext_match.group(1)
            calls = _collect_calls(node, source_bytes, name)
            results.append(
                (
                    ExtractedSymbol(name=name, qualified_name=name, kind="class", line=line),
                    ExtractedCallSite(names=calls, inherits=inherits),
                )
            )
    elif node_type in {
        "interface_declaration",
        "type_alias_declaration",
        "enum_declaration",
    }:
        name_node = node.child_by_field_name("name")
        if name_node:
            name = _node_text(name_node, source_bytes)
            kind = (
                "interface"
                if node_type == "interface_declaration"
                else "type"
                if node_type == "type_alias_declaration"
                else "enum"
            )
            results.append(
                (
                    ExtractedSymbol(name=name, qualified_name=name, kind=kind, line=line),
                    ExtractedCallSite(),
                )
            )
    elif node_type in {"lexical_declaration", "variable_declaration"}:
        for child in node.children:
            if child.type != "variable_declarator":
                continue
            name_node = child.child_by_field_name("name")
            value_node = child.child_by_field_name("value")
            if not name_node:
                continue
            name = _node_text(name_node, source_bytes)
            if not re.match(r"^[A-Za-z_$][\w$]*$", name):
                continue
            is_fn = value_node is not None and value_node.type in {
                "arrow_function",
                "function_expression",
                "function",
            }
            kind = "function" if is_fn else "variable"
            calls = _collect_calls(child, source_bytes, name)
            results.append(
                (
                    ExtractedSymbol(
                        name=name,
                        qualified_name=name,
                        kind=kind,
                        line=child.start_point.row + 1,
                    ),
                    ExtractedCallSite(names=calls),
                )
            )

    return results


def extract_js_ts(source: str, ext: str) -> FileExtraction:
    content_hash = hashlib.sha256(source.encode("utf-8")).hexdigest()
    source_bytes = source.encode("utf-8")
    parser = tree_sitter.Parser(_get_language(ext))
    tree = parser.parse(source_bytes)

    imports: list[ExtractedImport] = []
    bindings: list[ExtractedBinding] = []
    symbols: list[ExtractedSymbol] = []
    calls: list[ExtractedCallSite] = []

    for child in tree.root_node.children:
        if child.type == "import_statement":
            source_node = child.child_by_field_name("source")
            if source_node:
                specifier = _strip_quotes(_node_text(source_node, source_bytes))
                imports.append(
                    ExtractedImport(specifier=specifier, line=child.start_point.row + 1)
                )
                stmt_text = _node_text(child, source_bytes)
                clause_match = re.match(r"^\s*import\s+([\s\S]+?)\s+from\s+", stmt_text)
                if clause_match:
                    bindings.extend(_parse_import_bindings(clause_match.group(1), specifier))
        elif child.type == "export_statement":
            source_node = child.child_by_field_name("source")
            if source_node:
                specifier = _strip_quotes(_node_text(source_node, source_bytes))
                imports.append(
                    ExtractedImport(specifier=specifier, line=child.start_point.row + 1)
                )
            decl_node = child.child_by_field_name("declaration")
            if decl_node is not None:
                for sym, call_site in _extract_declaration(decl_node, source_bytes):
                    symbols.append(sym)
                    calls.append(call_site)
        else:
            for sym, call_site in _extract_declaration(child, source_bytes):
                symbols.append(sym)
                calls.append(call_site)

    # Catch CommonJS require("...") anywhere in module
    for match in re.finditer(r"""require\(\s*['"]([^'"]+)['"]\s*\)""", source):
        specifier = match.group(1)
        line_no = source[: match.start()].count("\n") + 1
        if not any(imp.specifier == specifier and imp.line == line_no for imp in imports):
            imports.append(ExtractedImport(specifier=specifier, line=line_no))

    return FileExtraction(
        language="javascript",
        content_hash=content_hash,
        symbols=symbols,
        imports=imports,
        bindings=bindings,
        calls=calls,
    )

import ast
import hashlib
import sys

from solar_bear_engine.indexer.models import (
    ExtractedBinding,
    ExtractedCallSite,
    ExtractedImport,
    ExtractedSymbol,
    FileExtraction,
)


class _PythonAstScanner(ast.NodeVisitor):
    """Extracts imports, symbols, inheritance, and scoped calls from Python AST."""

    def __init__(self) -> None:
        self.imports: list[ExtractedImport] = []
        self.symbols: list[ExtractedSymbol] = []
        self.bindings: list[ExtractedBinding] = []
        self.calls: list[ExtractedCallSite] = []
        self._scope: list[str] = []
        self._current_idx: int | None = None

    def visit_Import(self, node: ast.Import) -> None:
        for alias in node.names:
            top = alias.name.split(".")[0]
            self.imports.append(
                ExtractedImport(
                    specifier=alias.name,
                    line=node.lineno,
                    standard=top in sys.stdlib_module_names,
                )
            )
            local = (alias.asname or alias.name).split(".")[0]
            self.bindings.append(
                ExtractedBinding(local=local, imported="*", specifier=alias.name)
            )

    def visit_ImportFrom(self, node: ast.ImportFrom) -> None:
        module = node.module or ""
        spec = "." * node.level + module
        top = module.split(".")[0] if module else ""
        is_std = node.level == 0 and top in sys.stdlib_module_names
        self.imports.append(ExtractedImport(specifier=spec, line=node.lineno, standard=is_std))
        for alias in node.names:
            self.bindings.append(
                ExtractedBinding(
                    local=alias.asname or alias.name,
                    imported=alias.name,
                    specifier=spec,
                )
            )

    def _enter_symbol(
        self,
        node: ast.ClassDef | ast.FunctionDef | ast.AsyncFunctionDef,
        kind: str,
        inherits: str | None,
    ) -> None:
        qualified = ".".join([*self._scope, node.name])
        idx = len(self.symbols)
        self.symbols.append(
            ExtractedSymbol(
                name=node.name,
                qualified_name=qualified,
                kind=kind,
                line=node.lineno,
            )
        )
        self.calls.append(ExtractedCallSite(names=[], inherits=inherits))

        prev = self._current_idx
        self._current_idx = idx
        self._scope.append(node.name)
        self.generic_visit(node)
        self._scope.pop()
        self._current_idx = prev

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        bases = [b.id for b in node.bases if isinstance(b, ast.Name)]
        self._enter_symbol(node, "class", bases[0] if bases else None)

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        self._enter_symbol(node, "function", None)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        self._enter_symbol(node, "function", None)

    def visit_Call(self, node: ast.Call) -> None:
        func = node.func
        callee: str | None = None
        if isinstance(func, ast.Name):
            callee = func.id
        elif isinstance(func, ast.Attribute):
            callee = func.attr

        if callee and self._current_idx is not None:
            names = self.calls[self._current_idx].names
            if callee not in names:
                names.append(callee)

        self.generic_visit(node)


def extract_python(source: str, rel_path: str) -> FileExtraction:
    content_hash = hashlib.sha256(source.encode("utf-8")).hexdigest()
    try:
        tree = ast.parse(source, filename=rel_path)
    except SyntaxError as exc:
        return FileExtraction(
            language="python",
            content_hash=content_hash,
            error=f"{exc.msg} (line {exc.lineno})",
        )

    scanner = _PythonAstScanner()
    scanner.visit(tree)
    return FileExtraction(
        language="python",
        content_hash=content_hash,
        symbols=scanner.symbols,
        imports=scanner.imports,
        bindings=scanner.bindings,
        calls=scanner.calls,
    )

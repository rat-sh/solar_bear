import json
import posixpath
import re
from dataclasses import dataclass

JS_EXTENSIONS = ["", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"]

NODE_BUILTINS = {
    "assert",
    "buffer",
    "child_process",
    "cluster",
    "crypto",
    "dgram",
    "dns",
    "events",
    "fs",
    "http",
    "http2",
    "https",
    "module",
    "net",
    "os",
    "path",
    "perf_hooks",
    "process",
    "querystring",
    "readline",
    "stream",
    "string_decoder",
    "timers",
    "tls",
    "tty",
    "url",
    "util",
    "v8",
    "vm",
    "worker_threads",
    "zlib",
}


@dataclass(slots=True)
class TsconfigAlias:
    dir_prefix: str
    paths_base: str
    paths: dict[str, list[str]]


def strip_jsonc(text: str) -> str:
    """String-aware JSONC comment and trailing-comma stripper."""
    out: list[str] = []
    quote = ""
    escaped = False
    i = 0
    length = len(text)

    while i < length:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < length else ""
        if quote:
            out.append(ch)
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == quote:
                quote = ""
            i += 1
            continue

        if ch in {'"', "'"}:
            quote = ch
            out.append(ch)
            i += 1
            continue

        if ch == "/" and nxt == "/":
            while i < length and text[i] != "\n":
                i += 1
            continue

        if ch == "/" and nxt == "*":
            i += 2
            while i < length - 1 and not (text[i] == "*" and text[i + 1] == "/"):
                i += 1
            i += 2
            continue

        if ch in {"}", "]"}:
            joined = re.sub(r",\s*$", "", "".join(out))
            out = [joined]

        out.append(ch)
        i += 1

    return "".join(out)


def parse_tsconfig_aliases(tsconfig_files: dict[str, str]) -> list[TsconfigAlias]:
    aliases: list[TsconfigAlias] = []
    for rel_path, content in tsconfig_files.items():
        try:
            raw = json.loads(strip_jsonc(content))
        except json.JSONDecodeError:
            continue
        if not isinstance(raw, dict):
            continue
        options = raw.get("compilerOptions") or {}
        paths = options.get("paths")
        if not isinstance(paths, dict) or not paths:
            continue

        cfg_dir = posixpath.dirname(rel_path)
        base_url = options.get("baseUrl")
        if isinstance(base_url, str):
            paths_base = posixpath.normpath(posixpath.join(cfg_dir, base_url))
        else:
            paths_base = cfg_dir
        if paths_base == ".":
            paths_base = ""

        aliases.append(TsconfigAlias(dir_prefix=cfg_dir, paths_base=paths_base, paths=paths))

    return sorted(aliases, key=lambda a: len(a.dir_prefix), reverse=True)


def package_name(specifier: str) -> str:
    parts = specifier.split("/")
    if specifier.startswith("@") and len(parts) >= 2:
        return "/".join(parts[:2])
    return parts[0]


def _try_js_candidates(base_path: str, known_files: set[str]) -> str | None:
    norm = posixpath.normpath(base_path).lstrip("/")
    if norm.startswith("./"):
        norm = norm[2:]

    _, ext = posixpath.splitext(norm)
    stem = norm[: -len(ext)] if ext in JS_EXTENSIONS else norm

    for suffix in JS_EXTENSIONS:
        candidates = (
            f"{norm}{suffix}",
            f"{stem}{suffix}",
            posixpath.join(norm, f"index{suffix}"),
        )
        for candidate in candidates:
            cleaned = posixpath.normpath(candidate).lstrip("/")
            if cleaned in known_files:
                return cleaned
    return None


def resolve_js_import(
    from_rel: str,
    specifier: str,
    known_files: set[str],
    aliases: list[TsconfigAlias],
) -> tuple[str | None, bool]:
    """Resolves a JS/TS import.

    Returns (target_rel_path_or_none, looked_local).
    """
    if specifier.startswith(".") or specifier.startswith("/"):
        from_dir = posixpath.dirname(from_rel)
        joined = (
            specifier.lstrip("/")
            if specifier.startswith("/")
            else posixpath.join(from_dir, specifier)
        )
        return _try_js_candidates(joined, known_files), True

    from_dir = posixpath.dirname(from_rel)
    for cfg in aliases:
        in_dir = (
            from_dir == cfg.dir_prefix
            or from_dir.startswith(cfg.dir_prefix + "/")
        )
        if cfg.dir_prefix and not in_dir:
            continue
        for pattern, targets in cfg.paths.items():
            if "*" not in pattern:
                if pattern != specifier:
                    continue
                tail = ""
            else:
                head, rest = pattern.split("*", 1)
                if not specifier.startswith(head) or not specifier.endswith(rest):
                    continue
                if len(specifier) < len(head) + len(rest):
                    continue
                tail = specifier[len(head) : len(specifier) - len(rest) if rest else None]

            for target in targets:
                mapped = target.replace("*", tail)
                full_base = posixpath.join(cfg.paths_base, mapped) if cfg.paths_base else mapped
                hit = _try_js_candidates(full_base, known_files)
                if hit:
                    return hit, True

    return None, False


def resolve_python_import(
    from_rel: str,
    specifier: str,
    known_files: set[str],
) -> tuple[str | None, bool]:
    dot_match = re.match(r"^(\.+)(.*)$", specifier)
    if dot_match:
        dots = len(dot_match.group(1))
        module = dot_match.group(2)
        base = posixpath.dirname(from_rel)
        for _ in range(1, dots):
            base = posixpath.dirname(base)
        looked_local = True
    else:
        base = ""
        module = specifier
        looked_local = False

    parts = [p for p in module.split(".") if p]
    rel_base = posixpath.normpath(posixpath.join(base, *parts)) if (base or parts) else ""
    if rel_base == ".":
        rel_base = ""

    candidates = [f"{rel_base}.py"] if rel_base else []
    candidates.append(posixpath.join(rel_base, "__init__.py") if rel_base else "__init__.py")

    for candidate in candidates:
        cleaned = posixpath.normpath(candidate).lstrip("/")
        if cleaned in known_files:
            return cleaned, True

    return None, looked_local

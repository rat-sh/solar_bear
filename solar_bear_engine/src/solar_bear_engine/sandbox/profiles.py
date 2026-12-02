import re
import shlex
from dataclasses import dataclass
from pathlib import PurePosixPath
from typing import Literal

from solar_bear_engine.sandbox.runner import SandboxFileInput, normalize_relative_path

LanguageId = Literal[
    "python",
    "cpp",
    "c",
    "java",
    "javascript",
    "typescript",
    "postgres",
    "mysql",
    "sqlite",
]

_JAVA_PUBLIC_CLASS_RE = re.compile(r"\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_$]*)\b")
_JAVA_ANY_CLASS_RE = re.compile(r"\bclass\s+([A-Za-z_][A-Za-z0-9_$]*)\b")
_JAVA_IDENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_$]*$")


@dataclass(frozen=True, slots=True)
class RuntimeProfile:
    id: LanguageId
    label: str
    image: str
    extensions: tuple[str, ...]
    allow_exec_scratch: bool = False
    pids_limit: int = 64
    mem_limit: str = "512m"
    timeout_seconds: int = 20

    def to_dict(self) -> dict[str, object]:
        return {
            "id": self.id,
            "label": self.label,
            "image": self.image,
            "extensions": list(self.extensions),
            "allow_exec_scratch": self.allow_exec_scratch,
            "pids_limit": self.pids_limit,
            "mem_limit": self.mem_limit,
            "timeout_seconds": self.timeout_seconds,
        }


RUNTIME_PROFILES: dict[LanguageId, RuntimeProfile] = {
    "python": RuntimeProfile(
        id="python",
        label="Python 3.12",
        image="python:3.12-alpine",
        extensions=(".py",),
    ),
    "cpp": RuntimeProfile(
        id="cpp",
        label="C++20 (g++)",
        image="gcc:14-bookworm",
        extensions=(".cpp", ".cc", ".cxx", ".hpp"),
        allow_exec_scratch=True,
        timeout_seconds=30,
    ),
    "c": RuntimeProfile(
        id="c",
        label="C17 (gcc)",
        image="gcc:14-bookworm",
        extensions=(".c", ".h"),
        allow_exec_scratch=True,
        timeout_seconds=30,
    ),
    "java": RuntimeProfile(
        id="java",
        label="Java 21 (JDK)",
        image="eclipse-temurin:21-jdk-alpine",
        extensions=(".java",),
        allow_exec_scratch=True,
        pids_limit=128,
        mem_limit="768m",
        timeout_seconds=35,
    ),
    "javascript": RuntimeProfile(
        id="javascript",
        label="Node.js 22 (JS)",
        image="node:22-alpine",
        extensions=(".js", ".mjs", ".cjs"),
    ),
    "typescript": RuntimeProfile(
        id="typescript",
        label="Node.js 22 (TS)",
        image="node:22-alpine",
        extensions=(".ts", ".mts"),
    ),
    "postgres": RuntimeProfile(
        id="postgres",
        label="PostgreSQL 16",
        image="postgres:16-alpine",
        extensions=(".sql", ".pgsql"),
        allow_exec_scratch=True,
        pids_limit=128,
        mem_limit="768m",
        timeout_seconds=35,
    ),
    "mysql": RuntimeProfile(
        id="mysql",
        label="MySQL 8 / MariaDB 11",
        image="mariadb:11",
        extensions=(".sql", ".mysql"),
        allow_exec_scratch=True,
        pids_limit=128,
        mem_limit="768m",
        timeout_seconds=45,
    ),
    "sqlite": RuntimeProfile(
        id="sqlite",
        label="SQLite 3",
        image="python:3.12-alpine",
        extensions=(".sql", ".sqlite"),
    ),
}

_EXT_TO_LANGUAGE: dict[str, LanguageId] = {
    ".py": "python",
    ".cpp": "cpp",
    ".cc": "cpp",
    ".cxx": "cpp",
    ".c": "c",
    ".java": "java",
    ".js": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".ts": "typescript",
    ".mts": "typescript",
    ".sql": "postgres",
    ".pgsql": "postgres",
    ".mysql": "mysql",
    ".sqlite": "sqlite",
}


def detect_language(entry_path: str, explicit_language: LanguageId | None = None) -> LanguageId:
    if explicit_language is not None:
        return explicit_language
    suffix = PurePosixPath(entry_path.replace("\\", "/")).suffix.lower()
    if suffix in _EXT_TO_LANGUAGE:
        return _EXT_TO_LANGUAGE[suffix]
    raise ValueError(
        f"Unsupported file extension '{suffix or '(none)'}' for predefined runner; "
        "choose an explicit runtime profile."
    )


def resolve_java_main_class(entry_path: str, source: str) -> str:
    match = _JAVA_PUBLIC_CLASS_RE.search(source) or _JAVA_ANY_CLASS_RE.search(source)
    candidate = match.group(1) if match else PurePosixPath(entry_path).stem
    if not _JAVA_IDENT_RE.match(candidate):
        raise ValueError(f"Invalid Java main class identifier '{candidate}'")
    return candidate


_SQLITE_INLINE_PY = (
    "import sqlite3,sys;"
    "sql=open(sys.argv[1],'r',encoding='utf-8').read();"
    "con=sqlite3.connect(':memory:');"
    "cur=con.cursor();"
    "[("
    "cur.execute(s),"
    "(print(' | '.join(d[0] for d in cur.description)) or "
    "print('-'*40) or "
    "[print(' | '.join(str(v) for v in r)) for r in cur.fetchall()]) "
    "if cur.description else None"
    ") for s in [p.strip() for p in sql.split(';') if p.strip()]];"
    "con.commit()"
)


def build_run_command(
    *,
    language: LanguageId,
    entry_path: str,
    files: list[SandboxFileInput],
) -> tuple[RuntimeProfile, str]:
    rel = normalize_relative_path(entry_path)
    quoted_entry = shlex.quote(f"/workspace/{rel}")
    profile = RUNTIME_PROFILES[language]

    if language == "python":
        return profile, f"python {quoted_entry} < /run_in/stdin.txt"

    if language == "cpp":
        return (
            profile,
            f"g++ -std=c++20 -O2 -Wall -Wextra {quoted_entry} -o /tmp/sol "
            "&& /tmp/sol < /run_in/stdin.txt",
        )

    if language == "c":
        return (
            profile,
            f"gcc -std=c17 -O2 -Wall -Wextra {quoted_entry} -o /tmp/sol "
            "&& /tmp/sol < /run_in/stdin.txt",
        )

    if language == "java":
        entry_source = next(
            (f.content for f in files if normalize_relative_path(f.path) == rel),
            "",
        )
        main_class = resolve_java_main_class(rel, entry_source)
        if main_class != PurePosixPath(rel).stem:
            # Copy source into ephemeral container tmpfs matching public class name
            target_java = shlex.quote(f"/tmp/{main_class}.java")  # nosec B108
            return (
                profile,
                f"mkdir -p /tmp/classes && cp {quoted_entry} {target_java} "
                f"&& javac -d /tmp/classes {target_java} "
                f"&& java -cp /tmp/classes {shlex.quote(main_class)} < /run_in/stdin.txt",
            )
        return (
            profile,
            f"mkdir -p /tmp/classes && javac -d /tmp/classes {quoted_entry} "
            f"&& java -cp /tmp/classes {shlex.quote(main_class)} < /run_in/stdin.txt",
        )

    if language == "javascript":
        return profile, f"node {quoted_entry} < /run_in/stdin.txt"

    if language == "typescript":
        return profile, f"node --experimental-strip-types {quoted_entry} < /run_in/stdin.txt"

    if language == "postgres":
        return (
            profile,
            "su-exec postgres initdb -D /tmp/pgdata >/dev/null && "
            'su-exec postgres pg_ctl -D /tmp/pgdata -l /tmp/pg.log -o "-k /tmp -p 5432" '
            "start >/dev/null && "
            f"psql -h /tmp -U postgres -v ON_ERROR_STOP=1 -f {quoted_entry}; "
            "RC=$?; su-exec postgres pg_ctl -D /tmp/pgdata stop >/dev/null 2>&1 || true; exit $RC",
        )

    if language == "mysql":
        return (
            profile,
            "mkdir -p /tmp/my && "
            "mariadb-install-db --user=mysql --datadir=/tmp/my >/dev/null && "
            "mariadbd --user=mysql --datadir=/tmp/my --socket=/tmp/my.sock "
            "--skip-networking >/tmp/my.log 2>&1 & "
            "PID=$!; i=0; "
            "while ! mariadb-admin --socket=/tmp/my.sock ping --silent 2>/dev/null; do "
            "i=$((i+1)); [ $i -gt 40 ] && cat /tmp/my.log >&2 && kill $PID 2>/dev/null && exit 1; "
            "sleep 0.25; done; "
            f"mariadb --socket=/tmp/my.sock -t < {quoted_entry}; "
            "RC=$?; kill $PID 2>/dev/null || true; exit $RC",
        )

    if language == "sqlite":
        return profile, f"python -c {shlex.quote(_SQLITE_INLINE_PY)} {quoted_entry}"

    raise ValueError(f"Unsupported runtime profile '{language}'")

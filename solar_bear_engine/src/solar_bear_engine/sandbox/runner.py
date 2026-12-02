import hashlib
import json
import tempfile
import time
from contextlib import suppress
from dataclasses import asdict, dataclass
from pathlib import Path, PurePosixPath
from typing import Any, Literal, Protocol, cast

import docker
from docker.errors import DockerException

SandboxMode = Literal["verify", "preview"]


@dataclass(frozen=True, slots=True)
class SandboxFileInput:
    path: str
    content: str


@dataclass(frozen=True, slots=True)
class SandboxIsolationSpec:
    image: str = "node:22-alpine"
    network_mode: Literal["none", "bridge"] = "none"
    nano_cpus: int = 1_000_000_000
    mem_limit: str = "512m"
    pids_limit: int = 64
    timeout_seconds: int = 30
    read_only_root: bool = True
    allow_exec_scratch: bool = False

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


@dataclass(frozen=True, slots=True)
class SandboxExecutionResult:
    passed: bool
    exit_code: int
    stdout: str
    stderr: str
    duration_ms: int
    timed_out: bool


class ContainerHandle(Protocol):
    def wait(self, *, timeout: int | float | None = None) -> dict[str, Any]: ...
    def logs(self, *, stdout: bool = True, stderr: bool = True) -> bytes: ...
    def kill(self) -> None: ...
    def remove(self, *, force: bool = True) -> None: ...


class DockerClientProtocol(Protocol):
    @property
    def containers(self) -> Any: ...


def normalize_relative_path(raw_path: str) -> str:
    clean = raw_path.replace("\\", "/").strip()
    pure = PurePosixPath(clean)
    if (
        not clean
        or pure.is_absolute()
        or ".." in pure.parts
        or clean.startswith("/")
    ):
        raise ValueError(f"Unsafe workspace relative path: '{raw_path}'")
    normalized = "/".join(part for part in pure.parts if part not in ("", "."))
    if not normalized:
        raise ValueError(f"Empty workspace relative path: '{raw_path}'")
    return normalized


def compute_workspace_hashes(files: list[SandboxFileInput]) -> tuple[str, dict[str, str]]:
    """Compute per-file SHA-256 digests and a deterministic composite workspace hash."""
    file_hashes: dict[str, str] = {}
    for item in sorted(files, key=lambda f: f.path):
        rel = normalize_relative_path(item.path)
        digest = hashlib.sha256(item.content.encode("utf-8")).hexdigest()
        file_hashes[rel] = digest

    canonical = json.dumps(file_hashes, sort_keys=True, separators=(",", ":")).encode("utf-8")
    workspace_hash = hashlib.sha256(canonical).hexdigest()
    return workspace_hash, file_hashes


def _stage_workspace(root: Path, files: list[SandboxFileInput]) -> None:
    resolved_root = root.resolve()
    for item in files:
        rel = normalize_relative_path(item.path)
        target = (resolved_root / rel).resolve()
        if not target.is_relative_to(resolved_root):
            raise ValueError(f"Path traversal rejected: '{item.path}'")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(item.content, encoding="utf-8")


def _truncate_output(raw: bytes | str, max_chars: int = 16_000) -> str:
    text = raw.decode("utf-8", errors="replace") if isinstance(raw, bytes) else raw
    if len(text) <= max_chars:
        return text
    return f"{text[:max_chars]}\n...[truncated {len(text) - max_chars} chars]"


def _is_timeout_error(exc: Exception) -> bool:
    if isinstance(exc, TimeoutError):
        return True
    name = type(exc).__name__.lower()
    message = str(exc).lower()
    return "timeout" in name or "timed out" in message or "read timeout" in message


class DockerSandboxRunner:
    """Executes verification commands inside ephemeral, resource-capped Docker containers."""

    def __init__(self, client: DockerClientProtocol | None = None) -> None:
        self._client = client

    def _get_client(self) -> DockerClientProtocol:
        if self._client is not None:
            return self._client
        return cast(DockerClientProtocol, docker.from_env())

    def run(
        self,
        *,
        files: list[SandboxFileInput],
        command: str,
        spec: SandboxIsolationSpec,
        stdin: str = "",
    ) -> SandboxExecutionResult:
        started = time.monotonic()
        with tempfile.TemporaryDirectory(prefix="solar_bear_sbx_") as tmpdir:
            root_dir = Path(tmpdir)
            workspace_dir = root_dir / "ws"
            workspace_dir.mkdir(parents=True, exist_ok=True)
            _stage_workspace(workspace_dir, files)

            stdin_file = root_dir / "stdin.txt"
            stdin_file.write_text(stdin, encoding="utf-8")

            try:
                client = self._get_client()
            except DockerException as exc:
                elapsed_ms = int((time.monotonic() - started) * 1000)
                return SandboxExecutionResult(
                    passed=False,
                    exit_code=-1,
                    stdout="",
                    stderr=f"Docker daemon unavailable: {exc}",
                    duration_ms=elapsed_ms,
                    timed_out=False,
                )

            tmpfs_flags = (
                "rw,nosuid,nodev,size=96m"
                if spec.allow_exec_scratch
                else "rw,noexec,nosuid,size=64m"
            )
            volumes: dict[str, dict[str, str]] = {
                str(workspace_dir): {"bind": "/workspace", "mode": "ro"},
                str(stdin_file): {"bind": "/run_in/stdin.txt", "mode": "ro"},
            }

            container: ContainerHandle | None = None
            try:
                container = client.containers.run(
                    image=spec.image,
                    command=["sh", "-lc", command],
                    detach=True,
                    network_mode=spec.network_mode,
                    volumes=volumes,
                    working_dir="/workspace",
                    read_only=spec.read_only_root,
                    tmpfs={"/tmp": tmpfs_flags},  # nosec B108 - container tmpfs
                    mem_limit=spec.mem_limit,
                    nano_cpus=spec.nano_cpus,
                    pids_limit=spec.pids_limit,
                    cap_drop=["ALL"],
                    security_opt=["no-new-privileges:true"],
                )
                if container is None:
                    raise RuntimeError("Docker failed to return a container handle")
                try:
                    wait_result = container.wait(timeout=spec.timeout_seconds)
                    exit_code = int(wait_result.get("StatusCode", 1))
                    stdout = _truncate_output(container.logs(stdout=True, stderr=False))
                    stderr = _truncate_output(container.logs(stdout=False, stderr=True))
                    elapsed_ms = int((time.monotonic() - started) * 1000)
                    return SandboxExecutionResult(
                        passed=exit_code == 0,
                        exit_code=exit_code,
                        stdout=stdout,
                        stderr=stderr,
                        duration_ms=elapsed_ms,
                        timed_out=False,
                    )
                except Exception as exc:
                    if _is_timeout_error(exc):
                        with suppress(Exception):
                            container.kill()
                        stdout = _truncate_output(container.logs(stdout=True, stderr=False))
                        raw_err = _truncate_output(container.logs(stdout=False, stderr=True))
                        timeout_msg = f"Sandbox execution timed out after {spec.timeout_seconds}s"
                        stderr = f"{raw_err}\n{timeout_msg}".strip()
                        elapsed_ms = int((time.monotonic() - started) * 1000)
                        return SandboxExecutionResult(
                            passed=False,
                            exit_code=124,
                            stdout=stdout,
                            stderr=stderr,
                            duration_ms=elapsed_ms,
                            timed_out=True,
                        )
                    raise
            except DockerException as exc:
                elapsed_ms = int((time.monotonic() - started) * 1000)
                return SandboxExecutionResult(
                    passed=False,
                    exit_code=1,
                    stdout="",
                    stderr=f"Docker execution error: {exc}",
                    duration_ms=elapsed_ms,
                    timed_out=False,
                )
            finally:
                if container is not None:
                    with suppress(Exception):
                        container.remove(force=True)

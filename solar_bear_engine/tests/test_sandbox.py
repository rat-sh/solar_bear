from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from solar_bear_engine.config import Settings, get_settings
from solar_bear_engine.db.models import Base
from solar_bear_engine.db.session import build_engine, get_db, get_session_factory
from solar_bear_engine.main import create_app
from solar_bear_engine.sandbox.runner import (
    DockerSandboxRunner,
    SandboxExecutionResult,
    SandboxFileInput,
    SandboxIsolationSpec,
    compute_workspace_hashes,
)
from solar_bear_engine.sandbox.service import (
    get_receipt,
    submit_verification_job,
    submit_verification_job_isolated,
)


class _FakeContainer:
    def __init__(
        self,
        *,
        status_code: int = 0,
        stdout: bytes = b"all tests passed\n",
        stderr: bytes = b"",
        raise_timeout: bool = False,
    ) -> None:
        self._status_code = status_code
        self._stdout = stdout
        self._stderr = stderr
        self._raise_timeout = raise_timeout
        self.killed = False
        self.removed = False

    def wait(self, *, timeout: int | float | None = None) -> dict[str, Any]:
        assert timeout is not None
        if self._raise_timeout:
            raise TimeoutError("container wait timed out")
        return {"StatusCode": self._status_code}

    def logs(self, *, stdout: bool = True, stderr: bool = True) -> bytes:
        if stdout and not stderr:
            return self._stdout
        if stderr and not stdout:
            return self._stderr
        return self._stdout + self._stderr

    def kill(self) -> None:
        self.killed = True

    def remove(self, *, force: bool = True) -> None:
        self.removed = force


class _FakeContainersAPI:
    def __init__(self, container: _FakeContainer) -> None:
        self.container = container
        self.calls: list[dict[str, Any]] = []

    def run(self, **kwargs: Any) -> _FakeContainer:
        self.calls.append(kwargs)
        return self.container


class _FakeDockerClient:
    def __init__(self, container: _FakeContainer) -> None:
        self.containers = _FakeContainersAPI(container)


def test_sandbox_container_isolation_and_path_safety() -> None:
    fake_container = _FakeContainer(status_code=0, stdout=b"ok\n")
    fake_client = _FakeDockerClient(fake_container)
    runner = DockerSandboxRunner(client=fake_client)

    result = runner.run(
        files=[SandboxFileInput(path="src/index.ts", content="export const ok = true;\n")],
        command="bun test",
        spec=SandboxIsolationSpec(
            image="node:22-alpine",
            network_mode="none",
            nano_cpus=1_000_000_000,
            mem_limit="512m",
            pids_limit=64,
            timeout_seconds=15,
        ),
    )

    assert result.passed is True
    assert result.exit_code == 0
    assert fake_container.removed is True
    assert len(fake_client.containers.calls) == 1

    call = fake_client.containers.calls[0]
    assert call["network_mode"] == "none"
    assert call["read_only"] is True
    assert call["mem_limit"] == "512m"
    assert call["nano_cpus"] == 1_000_000_000
    assert call["pids_limit"] == 64
    assert call["cap_drop"] == ["ALL"]
    assert call["security_opt"] == ["no-new-privileges:true"]
    assert call["working_dir"] == "/workspace"
    mount_spec = next(iter(call["volumes"].values()))
    assert mount_spec == {"bind": "/workspace", "mode": "ro"}

    with pytest.raises(ValueError, match="Unsafe workspace relative path"):
        runner.run(
            files=[SandboxFileInput(path="../escape.txt", content="nope")],
            command="ls",
            spec=SandboxIsolationSpec(),
        )


def test_sandbox_timeout_kills_and_cleans_up_container() -> None:
    fake_container = _FakeContainer(
        stdout=b"partial output",
        stderr=b"waiting...",
        raise_timeout=True,
    )
    fake_client = _FakeDockerClient(fake_container)
    runner = DockerSandboxRunner(client=fake_client)

    result = runner.run(
        files=[SandboxFileInput(path="app.py", content="import time; time.sleep(60)")],
        command="python app.py",
        spec=SandboxIsolationSpec(timeout_seconds=2),
    )

    assert result.passed is False
    assert result.timed_out is True
    assert result.exit_code == 124
    assert "timed out after 2s" in result.stderr
    assert fake_container.killed is True
    assert fake_container.removed is True


class _CountingRunner(DockerSandboxRunner):
    def __init__(self) -> None:
        super().__init__(client=None)
        self.invocations = 0

    def run(
        self,
        *,
        files: list[SandboxFileInput],
        command: str,
        spec: SandboxIsolationSpec,
        stdin: str = "",
    ) -> SandboxExecutionResult:
        self.invocations += 1
        return SandboxExecutionResult(
            passed=True,
            exit_code=0,
            stdout="verified",
            stderr="",
            duration_ms=12,
            timed_out=False,
        )


def test_concurrent_idempotency_and_immutable_receipt(tmp_path: Path) -> None:
    db_url = f"sqlite:///{tmp_path / 'sandbox_concurrency.db'}"
    engine = build_engine(db_url)
    Base.metadata.create_all(bind=engine)
    session_factory = get_session_factory(db_url)

    runner = _CountingRunner()
    files = [SandboxFileInput(path="main.py", content="print('hello')\n")]

    def submit_one(_: int) -> str:
        receipt = submit_verification_job_isolated(
            session_factory=session_factory,
            project_id="proj-concurrent",
            files=files,
            command="pytest",
            idempotency_key="idem-key-123",
            runner=runner,
        )
        return receipt.receipt_id

    with ThreadPoolExecutor(max_workers=6) as pool:
        receipt_ids = list(pool.map(submit_one, range(6)))

    assert len(set(receipt_ids)) == 1
    assert runner.invocations == 1

    with session_factory() as db:
        stored = get_receipt(db, receipt_ids[0])
        assert stored is not None
        assert stored.status == "passed"
        expected_hash, expected_files = compute_workspace_hashes(files)
        assert stored.workspace_hash == expected_hash
        assert stored.file_hashes == expected_files

        # Replay with same idempotency key never re-invokes container
        replayed = submit_verification_job(
            db=db,
            project_id="proj-concurrent",
            files=files,
            command="pytest",
            idempotency_key="idem-key-123",
            runner=runner,
        )
        assert replayed.replayed is True
        assert replayed.receipt_id == receipt_ids[0]
        assert runner.invocations == 1


def test_sandbox_http_api_and_auth(tmp_path: Path) -> None:
    db_url = f"sqlite:///{tmp_path / 'sandbox_api.db'}"
    engine = build_engine(db_url)
    Base.metadata.create_all(bind=engine)
    session_factory = get_session_factory(db_url)

    test_settings = Settings(database_url=db_url, dev_api_token="sbx-secret")
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: test_settings

    def override_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    headers = {"Authorization": "Bearer sbx-secret", "Idempotency-Key": "req-abc"}

    with TestClient(app) as client:
        unauth = client.post(
            "/v1/sandbox/verify",
            json={"project_id": "p1", "files": [], "command": "echo hi"},
        )
        assert unauth.status_code == 401

        resp = client.post(
            "/v1/sandbox/verify",
            headers=headers,
            json={
                "project_id": "p1",
                "files": [{"path": "package.json", "content": '{"name":"demo"}'}],
                "command": "node -v",
                "mode": "verify",
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["network_mode"] == "none"
        assert body["idempotency_key"] == "req-abc"
        assert body["replayed"] is False
        receipt_id = body["receipt_id"]

        # Second identical Idempotency-Key replays existing immutable receipt
        replay_resp = client.post(
            "/v1/sandbox/verify",
            headers=headers,
            json={
                "project_id": "p1",
                "files": [{"path": "package.json", "content": '{"name":"demo"}'}],
                "command": "node -v",
            },
        )
        assert replay_resp.status_code == 200
        assert replay_resp.json()["receipt_id"] == receipt_id
        assert replay_resp.json()["replayed"] is True

        fetch_resp = client.get(f"/v1/sandbox/receipts/{receipt_id}", headers=headers)
        assert fetch_resp.status_code == 200
        assert fetch_resp.json()["workspace_hash"] == body["workspace_hash"]

        list_resp = client.get("/v1/sandbox/receipts?project_id=p1", headers=headers)
        assert list_resp.status_code == 200
        assert len(list_resp.json()["receipts"]) == 1

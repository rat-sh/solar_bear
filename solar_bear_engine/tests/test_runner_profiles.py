from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from solar_bear_engine.config import Settings, get_settings
from solar_bear_engine.db.models import Base
from solar_bear_engine.db.session import build_engine, get_db, get_session_factory
from solar_bear_engine.main import create_app
from solar_bear_engine.sandbox.profiles import (
    build_run_command,
    detect_language,
    resolve_java_main_class,
)
from solar_bear_engine.sandbox.runner import (
    DockerSandboxRunner,
    SandboxFileInput,
    SandboxIsolationSpec,
)


class _StubContainer:
    def wait(self, *, timeout: int | float | None = None) -> dict[str, Any]:
        assert timeout is not None
        return {"StatusCode": 0}

    def logs(self, *, stdout: bool = True, stderr: bool = True) -> bytes:
        return b"42\n" if stdout and not stderr else b""

    def kill(self) -> None:
        return None

    def remove(self, *, force: bool = True) -> None:
        return None


class _StubContainersAPI:
    def __init__(self, container: _StubContainer) -> None:
        self.container = container
        self.calls: list[dict[str, Any]] = []

    def run(self, **kwargs: Any) -> _StubContainer:
        self.calls.append(kwargs)
        return self.container


class _StubDockerClient:
    def __init__(self, container: _StubContainer) -> None:
        self.containers = _StubContainersAPI(container)


def test_detect_language_and_build_commands() -> None:
    assert detect_language("dsa/two_sum.cpp") == "cpp"
    assert detect_language("dsa/main.c") == "c"
    assert detect_language("Solution.java") == "java"
    assert detect_language("solve.py") == "python"
    assert detect_language("queries.sql") == "postgres"
    assert detect_language("queries.sql", explicit_language="mysql") == "mysql"
    assert detect_language("queries.sql", explicit_language="sqlite") == "sqlite"

    cpp_profile, cpp_cmd = build_run_command(
        language="cpp",
        entry_path="dsa/two_sum.cpp",
        files=[SandboxFileInput(path="dsa/two_sum.cpp", content="int main(){return 0;}")],
    )
    assert cpp_profile.allow_exec_scratch is True
    assert "g++ -std=c++20 -O2" in cpp_cmd
    assert "/run_in/stdin.txt" in cpp_cmd

    java_files = [
        SandboxFileInput(
            path="Main.java",
            content="public class Solution { public static void main(String[] a){} }",
        )
    ]
    assert resolve_java_main_class("Main.java", java_files[0].content) == "Solution"
    java_profile, java_cmd = build_run_command(
        language="java",
        entry_path="Main.java",
        files=java_files,
    )
    assert java_profile.pids_limit == 128
    assert "javac -d /tmp/classes" in java_cmd
    assert "java -cp /tmp/classes Solution" in java_cmd

    pg_profile, pg_cmd = build_run_command(
        language="postgres",
        entry_path="query.sql",
        files=[SandboxFileInput(path="query.sql", content="SELECT 1;")],
    )
    assert pg_profile.image == "postgres:16-alpine"
    assert "psql -h /tmp -U postgres -v ON_ERROR_STOP=1 -f /workspace/query.sql" in pg_cmd

    my_profile, my_cmd = build_run_command(
        language="mysql",
        entry_path="query.sql",
        files=[SandboxFileInput(path="query.sql", content="SELECT 1;")],
    )
    assert my_profile.image == "mariadb:11"
    assert "mariadb --socket=/tmp/my.sock -t < /workspace/query.sql" in my_cmd

    with pytest.raises(ValueError, match="Unsupported file extension"):
        detect_language("notes.txt")


def test_runner_stages_stdin_and_allows_exec_scratch_for_compiled_code() -> None:
    fake_container = _StubContainer()
    fake_client = _StubDockerClient(fake_container)
    runner = DockerSandboxRunner(client=fake_client)

    res = runner.run(
        files=[SandboxFileInput(path="solve.cpp", content="int main(){}")],
        command="g++ /workspace/solve.cpp -o /tmp/sol && /tmp/sol < /run_in/stdin.txt",
        spec=SandboxIsolationSpec(
            image="gcc:14-bookworm",
            allow_exec_scratch=True,
        ),
        stdin="6 7\n",
    )

    assert res.passed is True
    call = fake_client.containers.calls[0]
    assert call["network_mode"] == "none"
    assert "noexec" not in call["tmpfs"]["/tmp"]
    bind_targets = {spec["bind"]: spec["mode"] for spec in call["volumes"].values()}
    assert bind_targets == {"/workspace": "ro", "/run_in/stdin.txt": "ro"}


def test_sandbox_profiles_and_run_endpoints(tmp_path: Path) -> None:
    db_url = f"sqlite:///{tmp_path / 'runner_api.db'}"
    engine = build_engine(db_url)
    Base.metadata.create_all(bind=engine)
    session_factory = get_session_factory(db_url)

    test_settings = Settings(database_url=db_url, dev_api_token="run-secret")
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: test_settings

    def override_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    headers = {"Authorization": "Bearer run-secret"}

    with TestClient(app) as client:
        profiles_resp = client.get("/v1/sandbox/profiles", headers=headers)
        assert profiles_resp.status_code == 200
        ids = {p["id"] for p in profiles_resp.json()["profiles"]}
        assert {"python", "cpp", "c", "java", "postgres", "mysql", "sqlite"}.issubset(ids)

        run_resp = client.post(
            "/v1/sandbox/run",
            headers=headers,
            json={
                "project_id": "dsa-1",
                "entry_path": "sol.py",
                "files": [{"path": "sol.py", "content": "print(input())"}],
                "stdin": "hello dsa\n",
            },
        )
        assert run_resp.status_code == 200
        body = run_resp.json()
        assert body["language"] == "python"
        assert body["image"] == "python:3.12-alpine"
        assert body["network_mode"] == "none"
        assert "receipt_id" in body

        bad_resp = client.post(
            "/v1/sandbox/run",
            headers=headers,
            json={
                "project_id": "dsa-1",
                "entry_path": "readme.txt",
                "files": [{"path": "readme.txt", "content": "hi"}],
            },
        )
        assert bad_resp.status_code == 400

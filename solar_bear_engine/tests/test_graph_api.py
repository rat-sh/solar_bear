from pathlib import Path

from fastapi.testclient import TestClient

from solar_bear_engine.config import Settings, get_settings
from solar_bear_engine.db.models import Base
from solar_bear_engine.db.session import build_engine, get_db, get_session_factory
from solar_bear_engine.main import create_app


def test_graph_api_end_to_end(tmp_path: Path) -> None:
    db_url = f"sqlite:///{tmp_path / 'api.db'}"
    engine = build_engine(db_url)
    Base.metadata.create_all(bind=engine)
    session_factory = get_session_factory(db_url)

    test_settings = Settings(database_url=db_url, dev_api_token="api-secret")
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: test_settings

    def override_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    headers = {"Authorization": "Bearer api-secret"}

    with TestClient(app) as client:
        # Unauthenticated request must fail closed
        assert (
            client.post(
                "/v1/index/snapshot",
                json={"project_id": "p1", "files": []},
            ).status_code
            == 401
        )

        idx_resp = client.post(
            "/v1/index/snapshot",
            headers=headers,
            json={
                "project_id": "p1",
                "files": [
                    {
                        "path": "src/auth.ts",
                        "content": "export function verifyJwt() { return true; }\n",
                    },
                    {
                        "path": "src/api.ts",
                        "content": (
                            'import { verifyJwt } from "./auth";\n'
                            "export function handleReq() { return verifyJwt(); }\n"
                        ),
                    },
                ],
            },
        )
        assert idx_resp.status_code == 200
        assert idx_resp.json()["extracted_count"] == 2

        impact = client.get(
            "/v1/impact",
            headers=headers,
            params={"project_id": "p1", "path": "src/auth.ts"},
        )
        assert impact.status_code == 200
        assert impact.json()["count"] == 1
        assert impact.json()["results"][0]["path"] == "src/api.ts"

        callers = client.get(
            "/v1/callers",
            headers=headers,
            params={"project_id": "p1", "ref": "verifyJwt"},
        )
        assert callers.status_code == 200
        assert callers.json()["results"][0]["name"] == "handleReq"

        callees = client.get(
            "/v1/callees",
            headers=headers,
            params={"project_id": "p1", "ref": "handleReq"},
        )
        assert callees.status_code == 200
        assert callees.json()["results"][0]["name"] == "verifyJwt"

        defines = client.get(
            "/v1/defines",
            headers=headers,
            params={"project_id": "p1", "path": "src"},
        )
        assert defines.status_code == 200
        assert len(defines.json()["results"]) == 2

        scope = client.get(
            "/v1/scope",
            headers=headers,
            params={"project_id": "p1", "path": "src"},
        )
        assert scope.status_code == 200
        assert scope.json()["files"] == 2

        search = client.get(
            "/v1/search",
            headers=headers,
            params={"project_id": "p1", "q": "verify"},
        )
        assert search.status_code == 200
        assert search.json()["results"][0]["name"] == "verifyJwt"

        dep_path = client.get(
            "/v1/path",
            headers=headers,
            params={"project_id": "p1", "from_ref": "src/api.ts", "to_ref": "src/auth.ts"},
        )
        assert dep_path.status_code == 200
        assert dep_path.json()["found"] is True
        assert len(dep_path.json()["steps"]) == 1

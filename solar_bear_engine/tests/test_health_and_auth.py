from pathlib import Path

from fastapi import Depends
from fastapi.testclient import TestClient

from solar_bear_engine.auth import hash_token, verify_api_token
from solar_bear_engine.config import Settings, get_settings
from solar_bear_engine.db.models import Base
from solar_bear_engine.db.session import build_engine, get_db, get_session_factory
from solar_bear_engine.main import create_app


def test_health_ready_and_sha256_auth(tmp_path: Path) -> None:
    db_url = f"sqlite:///{tmp_path / 'test.db'}"
    engine = build_engine(db_url)
    Base.metadata.create_all(bind=engine)
    session_factory = get_session_factory(db_url)

    test_settings = Settings(database_url=db_url, dev_api_token="secret-token")
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: test_settings

    def override_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db

    @app.get("/protected")
    def protected(token_hash: str = Depends(verify_api_token)) -> dict[str, str]:
        return {"token_hash": token_hash}

    with TestClient(app) as client:
        assert client.get("/healthz").json() == {
            "status": "ok",
            "service": "solar-bear-engine",
        }
        ready = client.get("/readyz")
        assert ready.status_code == 200
        assert ready.json()["database"] == "ok"

        assert client.get("/protected").status_code == 401
        assert (
            client.get("/protected", headers={"Authorization": "Bearer wrong"}).status_code
            == 401
        )

        ok_resp = client.get(
            "/protected", headers={"Authorization": "Bearer secret-token"}
        )
        assert ok_resp.status_code == 200
        assert ok_resp.json()["token_hash"] == hash_token("secret-token")

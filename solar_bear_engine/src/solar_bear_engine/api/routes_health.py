from fastapi import APIRouter, Depends, Response, status
from redis import Redis
from sqlalchemy import text
from sqlalchemy.orm import Session

from solar_bear_engine.config import Settings, get_settings
from solar_bear_engine.db.session import get_db

router = APIRouter(tags=["health"])


@router.get("/healthz")
def healthz() -> dict[str, str]:
    """Liveness probe."""
    return {"status": "ok", "service": "solar-bear-engine"}


@router.get("/readyz")
def readyz(
    response: Response,
    db: Session = Depends(get_db),  # noqa: B008
    settings: Settings = Depends(get_settings),  # noqa: B008
) -> dict[str, str]:
    """Readiness probe checking database and optional Valkey connectivity."""
    checks: dict[str, str] = {"database": "ok"}

    try:
        db.execute(text("SELECT 1"))
    except Exception:
        checks["database"] = "unavailable"
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    if settings.valkey_url:
        try:
            client = Redis.from_url(settings.valkey_url, socket_timeout=1.5)
            client.ping()
            checks["valkey"] = "ok"
        except Exception:
            checks["valkey"] = "unavailable"
            response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    else:
        checks["valkey"] = "skipped"

    overall = (
        "ready" if response.status_code != status.HTTP_503_SERVICE_UNAVAILABLE else "degraded"
    )
    return {"status": overall, **checks}

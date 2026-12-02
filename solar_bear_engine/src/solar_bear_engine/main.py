from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from solar_bear_engine.api.routes_graph import router as graph_router
from solar_bear_engine.api.routes_health import router as health_router
from solar_bear_engine.api.routes_sandbox import router as sandbox_router
from solar_bear_engine.config import get_settings
from solar_bear_engine.db.models import Base
from solar_bear_engine.db.session import build_engine


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    if settings.database_url.startswith("sqlite"):
        engine = build_engine(settings.database_url)
        Base.metadata.create_all(bind=engine)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Solar Bear Code Intelligence Engine",
        version="0.1.0",
        lifespan=lifespan,
    )
    app.include_router(health_router)
    app.include_router(graph_router)
    app.include_router(sandbox_router)
    return app


app = create_app()

# Solar Bear Engine

Python 3.12 + FastAPI code intelligence microservice powering blast-radius analysis, caller/callee tracing, incremental Python AST + tree-sitter JS/TS graph indexing, and shortest dependency paths for **Solar Bear IDE**.

## Local Development (`uv`)

```bash
cd solar_bear_engine
uv sync --group dev
uv run alembic upgrade head
uv run uvicorn solar_bear_engine.main:app --reload --port 8000
```

## Quality Checks

```bash
uv run ruff check .
uv run mypy src
uv run pytest
uv run bandit -r src -q
```

## Docker Compose Stack (`api` + `postgres` + `valkey` + `nginx`)

```bash
cd solar_bear_engine
cp .env.example .env
docker compose up --build -d
curl http://localhost:8080/healthz
```

`nginx` listens on `ENGINE_PORT` (default `8080`) with rate limiting (`30r/s`, burst `60`) and security headers, while `api` runs Alembic migrations (`alembic upgrade head`) on boot before serving `uvicorn`.

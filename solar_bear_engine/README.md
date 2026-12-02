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

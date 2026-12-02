import hashlib
import hmac
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from solar_bear_engine.config import Settings, get_settings
from solar_bear_engine.db.models import ApiToken
from solar_bear_engine.db.session import get_db


def hash_token(raw_token: str) -> str:
    """Computes the lowercase SHA-256 hex digest for an API bearer token."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def verify_api_token(
    authorization: Annotated[str | None, Header()] = None,
    settings: Settings = Depends(get_settings),  # noqa: B008
    db: Session = Depends(get_db),  # noqa: B008
) -> str:
    """Validates Bearer tokens via constant-time SHA-256 digest comparison."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Bearer token",
        )

    raw_token = authorization.removeprefix("Bearer ").strip()
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Empty Bearer token",
        )

    candidate_hash = hash_token(raw_token)
    for expected in settings.configured_token_hashes():
        if hmac.compare_digest(candidate_hash, expected):
            return candidate_hash

    db_token = db.scalar(
        select(ApiToken).where(
            ApiToken.token_hash_sha256 == candidate_hash,
            ApiToken.is_active.is_(True),
        )
    )
    if db_token is not None:
        return candidate_hash

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid API token",
    )

from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from solar_bear_engine.auth import verify_api_token
from solar_bear_engine.db.session import get_db
from solar_bear_engine.sandbox.profiles import RUNTIME_PROFILES, LanguageId
from solar_bear_engine.sandbox.runner import SandboxFileInput
from solar_bear_engine.sandbox.service import (
    get_receipt,
    list_receipts,
    submit_code_run,
    submit_verification_job,
)

router = APIRouter(
    prefix="/v1/sandbox",
    tags=["sandbox"],
    dependencies=[Depends(verify_api_token)],
)


class SandboxFileSchema(BaseModel):
    path: str = Field(min_length=1)
    content: str = ""


class SandboxVerifyRequest(BaseModel):
    project_id: str = Field(min_length=1, max_length=128)
    files: list[SandboxFileSchema]
    command: str = Field(min_length=1, max_length=512)
    mode: Literal["verify", "preview"] = "verify"
    image: str = Field(default="node:22-alpine", min_length=1, max_length=256)
    timeout_seconds: int = Field(default=30, ge=1, le=180)


class SandboxRunRequest(BaseModel):
    project_id: str = Field(min_length=1, max_length=128)
    files: list[SandboxFileSchema]
    entry_path: str = Field(min_length=1, max_length=512)
    language: LanguageId | None = None
    stdin: str = Field(default="", max_length=65_536)
    timeout_seconds: int | None = Field(default=None, ge=1, le=180)


@router.get("/profiles")
def get_runtime_profiles() -> dict[str, object]:
    return {
        "profiles": [profile.to_dict() for profile in RUNTIME_PROFILES.values()],
    }


@router.post("/run")
def run_code_in_sandbox(
    payload: SandboxRunRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    try:
        resolved_lang, receipt = submit_code_run(
            db=db,
            project_id=payload.project_id,
            files=[SandboxFileInput(path=f.path, content=f.content) for f in payload.files],
            entry_path=payload.entry_path,
            language=payload.language,
            stdin=payload.stdin,
            idempotency_key=idempotency_key,
            timeout_seconds=payload.timeout_seconds,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    return {**receipt.to_dict(), "language": resolved_lang}


@router.post("/verify")
def verify_in_sandbox(
    payload: SandboxVerifyRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    try:
        receipt = submit_verification_job(
            db=db,
            project_id=payload.project_id,
            files=[SandboxFileInput(path=f.path, content=f.content) for f in payload.files],
            command=payload.command,
            idempotency_key=idempotency_key,
            mode=payload.mode,
            image=payload.image,
            timeout_seconds=payload.timeout_seconds,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    return receipt.to_dict()


@router.get("/receipts/{receipt_id}")
def read_receipt(
    receipt_id: str,
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    receipt = get_receipt(db, receipt_id)
    if receipt is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Verification receipt '{receipt_id}' not found",
        )
    return receipt.to_dict()


@router.get("/receipts")
def read_project_receipts(
    project_id: str = Query(..., min_length=1),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),  # noqa: B008
) -> dict[str, object]:
    items = list_receipts(db, project_id=project_id, limit=limit)
    return {"project_id": project_id, "receipts": [item.to_dict() for item in items]}

import hashlib
import json
import uuid
from dataclasses import dataclass
from typing import Literal

from sqlalchemy import desc, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from solar_bear_engine.db.models import VerificationReceipt, utc_now
from solar_bear_engine.sandbox.profiles import (
    LanguageId,
    build_run_command,
    detect_language,
)
from solar_bear_engine.sandbox.runner import (
    DockerSandboxRunner,
    SandboxFileInput,
    SandboxIsolationSpec,
    SandboxMode,
    compute_workspace_hashes,
)


@dataclass(frozen=True, slots=True)
class ReceiptPayload:
    receipt_id: str
    project_id: str
    idempotency_key: str
    status: str
    command: str
    image: str
    network_mode: str
    workspace_hash: str
    file_hashes: dict[str, str]
    isolation_spec: dict[str, object]
    exit_code: int | None
    stdout: str
    stderr: str
    duration_ms: int | None
    timed_out: bool
    created_at: str
    completed_at: str | None
    replayed: bool = False

    def to_dict(self) -> dict[str, object]:
        return {
            "receipt_id": self.receipt_id,
            "project_id": self.project_id,
            "idempotency_key": self.idempotency_key,
            "status": self.status,
            "command": self.command,
            "image": self.image,
            "network_mode": self.network_mode,
            "workspace_hash": self.workspace_hash,
            "file_hashes": self.file_hashes,
            "isolation_spec": self.isolation_spec,
            "exit_code": self.exit_code,
            "stdout": self.stdout,
            "stderr": self.stderr,
            "duration_ms": self.duration_ms,
            "timed_out": self.timed_out,
            "created_at": self.created_at,
            "completed_at": self.completed_at,
            "replayed": self.replayed,
        }


def _serialize_receipt(model: VerificationReceipt, *, replayed: bool = False) -> ReceiptPayload:
    return ReceiptPayload(
        receipt_id=model.receipt_id,
        project_id=model.project_id,
        idempotency_key=model.idempotency_key,
        status=model.status,
        command=model.command,
        image=model.image,
        network_mode=model.network_mode,
        workspace_hash=model.workspace_hash,
        file_hashes=json.loads(model.file_hashes_json),
        isolation_spec=json.loads(model.isolation_spec_json),
        exit_code=model.exit_code,
        stdout=model.stdout,
        stderr=model.stderr,
        duration_ms=model.duration_ms,
        timed_out=model.timed_out,
        created_at=model.created_at.isoformat(),
        completed_at=model.completed_at.isoformat() if model.completed_at else None,
        replayed=replayed,
    )


def build_default_idempotency_key(project_id: str, command: str, workspace_hash: str) -> str:
    raw = f"{project_id}:{command}:{workspace_hash}".encode()
    return f"auto-{hashlib.sha256(raw).hexdigest()[:32]}"


def _find_by_idempotency(
    db: Session, project_id: str, idempotency_key: str
) -> VerificationReceipt | None:
    return db.scalar(
        select(VerificationReceipt).where(
            VerificationReceipt.project_id == project_id,
            VerificationReceipt.idempotency_key == idempotency_key,
        )
    )


def submit_verification_job(
    *,
    db: Session,
    project_id: str,
    files: list[SandboxFileInput],
    command: str,
    idempotency_key: str | None = None,
    mode: SandboxMode = "verify",
    image: str = "node:22-alpine",
    timeout_seconds: int = 30,
    runner: DockerSandboxRunner | None = None,
) -> ReceiptPayload:
    """Create or replay an idempotent verification receipt and execute inside Docker."""
    workspace_hash, file_hashes = compute_workspace_hashes(files)
    effective_key = (
        idempotency_key.strip()
        if idempotency_key and idempotency_key.strip()
        else build_default_idempotency_key(project_id, command, workspace_hash)
    )

    existing = _find_by_idempotency(db, project_id, effective_key)
    if existing is not None:
        return _serialize_receipt(existing, replayed=True)

    network_mode: Literal["none", "bridge"] = "bridge" if mode == "preview" else "none"
    spec = SandboxIsolationSpec(
        image=image,
        network_mode=network_mode,
        timeout_seconds=timeout_seconds,
    )

    receipt = VerificationReceipt(
        receipt_id=uuid.uuid4().hex,
        project_id=project_id,
        idempotency_key=effective_key,
        status="queued",
        command=command,
        image=spec.image,
        network_mode=spec.network_mode,
        workspace_hash=workspace_hash,
        file_hashes_json=json.dumps(file_hashes, sort_keys=True),
        isolation_spec_json=json.dumps(spec.to_dict(), sort_keys=True),
    )

    try:
        db.add(receipt)
        db.commit()
        db.refresh(receipt)
    except IntegrityError:
        db.rollback()
        winner = _find_by_idempotency(db, project_id, effective_key)
        if winner is not None:
            return _serialize_receipt(winner, replayed=True)
        raise

    # Guard immutability: never re-run once completed
    if receipt.status in ("passed", "failed"):
        return _serialize_receipt(receipt, replayed=True)

    receipt.status = "running"
    db.commit()

    active_runner = runner or DockerSandboxRunner()
    result = active_runner.run(files=files, command=command, spec=spec)

    receipt.status = "passed" if result.passed else "failed"
    receipt.exit_code = result.exit_code
    receipt.stdout = result.stdout
    receipt.stderr = result.stderr
    receipt.duration_ms = result.duration_ms
    receipt.timed_out = result.timed_out
    receipt.completed_at = utc_now()
    db.commit()
    db.refresh(receipt)
    return _serialize_receipt(receipt, replayed=False)


def submit_verification_job_isolated(
    *,
    session_factory: sessionmaker[Session],
    project_id: str,
    files: list[SandboxFileInput],
    command: str,
    idempotency_key: str | None = None,
    mode: SandboxMode = "verify",
    image: str = "node:22-alpine",
    timeout_seconds: int = 30,
    runner: DockerSandboxRunner | None = None,
) -> ReceiptPayload:
    """Thread-safe wrapper opening an isolated SQLAlchemy session per job submission."""
    with session_factory() as db:
        return submit_verification_job(
            db=db,
            project_id=project_id,
            files=files,
            command=command,
            idempotency_key=idempotency_key,
            mode=mode,
            image=image,
            timeout_seconds=timeout_seconds,
            runner=runner,
        )


def get_receipt(db: Session, receipt_id: str) -> ReceiptPayload | None:
    record = db.scalar(
        select(VerificationReceipt).where(VerificationReceipt.receipt_id == receipt_id)
    )
    return _serialize_receipt(record) if record else None


def list_receipts(db: Session, project_id: str, limit: int = 20) -> list[ReceiptPayload]:
    records = db.scalars(
        select(VerificationReceipt)
        .where(VerificationReceipt.project_id == project_id)
        .order_by(desc(VerificationReceipt.id))
        .limit(limit)
    )
    return [_serialize_receipt(r) for r in records]


def submit_code_run(
    *,
    db: Session,
    project_id: str,
    files: list[SandboxFileInput],
    entry_path: str,
    language: LanguageId | None = None,
    stdin: str = "",
    idempotency_key: str | None = None,
    timeout_seconds: int | None = None,
    runner: DockerSandboxRunner | None = None,
) -> tuple[LanguageId, ReceiptPayload]:
    """Resolve predefined DSA/SQL runtime profile, execute with stdin, and record receipt."""
    resolved_lang = detect_language(entry_path, language)
    profile, command = build_run_command(
        language=resolved_lang,
        entry_path=entry_path,
        files=files,
    )
    effective_timeout = timeout_seconds if timeout_seconds is not None else profile.timeout_seconds
    workspace_hash, file_hashes = compute_workspace_hashes(files)
    effective_key = (
        idempotency_key.strip()
        if idempotency_key and idempotency_key.strip()
        else f"run-{uuid.uuid4().hex[:24]}"
    )

    existing = _find_by_idempotency(db, project_id, effective_key)
    if existing is not None:
        return resolved_lang, _serialize_receipt(existing, replayed=True)

    spec = SandboxIsolationSpec(
        image=profile.image,
        network_mode="none",
        mem_limit=profile.mem_limit,
        pids_limit=profile.pids_limit,
        timeout_seconds=effective_timeout,
        allow_exec_scratch=profile.allow_exec_scratch,
    )

    receipt = VerificationReceipt(
        receipt_id=uuid.uuid4().hex,
        project_id=project_id,
        idempotency_key=effective_key,
        status="queued",
        command=command,
        image=spec.image,
        network_mode=spec.network_mode,
        workspace_hash=workspace_hash,
        file_hashes_json=json.dumps(file_hashes, sort_keys=True),
        isolation_spec_json=json.dumps(spec.to_dict(), sort_keys=True),
    )

    try:
        db.add(receipt)
        db.commit()
        db.refresh(receipt)
    except IntegrityError:
        db.rollback()
        winner = _find_by_idempotency(db, project_id, effective_key)
        if winner is not None:
            return resolved_lang, _serialize_receipt(winner, replayed=True)
        raise

    receipt.status = "running"
    db.commit()

    active_runner = runner or DockerSandboxRunner()
    result = active_runner.run(files=files, command=command, spec=spec, stdin=stdin)

    receipt.status = "passed" if result.passed else "failed"
    receipt.exit_code = result.exit_code
    receipt.stdout = result.stdout
    receipt.stderr = result.stderr
    receipt.duration_ms = result.duration_ms
    receipt.timed_out = result.timed_out
    receipt.completed_at = utc_now()
    db.commit()
    db.refresh(receipt)
    return resolved_lang, _serialize_receipt(receipt, replayed=False)

"""Record CRUD, timeline history, version comparison, and safe restore endpoints."""

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog, RecordVersion, TrackedRecord, User
from app.schemas import (
    ColumnDefinitionOut,
    CompareRequest,
    CompareResponseOut,
    CreateRecordRequest,
    DeleteRecordRequest,
    DiffFieldOut,
    LockToggleRequest,
    RecordDetailOut,
    RecordVersionOut,
    RestoreExecuteRequest,
    RestoreExecuteResponseOut,
    RestorePreviewOut,
    RestorePreviewRequest,
    SafetyCheckOut,
    TrackedRecordOut,
    UpdateRecordRequest,
)
from app.security import TABLE_REGISTRY, get_current_user, has_permission
from app.services.diff_service import compute_snapshot_diff
from app.services.version_service import (
    build_restore_preview,
    create_tracked_record,
    execute_safe_restore,
    serialize_tracked_record,
    soft_delete_tracked_record,
    update_tracked_record,
)

router = APIRouter(prefix="/api", tags=["Records & Time Machine"])


def _get_record_or_404(db: Session, record_id: int) -> TrackedRecord:
    record = db.query(TrackedRecord).filter(TrackedRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tracked record not found.")
    return record


@router.get("/records/{record_id}", response_model=RecordDetailOut)
def get_record_detail(record_id: int, db: Session = Depends(get_db)) -> RecordDetailOut:
    record = _get_record_or_404(db, record_id)
    versions = (
        db.query(RecordVersion)
        .filter(RecordVersion.tracked_record_id == record.id)
        .order_by(RecordVersion.version_number.asc())
        .all()
    )
    columns = TABLE_REGISTRY[record.table_name]["columns"]
    return RecordDetailOut(
        record=TrackedRecordOut(**serialize_tracked_record(db, record)),
        columns=[ColumnDefinitionOut(**col) for col in columns],
        versions=[RecordVersionOut.model_validate(v) for v in versions],
    )


@router.post("/tables/{table_name}/records", response_model=TrackedRecordOut, status_code=status.HTTP_201_CREATED)
def create_record(
    table_name: str,
    payload: CreateRecordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TrackedRecordOut:
    record = create_tracked_record(
        db,
        user=current_user,
        table_name=table_name,
        raw_data=payload.data,
        reason=payload.reason,
    )
    return TrackedRecordOut(**serialize_tracked_record(db, record))


@router.patch("/records/{record_id}", response_model=TrackedRecordOut)
def update_record(
    record_id: int,
    payload: UpdateRecordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TrackedRecordOut:
    record = update_tracked_record(
        db,
        user=current_user,
        record_id=record_id,
        raw_data=payload.data,
        reason=payload.reason,
        expected_version=payload.expected_version,
    )
    return TrackedRecordOut(**serialize_tracked_record(db, record))


@router.delete("/records/{record_id}", response_model=TrackedRecordOut)
def soft_delete_record(
    record_id: int,
    payload: DeleteRecordRequest | None = Body(default=None),
    reason: str | None = Query(default=None),
    expected_version: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TrackedRecordOut:
    effective_reason = payload.reason if payload else (reason or "")
    effective_version = payload.expected_version if payload else expected_version
    if len(effective_reason.strip()) < 3 or effective_version is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Both 'reason' (min 3 chars) and 'expected_version' are required for soft delete.",
        )
    record = soft_delete_tracked_record(
        db,
        user=current_user,
        record_id=record_id,
        reason=effective_reason,
        expected_version=effective_version,
    )
    return TrackedRecordOut(**serialize_tracked_record(db, record))


@router.post("/records/{record_id}/lock", response_model=TrackedRecordOut)
def toggle_record_lock(
    record_id: int,
    payload: LockToggleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TrackedRecordOut:
    record = _get_record_or_404(db, record_id)
    if not has_permission(current_user, "manage_locks"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Administrators can change governance lock status.",
        )
    record.is_locked = payload.is_locked
    record.lock_reason = payload.lock_reason if payload.is_locked else None
    db.add(
        AuditLog(
            user_id=current_user.id,
            user_name=current_user.name,
            user_role=current_user.role,
            action="RECORD_LOCKED" if payload.is_locked else "RECORD_UNLOCKED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data={"is_locked": not payload.is_locked},
            new_data={"is_locked": payload.is_locked, "lock_reason": record.lock_reason},
            reason=payload.lock_reason or ("Governance lock enabled" if payload.is_locked else "Governance lock released"),
            status="success",
        )
    )
    db.commit()
    db.refresh(record)
    return TrackedRecordOut(**serialize_tracked_record(db, record))


@router.get("/records/{record_id}/history", response_model=list[RecordVersionOut])
def get_record_history(record_id: int, db: Session = Depends(get_db)) -> list[RecordVersionOut]:
    _get_record_or_404(db, record_id)
    versions = (
        db.query(RecordVersion)
        .filter(RecordVersion.tracked_record_id == record_id)
        .order_by(RecordVersion.version_number.asc())
        .all()
    )
    return [RecordVersionOut.model_validate(v) for v in versions]


@router.get("/records/{record_id}/versions/{version_id}", response_model=RecordVersionOut)
def get_record_version(
    record_id: int,
    version_id: int,
    db: Session = Depends(get_db),
) -> RecordVersionOut:
    _get_record_or_404(db, record_id)
    ver = (
        db.query(RecordVersion)
        .filter(RecordVersion.id == version_id, RecordVersion.tracked_record_id == record_id)
        .first()
    )
    if not ver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Version not found for this record.")
    return RecordVersionOut.model_validate(ver)


@router.post("/records/{record_id}/compare", response_model=CompareResponseOut)
def compare_versions(
    record_id: int,
    payload: CompareRequest,
    db: Session = Depends(get_db),
) -> CompareResponseOut:
    record = _get_record_or_404(db, record_id)
    source = (
        db.query(RecordVersion)
        .filter(RecordVersion.id == payload.source_version_id, RecordVersion.tracked_record_id == record_id)
        .first()
    )
    target = (
        db.query(RecordVersion)
        .filter(RecordVersion.id == payload.target_version_id, RecordVersion.tracked_record_id == record_id)
        .first()
    )
    if not source or not target:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Both versions must exist and belong to the selected record.",
        )

    diffs, summary = compute_snapshot_diff(record.table_name, source.snapshot_data, target.snapshot_data)
    return CompareResponseOut(
        record_id=record.id,
        table_name=record.table_name,
        record_identifier=record.record_identifier,
        display_name=record.display_name,
        source_version=RecordVersionOut.model_validate(source),
        target_version=RecordVersionOut.model_validate(target),
        diffs=[DiffFieldOut(**d) for d in diffs],
        summary=summary,
    )


@router.post("/records/{record_id}/restore/preview", response_model=RestorePreviewOut)
def preview_restore(
    record_id: int,
    payload: RestorePreviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RestorePreviewOut:
    preview = build_restore_preview(
        db,
        user=current_user,
        record_id=record_id,
        version_id=payload.version_id,
    )
    return RestorePreviewOut(
        record=TrackedRecordOut(**preview["record"]),
        selected_version=RecordVersionOut.model_validate(preview["selected_version"]),
        diffs=[DiffFieldOut(**d) for d in preview["diffs"]],
        summary=preview["summary"],
        safety_checks=[SafetyCheckOut(**c) for c in preview["safety_checks"]],
        can_restore=preview["can_restore"],
        expected_current_version=preview["expected_current_version"],
    )


@router.post("/records/{record_id}/restore", response_model=RestoreExecuteResponseOut)
def execute_restore(
    record_id: int,
    payload: RestoreExecuteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RestoreExecuteResponseOut:
    record, new_version, restored_from = execute_safe_restore(
        db,
        user=current_user,
        record_id=record_id,
        version_id=payload.version_id,
        reason=payload.reason,
        expected_current_version=payload.expected_current_version,
    )
    return RestoreExecuteResponseOut(
        message=(
            f"Successfully restored {record.table_name}#{record.record_identifier} "
            f"from v{restored_from} as new version v{new_version.version_number}."
        ),
        record=TrackedRecordOut(**serialize_tracked_record(db, record)),
        new_version=RecordVersionOut.model_validate(new_version),
        restored_from_version=restored_from,
    )

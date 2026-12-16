"""Transactional versioning, audit logging, and safe restoration service."""

from datetime import datetime, timezone
from typing import Any
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import AuditLog, DatabaseConnection, RecordVersion, TrackedRecord, User
from app.security import (
    TABLE_REGISTRY,
    has_permission,
    sanitize_and_validate_record_data,
    validate_table_name,
)
from app.services.diff_service import compute_snapshot_diff


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _sync_domain_row(
    db: Session,
    table_name: str,
    record_identifier: str,
    data: dict[str, Any],
    is_deleted: bool = False,
) -> None:
    """Sync the controlled demo SQL domain table row inside the active transaction."""
    meta = validate_table_name(table_name)
    model_cls = meta["model"]
    pk_field = meta["pk"]

    existing = db.query(model_cls).filter(getattr(model_cls, pk_field) == record_identifier).first()
    if existing is None:
        row_kwargs = {**data, pk_field: record_identifier, "is_deleted": is_deleted}
        db.add(model_cls(**row_kwargs))
    else:
        for key, value in data.items():
            if hasattr(existing, key):
                setattr(existing, key, value)
        existing.is_deleted = is_deleted


def _record_audit_log(
    db: Session,
    *,
    user: User | None,
    action: str,
    table_name: str,
    record_identifier: str,
    previous_data: dict[str, Any] | None,
    new_data: dict[str, Any] | None,
    reason: str,
    status_val: str,
    error_detail: str | None = None,
) -> AuditLog:
    entry = AuditLog(
        user_id=user.id if user else None,
        user_name=user.name if user else "System",
        user_role=user.role if user else "system",
        action=action,
        table_name=table_name,
        record_identifier=record_identifier,
        previous_data=previous_data,
        new_data=new_data,
        reason=reason,
        status=status_val,
        error_detail=error_detail,
        created_at=_utc_now(),
    )
    db.add(entry)
    return entry


def _log_blocked_attempt_independently(
    db: Session,
    *,
    user: User,
    action: str,
    table_name: str,
    record_identifier: str,
    previous_data: dict[str, Any] | None,
    new_data: dict[str, Any] | None,
    reason: str,
    status_val: str,
    error_detail: str,
) -> None:
    """Persist blocked/failed audit event cleanly even when the main action raises HTTPException."""
    db.rollback()
    _record_audit_log(
        db,
        user=user,
        action=action,
        table_name=table_name,
        record_identifier=record_identifier,
        previous_data=previous_data,
        new_data=new_data,
        reason=reason,
        status_val=status_val,
        error_detail=error_detail,
    )
    db.commit()


def serialize_tracked_record(db: Session, record: TrackedRecord) -> dict[str, Any]:
    version_count = (
        db.query(func.count(RecordVersion.id))
        .filter(RecordVersion.tracked_record_id == record.id)
        .scalar()
        or 0
    )
    return {
        "id": record.id,
        "database_id": record.database_id,
        "table_name": record.table_name,
        "record_identifier": record.record_identifier,
        "display_name": record.display_name,
        "current_data": record.current_data,
        "current_version": record.current_version,
        "is_deleted": record.is_deleted,
        "is_locked": record.is_locked,
        "lock_reason": record.lock_reason,
        "version_count": int(version_count),
        "created_at": record.created_at,
        "updated_at": record.updated_at,
    }


def create_tracked_record(
    db: Session,
    *,
    user: User,
    table_name: str,
    raw_data: dict[str, Any],
    reason: str,
) -> TrackedRecord:
    if not has_permission(user, "create"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role '{user.role}' is not authorized to create records.",
        )

    meta = validate_table_name(table_name)
    cleaned = sanitize_and_validate_record_data(table_name, raw_data, require_all=True)
    pk_field = meta["pk"]
    record_identifier = cleaned[pk_field]
    display_name = str(cleaned.get(meta["display_field"], record_identifier))

    active_db = db.query(DatabaseConnection).filter(DatabaseConnection.is_active.is_(True)).first()
    if not active_db:
        raise HTTPException(status_code=500, detail="No active database connection configured.")

    duplicate = (
        db.query(TrackedRecord)
        .filter(
            TrackedRecord.database_id == active_db.id,
            TrackedRecord.table_name == table_name,
            TrackedRecord.record_identifier == record_identifier,
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Record '{record_identifier}' already exists in {table_name}.",
        )

    now = _utc_now()
    try:
        record = TrackedRecord(
            database_id=active_db.id,
            table_name=table_name,
            record_identifier=record_identifier,
            display_name=display_name,
            current_data=cleaned,
            current_version=1,
            is_deleted=False,
            is_locked=False,
            created_at=now,
            updated_at=now,
        )
        db.add(record)
        db.flush()

        version = RecordVersion(
            tracked_record_id=record.id,
            version_number=1,
            snapshot_data=cleaned,
            change_type="created",
            changed_by=user.id,
            changed_by_name=user.name,
            change_reason=reason.strip(),
            created_at=now,
        )
        db.add(version)
        _sync_domain_row(db, table_name, record_identifier, cleaned, is_deleted=False)
        _record_audit_log(
            db,
            user=user,
            action="RECORD_CREATED",
            table_name=table_name,
            record_identifier=record_identifier,
            previous_data=None,
            new_data=cleaned,
            reason=reason.strip(),
            status_val="success",
        )
        db.commit()
        db.refresh(record)
        return record
    except Exception:
        db.rollback()
        raise


def update_tracked_record(
    db: Session,
    *,
    user: User,
    record_id: int,
    raw_data: dict[str, Any],
    reason: str,
    expected_version: int,
) -> TrackedRecord:
    record = db.query(TrackedRecord).filter(TrackedRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found.")

    if not has_permission(user, "edit"):
        _log_blocked_attempt_independently(
            db,
            user=user,
            action="RECORD_UPDATE_BLOCKED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=record.current_data,
            new_data=raw_data,
            reason=reason,
            status_val="blocked",
            error_detail=f"Permission denied for role '{user.role}'.",
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role '{user.role}' is not authorized to modify records.",
        )

    if record.is_locked:
        _log_blocked_attempt_independently(
            db,
            user=user,
            action="RECORD_UPDATE_BLOCKED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=record.current_data,
            new_data=raw_data,
            reason=reason,
            status_val="blocked",
            error_detail=record.lock_reason or "Record is protected by governance lock.",
        )
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail=record.lock_reason or "Record is locked and cannot be modified.",
        )

    if record.is_deleted:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot edit a soft-deleted record. Restore it from the Recovery Center first.",
        )

    if record.current_version != expected_version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Optimistic concurrency conflict: expected v{expected_version}, but current version is v{record.current_version}.",
        )

    meta = validate_table_name(record.table_name)
    pk_field = meta["pk"]
    merged_input = {**record.current_data, **raw_data, pk_field: record.record_identifier}
    cleaned = sanitize_and_validate_record_data(record.table_name, merged_input, require_all=True)

    if cleaned == record.current_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No field values changed compared to the current version.",
        )

    now = _utc_now()
    previous_data = dict(record.current_data)
    next_version = record.current_version + 1

    try:
        record.current_data = cleaned
        record.display_name = str(cleaned.get(meta["display_field"], record.record_identifier))
        record.current_version = next_version
        record.updated_at = now

        db.add(
            RecordVersion(
                tracked_record_id=record.id,
                version_number=next_version,
                snapshot_data=cleaned,
                change_type="updated",
                changed_by=user.id,
                changed_by_name=user.name,
                change_reason=reason.strip(),
                created_at=now,
            )
        )
        _sync_domain_row(db, record.table_name, record.record_identifier, cleaned, is_deleted=False)
        _record_audit_log(
            db,
            user=user,
            action="RECORD_UPDATED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=previous_data,
            new_data=cleaned,
            reason=reason.strip(),
            status_val="success",
        )
        db.commit()
        db.refresh(record)
        return record
    except Exception:
        db.rollback()
        raise


def soft_delete_tracked_record(
    db: Session,
    *,
    user: User,
    record_id: int,
    reason: str,
    expected_version: int,
) -> TrackedRecord:
    record = db.query(TrackedRecord).filter(TrackedRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found.")

    if not has_permission(user, "delete"):
        _log_blocked_attempt_independently(
            db,
            user=user,
            action="RECORD_DELETE_BLOCKED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=record.current_data,
            new_data=None,
            reason=reason,
            status_val="blocked",
            error_detail=f"Permission denied for role '{user.role}'.",
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role '{user.role}' is not authorized to delete records.",
        )

    if record.is_locked:
        _log_blocked_attempt_independently(
            db,
            user=user,
            action="RECORD_DELETE_BLOCKED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=record.current_data,
            new_data=None,
            reason=reason,
            status_val="blocked",
            error_detail=record.lock_reason or "Record is protected by governance lock.",
        )
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail=record.lock_reason or "Record is locked and cannot be deleted.",
        )

    if record.is_deleted:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Record is already soft-deleted.")

    if record.current_version != expected_version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Optimistic concurrency conflict: expected v{expected_version}, current is v{record.current_version}.",
        )

    now = _utc_now()
    previous_data = dict(record.current_data)
    next_version = record.current_version + 1

    try:
        record.is_deleted = True
        record.current_version = next_version
        record.updated_at = now

        db.add(
            RecordVersion(
                tracked_record_id=record.id,
                version_number=next_version,
                snapshot_data=previous_data,
                change_type="deleted",
                changed_by=user.id,
                changed_by_name=user.name,
                change_reason=reason.strip(),
                created_at=now,
            )
        )
        _sync_domain_row(db, record.table_name, record.record_identifier, previous_data, is_deleted=True)
        _record_audit_log(
            db,
            user=user,
            action="RECORD_SOFT_DELETED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=previous_data,
            new_data={"is_deleted": True, **previous_data},
            reason=reason.strip(),
            status_val="success",
        )
        db.commit()
        db.refresh(record)
        return record
    except Exception:
        db.rollback()
        raise


def build_restore_preview(
    db: Session,
    *,
    user: User,
    record_id: int,
    version_id: int,
) -> dict[str, Any]:
    """Run all safety checks and compute field-level restore preview."""
    record = db.query(TrackedRecord).filter(TrackedRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tracked record not found.")

    selected_version = db.query(RecordVersion).filter(RecordVersion.id == version_id).first()
    if not selected_version or selected_version.tracked_record_id != record.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected historical version does not belong to this record.",
        )

    # Validate historical snapshot against schema allowlist
    data_valid = True
    validation_detail = f"Snapshot v{selected_version.version_number} conforms to {record.table_name} schema."
    try:
        sanitize_and_validate_record_data(record.table_name, selected_version.snapshot_data, require_all=True)
    except HTTPException as exc:
        data_valid = False
        validation_detail = str(exc.detail)

    perm_ok = has_permission(user, "restore")
    not_locked = not record.is_locked
    meaningful_change = (
        record.is_deleted
        or selected_version.snapshot_data != record.current_data
    )

    safety_checks = [
        {
            "name": "Role-Based Restore Permission",
            "passed": perm_ok,
            "detail": (
                f"User '{user.name}' ({user.role}) is authorized to restore records."
                if perm_ok
                else f"Role '{user.role}' cannot execute restorations. Switch to Admin or Restorer."
            ),
        },
        {
            "name": "Record & Version Ownership",
            "passed": True,
            "detail": f"Version v{selected_version.version_number} verified for {record.table_name}#{record.record_identifier}.",
        },
        {
            "name": "Snapshot Schema Integrity",
            "passed": data_valid,
            "detail": validation_detail,
        },
        {
            "name": "Business Rule & Lock Check",
            "passed": not_locked,
            "detail": (
                "Record is unlocked and eligible for recovery."
                if not_locked
                else (record.lock_reason or "Record is protected by a governance lock.")
            ),
        },
        {
            "name": "State Delta Verification",
            "passed": meaningful_change,
            "detail": (
                "Target snapshot differs from active state (or recovers deleted record)."
                if meaningful_change
                else "Selected version is identical to the current active state."
            ),
        },
    ]

    diffs, summary = compute_snapshot_diff(
        record.table_name,
        record.current_data,
        selected_version.snapshot_data,
    )

    can_restore = all(check["passed"] for check in safety_checks)
    return {
        "record": serialize_tracked_record(db, record),
        "selected_version": selected_version,
        "diffs": diffs,
        "summary": summary,
        "safety_checks": safety_checks,
        "can_restore": can_restore,
        "expected_current_version": record.current_version,
    }


def execute_safe_restore(
    db: Session,
    *,
    user: User,
    record_id: int,
    version_id: int,
    reason: str,
    expected_current_version: int,
) -> tuple[TrackedRecord, RecordVersion, int]:
    """Execute full transactional restore without erasing prior history."""
    record = db.query(TrackedRecord).filter(TrackedRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tracked record not found.")

    selected_version = db.query(RecordVersion).filter(RecordVersion.id == version_id).first()
    if not selected_version or selected_version.tracked_record_id != record.id:
        _log_blocked_attempt_independently(
            db,
            user=user,
            action="RESTORE_FAILED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=record.current_data,
            new_data=None,
            reason=reason,
            status_val="failed",
            error_detail="Version ID does not belong to target record.",
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected historical version does not belong to the target record.",
        )

    if not has_permission(user, "restore"):
        _log_blocked_attempt_independently(
            db,
            user=user,
            action="RESTORE_BLOCKED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=record.current_data,
            new_data=selected_version.snapshot_data,
            reason=reason,
            status_val="blocked",
            error_detail=f"Role '{user.role}' lacks restore permission.",
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Permission denied: role '{user.role}' cannot restore records.",
        )

    if record.is_locked:
        _log_blocked_attempt_independently(
            db,
            user=user,
            action="RESTORE_BLOCKED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=record.current_data,
            new_data=selected_version.snapshot_data,
            reason=reason,
            status_val="blocked",
            error_detail=record.lock_reason or "Record is protected by governance lock.",
        )
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail=record.lock_reason or "Record is locked and protected from restoration.",
        )

    if record.current_version != expected_current_version:
        _log_blocked_attempt_independently(
            db,
            user=user,
            action="RESTORE_CONFLICT",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=record.current_data,
            new_data=selected_version.snapshot_data,
            reason=reason,
            status_val="failed",
            error_detail=f"Optimistic concurrency mismatch: previewed v{expected_current_version}, active is v{record.current_version}.",
        )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Record changed since preview (expected v{expected_current_version}, "
                f"current is v{record.current_version}). Refresh preview and try again."
            ),
        )

    if not record.is_deleted and selected_version.snapshot_data == record.current_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected version matches the current active data; nothing to restore.",
        )

    meta = validate_table_name(record.table_name)
    cleaned_snapshot = sanitize_and_validate_record_data(
        record.table_name, selected_version.snapshot_data, require_all=True
    )

    now = _utc_now()
    previous_data = dict(record.current_data)
    next_version_number = record.current_version + 1
    reason_text = f"Restored from v{selected_version.version_number}: {reason.strip()}"

    try:
        # 1. Update active TrackedRecord
        record.current_data = cleaned_snapshot
        record.display_name = str(cleaned_snapshot.get(meta["display_field"], record.record_identifier))
        record.current_version = next_version_number
        record.is_deleted = False
        record.updated_at = now

        # 2. Append new immutable RecordVersion (never delete prior history)
        new_version = RecordVersion(
            tracked_record_id=record.id,
            version_number=next_version_number,
            snapshot_data=cleaned_snapshot,
            change_type="restored",
            changed_by=user.id,
            changed_by_name=user.name,
            change_reason=reason_text,
            restored_from_version=selected_version.version_number,
            created_at=now,
        )
        db.add(new_version)

        # 3. Sync controlled demo domain table row
        _sync_domain_row(db, record.table_name, record.record_identifier, cleaned_snapshot, is_deleted=False)

        # 4. Append immutable AuditLog entry
        _record_audit_log(
            db,
            user=user,
            action="RECORD_RESTORED",
            table_name=record.table_name,
            record_identifier=record.record_identifier,
            previous_data=previous_data,
            new_data=cleaned_snapshot,
            reason=reason_text,
            status_val="success",
        )

        db.commit()
        db.refresh(record)
        db.refresh(new_version)
        return record, new_version, selected_version.version_number
    except Exception as exc:
        db.rollback()
        if isinstance(exc, HTTPException):
            raise
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Restoration transaction rolled back safely: {exc}",
        )

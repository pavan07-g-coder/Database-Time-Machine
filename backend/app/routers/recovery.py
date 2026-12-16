"""Recovery Center endpoints for inspecting modified, deleted, and restorable records."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog, RecordVersion, TrackedRecord
from app.schemas import (
    AuditLogOut,
    RecordVersionOut,
    RecoveryCenterItemOut,
    RecoveryCenterOut,
    TrackedRecordOut,
)
from app.services.version_service import serialize_tracked_record

router = APIRouter(prefix="/api", tags=["Recovery Center"])


def _parse_iso_date(val: str | None) -> datetime | None:
    if not val:
        return None
    try:
        dt = datetime.fromisoformat(val)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


@router.get("/recovery-center", response_model=RecoveryCenterOut)
def get_recovery_center(
    table_name: str = Query("all", max_length=64),
    user_name: str = Query("", max_length=120),
    change_type: str = Query("all", pattern="^(all|created|updated|deleted|restored)$"),
    recovery_status: str = Query("all", pattern="^(all|recoverable|deleted|restored|locked)$"),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> RecoveryCenterOut:
    dt_from = _parse_iso_date(date_from)
    dt_to = _parse_iso_date(date_to)

    records = db.query(TrackedRecord).order_by(desc(TrackedRecord.updated_at)).all()
    all_versions = (
        db.query(RecordVersion)
        .order_by(RecordVersion.tracked_record_id.asc(), RecordVersion.version_number.asc())
        .all()
    )
    versions_by_rec: dict[int, list[RecordVersion]] = {}
    for v in all_versions:
        versions_by_rec.setdefault(v.tracked_record_id, []).append(v)

    items: list[RecoveryCenterItemOut] = []
    counts = {"recoverable": 0, "deleted": 0, "restored": 0, "locked": 0}

    for rec in records:
        versions = versions_by_rec.get(rec.id, [])
        if not versions:
            continue
        latest = versions[-1]
        prev_recoverable = None
        if rec.is_deleted:
            # For deleted records, the last non-deleted version (or previous snapshot) is recoverable
            for candidate in reversed(versions[:-1]):
                if candidate.change_type != "deleted":
                    prev_recoverable = candidate
                    break
            if prev_recoverable is None:
                prev_recoverable = latest
        elif len(versions) >= 2:
            prev_recoverable = versions[-2]

        if rec.is_locked:
            rec_status = "locked"
        elif rec.is_deleted:
            rec_status = "deleted"
        elif latest.change_type == "restored":
            rec_status = "restored"
        elif len(versions) > 1:
            rec_status = "recoverable"
        else:
            continue

        counts[rec_status] += 1

        # Apply user filters
        if table_name != "all" and rec.table_name != table_name:
            continue
        if user_name.strip() and user_name.strip().lower() not in latest.changed_by_name.lower():
            continue
        if change_type != "all" and latest.change_type != change_type:
            continue
        if recovery_status != "all" and rec_status != recovery_status:
            continue

        latest_dt = latest.created_at
        if latest_dt.tzinfo is None:
            latest_dt = latest_dt.replace(tzinfo=timezone.utc)
        if dt_from and latest_dt < dt_from:
            continue
        if dt_to and latest_dt > dt_to:
            continue

        items.append(
            RecoveryCenterItemOut(
                record=TrackedRecordOut(**serialize_tracked_record(db, rec)),
                latest_version=RecordVersionOut.model_validate(latest),
                previous_recoverable_version=(
                    RecordVersionOut.model_validate(prev_recoverable) if prev_recoverable else None
                ),
                total_versions=len(versions),
                last_change_type=latest.change_type,
                last_changed_by=latest.changed_by_name,
                last_changed_at=latest.created_at,
                recovery_status=rec_status,
            )
        )

    recent_restorations = (
        db.query(AuditLog)
        .filter(AuditLog.action.in_(["RECORD_RESTORED", "RESTORE_BLOCKED", "RESTORE_FAILED", "RESTORE_CONFLICT"]))
        .order_by(desc(AuditLog.created_at), desc(AuditLog.id))
        .limit(12)
        .all()
    )

    return RecoveryCenterOut(
        items=items,
        recent_restorations=[AuditLogOut.model_validate(a) for a in recent_restorations],
        counts=counts,
    )

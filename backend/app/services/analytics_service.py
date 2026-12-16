"""Real database-backed dashboard and analytics aggregations."""

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AuditLog, DatabaseConnection, RecordVersion, TrackedRecord


def _day_key(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%b %d")


def _build_activity_series(versions: list[RecordVersion], days: int = 10) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    buckets: dict[str, dict[str, int]] = {}
    ordered_labels: list[str] = []

    for offset in range(days - 1, -1, -1):
        label = (now - timedelta(days=offset)).strftime("%b %d")
        ordered_labels.append(label)
        buckets[label] = {"changes": 0, "restores": 0, "deletes": 0}

    for v in versions:
        label = _day_key(v.created_at)
        if label not in buckets:
            continue
        buckets[label]["changes"] += 1
        if v.change_type == "restored":
            buckets[label]["restores"] += 1
        elif v.change_type == "deleted":
            buckets[label]["deletes"] += 1

    return [{"date": label, **buckets[label]} for label in ordered_labels]


def get_dashboard_stats(db: Session) -> dict[str, Any]:
    settings = get_settings()
    active_db = db.query(DatabaseConnection).filter(DatabaseConnection.is_active.is_(True)).first()

    total_records = db.query(func.count(TrackedRecord.id)).scalar() or 0
    deleted_records = db.query(func.count(TrackedRecord.id)).filter(TrackedRecord.is_deleted.is_(True)).scalar() or 0
    active_records = int(total_records) - int(deleted_records)

    total_changes = db.query(func.count(RecordVersion.id)).scalar() or 0
    restorations_performed = (
        db.query(func.count(RecordVersion.id))
        .filter(RecordVersion.change_type == "restored")
        .scalar()
        or 0
    )
    blocked_or_failed_ops = (
        db.query(func.count(AuditLog.id))
        .filter(AuditLog.status.in_(["blocked", "failed"]))
        .scalar()
        or 0
    )

    # Recoverable versions: historical versions prior to current active version + deleted records' snapshots
    recoverable_versions = max(0, int(total_changes) - int(active_records))

    recent_versions = (
        db.query(RecordVersion, TrackedRecord)
        .join(TrackedRecord, RecordVersion.tracked_record_id == TrackedRecord.id)
        .order_by(desc(RecordVersion.created_at), desc(RecordVersion.id))
        .limit(10)
        .all()
    )

    recent_activity = [
        {
            "id": ver.id,
            "record_id": rec.id,
            "table_name": rec.table_name,
            "record_identifier": rec.record_identifier,
            "display_name": rec.display_name,
            "version_number": ver.version_number,
            "change_type": ver.change_type,
            "changed_by_name": ver.changed_by_name,
            "change_reason": ver.change_reason,
            "created_at": ver.created_at,
        }
        for ver, rec in recent_versions
    ]

    all_versions = db.query(RecordVersion).order_by(RecordVersion.created_at.asc()).all()
    activity_series = _build_activity_series(all_versions, days=10)

    rahul = (
        db.query(TrackedRecord)
        .filter(TrackedRecord.table_name == "Students", TrackedRecord.record_identifier == "STU001")
        .first()
    )

    return {
        "environment_mode": active_db.environment_badge if active_db else settings.effective_environment_label,
        "active_database_name": active_db.name if active_db else "Demo SQLite Database",
        "total_tracked_records": int(total_records),
        "active_records": active_records,
        "deleted_records": int(deleted_records),
        "total_changes": int(total_changes),
        "recoverable_versions": recoverable_versions,
        "restorations_performed": int(restorations_performed),
        "blocked_or_failed_ops": int(blocked_or_failed_ops),
        "recent_activity": recent_activity,
        "activity_series": activity_series,
        "featured_demo_record_id": rahul.id if rahul else None,
    }


def get_analytics_summary(db: Session) -> dict[str, Any]:
    versions = db.query(RecordVersion).order_by(RecordVersion.created_at.asc()).all()
    records = db.query(TrackedRecord).all()
    audit_logs = db.query(AuditLog).all()

    record_map = {r.id: r for r in records}
    changes_over_time = _build_activity_series(versions, days=12)

    # Modifications per table
    table_counts: dict[str, dict[str, int]] = defaultdict(lambda: {"updates": 0, "restores": 0, "deletes": 0, "total": 0})
    user_counts: dict[str, dict[str, int]] = defaultdict(lambda: {"changes": 0, "restores": 0})
    type_counts: dict[str, int] = defaultdict(int)

    for v in versions:
        type_counts[v.change_type] += 1
        user_counts[v.changed_by_name]["changes"] += 1
        if v.change_type == "restored":
            user_counts[v.changed_by_name]["restores"] += 1

        rec = record_map.get(v.tracked_record_id)
        if rec:
            table_counts[rec.table_name]["total"] += 1
            if v.change_type == "updated":
                table_counts[rec.table_name]["updates"] += 1
            elif v.change_type == "restored":
                table_counts[rec.table_name]["restores"] += 1
            elif v.change_type == "deleted":
                table_counts[rec.table_name]["deletes"] += 1

    table_modifications = [
        {"table": tbl, **counts}
        for tbl, counts in sorted(table_counts.items(), key=lambda item: item[1]["total"], reverse=True)
    ]

    user_activity = [
        {"user": name, **counts}
        for name, counts in sorted(user_counts.items(), key=lambda item: item[1]["changes"], reverse=True)
    ]

    change_type_breakdown = [
        {"name": key.title(), "value": val}
        for key, val in type_counts.items()
    ]

    restore_success = sum(1 for a in audit_logs if a.action == "RECORD_RESTORED" and a.status == "success")
    restore_blocked = sum(1 for a in audit_logs if "RESTORE" in a.action and a.status == "blocked")
    restore_failed = sum(1 for a in audit_logs if "RESTORE" in a.action and a.status == "failed")

    recovery_outcomes = [
        {"name": "Successful Restores", "value": restore_success, "color": "#10b981"},
        {"name": "Blocked (RBAC / Lock)", "value": restore_blocked, "color": "#f59e0b"},
        {"name": "Failed / Conflict", "value": restore_failed, "color": "#ef4444"},
    ]

    return {
        "changes_over_time": changes_over_time,
        "table_modifications": table_modifications,
        "user_activity": user_activity,
        "change_type_breakdown": change_type_breakdown,
        "recovery_outcomes": recovery_outcomes,
        "totals": {
            "total_versions": len(versions),
            "total_audit_logs": len(audit_logs),
            "restore_success": restore_success,
            "restore_blocked": restore_blocked,
            "restore_failed": restore_failed,
        },
    }

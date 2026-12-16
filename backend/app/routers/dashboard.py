"""Dashboard statistics and global temporal search routes."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import RecordVersion, TrackedRecord
from app.schemas import DashboardStatsOut, GlobalSearchHitOut
from app.services.analytics_service import get_dashboard_stats

router = APIRouter(prefix="/api", tags=["Dashboard & Search"])


@router.get("/dashboard/stats", response_model=DashboardStatsOut)
def dashboard_stats(db: Session = Depends(get_db)) -> DashboardStatsOut:
    return DashboardStatsOut(**get_dashboard_stats(db))


@router.get("/search", response_model=list[GlobalSearchHitOut])
def global_search(
    q: str = Query(..., min_length=1, max_length=120),
    limit: int = Query(15, ge=1, le=50),
    db: Session = Depends(get_db),
) -> list[GlobalSearchHitOut]:
    """Search across record IDs, names, table names, users, change descriptions, and version numbers."""
    term = q.strip().lower()
    records = db.query(TrackedRecord).order_by(TrackedRecord.updated_at.desc()).all()

    version_counts = dict(
        db.query(RecordVersion.tracked_record_id, func.count(RecordVersion.id))
        .group_by(RecordVersion.tracked_record_id)
        .all()
    )

    all_versions = (
        db.query(RecordVersion)
        .order_by(RecordVersion.version_number.desc())
        .all()
    )
    versions_by_record: dict[int, list[RecordVersion]] = {}
    for v in all_versions:
        versions_by_record.setdefault(v.tracked_record_id, []).append(v)

    hits: list[GlobalSearchHitOut] = []
    for rec in records:
        matched_field = ""
        matched_reason = ""

        if term in rec.record_identifier.lower():
            matched_field = "Record ID"
            matched_reason = rec.record_identifier
        elif term in rec.display_name.lower():
            matched_field = "Name"
            matched_reason = rec.display_name
        elif term in rec.table_name.lower():
            matched_field = "Table"
            matched_reason = rec.table_name
        else:
            # Check snapshot field values
            for k, val in rec.current_data.items():
                if term in str(val).lower():
                    matched_field = k.replace("_", " ").title()
                    matched_reason = str(val)
                    break

        if not matched_field:
            # Check historical versions: user name, change reason, or version number (e.g. "v3" or "3")
            normalized_v = term.lstrip("v")
            for ver in versions_by_record.get(rec.id, []):
                if term in ver.changed_by_name.lower():
                    matched_field = f"Changed By (v{ver.version_number})"
                    matched_reason = ver.changed_by_name
                    break
                if term in ver.change_reason.lower():
                    matched_field = f"Change Note (v{ver.version_number})"
                    matched_reason = ver.change_reason
                    break
                if normalized_v.isdigit() and ver.version_number == int(normalized_v):
                    matched_field = "Version Number"
                    matched_reason = f"v{ver.version_number} ({ver.change_type})"
                    break

        if matched_field:
            hits.append(
                GlobalSearchHitOut(
                    record_id=rec.id,
                    record_identifier=rec.record_identifier,
                    display_name=rec.display_name,
                    table_name=rec.table_name,
                    current_version=rec.current_version,
                    version_count=int(version_counts.get(rec.id, 0)),
                    is_deleted=rec.is_deleted,
                    is_locked=rec.is_locked,
                    updated_at=rec.updated_at,
                    matched_reason=matched_reason,
                    matched_field=matched_field,
                )
            )
            if len(hits) >= limit:
                break

    return hits

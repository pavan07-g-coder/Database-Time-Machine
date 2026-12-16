"""Database connection metadata, tracked table directory, and paginated record explorer."""

import math
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import DatabaseConnection, RecordVersion, TrackedRecord
from app.schemas import (
    ColumnDefinitionOut,
    DatabaseConnectionOut,
    PaginatedRecordsOut,
    TableMetaOut,
    TrackedRecordOut,
)
from app.security import TABLE_REGISTRY, validate_table_name

router = APIRouter(prefix="/api", tags=["Databases & Tables"])


@router.get("/databases", response_model=list[DatabaseConnectionOut])
def list_databases(db: Session = Depends(get_db)) -> list[DatabaseConnectionOut]:
    conns = db.query(DatabaseConnection).order_by(DatabaseConnection.id.asc()).all()
    return [DatabaseConnectionOut.model_validate(c) for c in conns]


@router.get("/tables", response_model=list[TableMetaOut])
def list_tables(db: Session = Depends(get_db)) -> list[TableMetaOut]:
    result: list[TableMetaOut] = []
    for table_name, meta in TABLE_REGISTRY.items():
        total_records = (
            db.query(func.count(TrackedRecord.id))
            .filter(TrackedRecord.table_name == table_name)
            .scalar()
            or 0
        )
        deleted_records = (
            db.query(func.count(TrackedRecord.id))
            .filter(TrackedRecord.table_name == table_name, TrackedRecord.is_deleted.is_(True))
            .scalar()
            or 0
        )
        total_versions = (
            db.query(func.count(RecordVersion.id))
            .join(TrackedRecord, RecordVersion.tracked_record_id == TrackedRecord.id)
            .filter(TrackedRecord.table_name == table_name)
            .scalar()
            or 0
        )
        result.append(
            TableMetaOut(
                table_name=table_name,
                description=meta["description"],
                primary_key=meta["pk"],
                display_field=meta["display_field"],
                total_records=int(total_records),
                active_records=int(total_records) - int(deleted_records),
                deleted_records=int(deleted_records),
                total_versions=int(total_versions),
                columns=[ColumnDefinitionOut(**col) for col in meta["columns"]],
            )
        )
    return result


@router.get("/tables/{table_name}/records", response_model=PaginatedRecordsOut)
def list_table_records(
    table_name: str,
    search: str = Query("", max_length=120),
    status_filter: str = Query("all", pattern="^(all|active|deleted|locked)$"),
    sort_by: str = Query("record_identifier", max_length=64),
    sort_dir: str = Query("asc", pattern="^(asc|desc)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> PaginatedRecordsOut:
    meta = validate_table_name(table_name)
    records = db.query(TrackedRecord).filter(TrackedRecord.table_name == table_name).all()

    version_counts = dict(
        db.query(RecordVersion.tracked_record_id, func.count(RecordVersion.id))
        .group_by(RecordVersion.tracked_record_id)
        .all()
    )

    # Filter by status
    if status_filter == "active":
        records = [r for r in records if not r.is_deleted]
    elif status_filter == "deleted":
        records = [r for r in records if r.is_deleted]
    elif status_filter == "locked":
        records = [r for r in records if r.is_locked]

    # Filter by search text
    term = search.strip().lower()
    if term:
        filtered = []
        for r in records:
            if (
                term in r.record_identifier.lower()
                or term in r.display_name.lower()
                or any(term in str(v).lower() for v in r.current_data.values())
            ):
                filtered.append(r)
        records = filtered

    # Safe allowlisted sorting
    valid_sort_fields = {col["key"] for col in meta["columns"]} | {
        "record_identifier",
        "current_version",
        "updated_at",
    }
    if sort_by not in valid_sort_fields:
        sort_by = "record_identifier"

    def _sort_key(rec: TrackedRecord):
        if sort_by == "record_identifier":
            return rec.record_identifier
        if sort_by == "current_version":
            return rec.current_version
        if sort_by == "updated_at":
            return rec.updated_at.timestamp()
        val = rec.current_data.get(sort_by, "")
        return (0, val) if isinstance(val, (int, float)) else (1, str(val).lower())

    records.sort(key=_sort_key, reverse=(sort_dir == "desc"))

    total = len(records)
    total_pages = max(1, math.ceil(total / page_size))
    safe_page = min(page, total_pages)
    start = (safe_page - 1) * page_size
    page_items = records[start : start + page_size]

    serialized = [
        TrackedRecordOut(
            id=r.id,
            database_id=r.database_id,
            table_name=r.table_name,
            record_identifier=r.record_identifier,
            display_name=r.display_name,
            current_data=r.current_data,
            current_version=r.current_version,
            is_deleted=r.is_deleted,
            is_locked=r.is_locked,
            lock_reason=r.lock_reason,
            version_count=int(version_counts.get(r.id, 0)),
            created_at=r.created_at,
            updated_at=r.updated_at,
        )
        for r in page_items
    ]

    return PaginatedRecordsOut(
        table_name=table_name,
        columns=[ColumnDefinitionOut(**col) for col in meta["columns"]],
        items=serialized,
        total=total,
        page=safe_page,
        page_size=page_size,
        total_pages=total_pages,
    )

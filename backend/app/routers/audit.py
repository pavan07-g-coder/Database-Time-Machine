"""Append-only audit log viewing and security limitation documentation routes."""

import math
from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditLog
from app.schemas import AuditLogOut, PaginatedAuditLogsOut

router = APIRouter(prefix="/api", tags=["Audit Logs"])


@router.get("/audit-logs", response_model=PaginatedAuditLogsOut)
def list_audit_logs(
    search: str = Query("", max_length=120),
    table_name: str = Query("all", max_length=64),
    status_filter: str = Query("all", pattern="^(all|success|failed|blocked)$"),
    action: str = Query("all", max_length=64),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=50),
    db: Session = Depends(get_db),
) -> PaginatedAuditLogsOut:
    query = db.query(AuditLog).order_by(desc(AuditLog.created_at), desc(AuditLog.id))
    logs = query.all()

    if table_name != "all":
        logs = [l for l in logs if l.table_name == table_name]
    if status_filter != "all":
        logs = [l for l in logs if l.status == status_filter]
    if action != "all":
        logs = [l for l in logs if l.action == action]

    term = search.strip().lower()
    if term:
        logs = [
            l
            for l in logs
            if term in l.user_name.lower()
            or term in l.record_identifier.lower()
            or term in l.table_name.lower()
            or term in l.action.lower()
            or term in l.reason.lower()
            or (l.error_detail and term in l.error_detail.lower())
        ]

    total = len(logs)
    total_pages = max(1, math.ceil(total / page_size))
    safe_page = min(page, total_pages)
    start = (safe_page - 1) * page_size
    page_items = logs[start : start + page_size]

    return PaginatedAuditLogsOut(
        items=[AuditLogOut.model_validate(item) for item in page_items],
        total=total,
        page=safe_page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get("/audit-logs/security-notes")
def audit_security_notes() -> dict[str, object]:
    """Explain append-only enforcement and demo environment security boundaries."""
    return {
        "append_only_api": True,
        "delete_or_modify_endpoints": False,
        "notes": [
            "No UPDATE or DELETE endpoints exist on /api/audit-logs; all operations are strictly append-only at the API and service layer.",
            "Every mutation, soft-delete, restoration, and blocked/failed attempt records before/after snapshots, actor role, reason, and outcome.",
            "Demo Limitation: In local SQLite mode, someone with direct OS filesystem access to db_time_machine.db could alter the SQLite file outside the application. Production deployments should use PostgreSQL with REVOKE UPDATE, DELETE on audit_logs and write-once archival.",
        ],
    }

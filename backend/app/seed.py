"""Idempotent demo database seeder for DB Time Machine."""

from datetime import datetime, timedelta, timezone
from typing import Any
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AuditLog, DatabaseConnection, RecordVersion, TrackedRecord, User
from app.security import TABLE_REGISTRY, hash_password
from app.services.version_service import _sync_domain_row


def _ago(days: int = 0, hours: int = 0, minutes: int = 0) -> datetime:
    return datetime.now(timezone.utc) - timedelta(days=days, hours=hours, minutes=minutes)


def seed_demo_data(db: Session) -> None:
    """Populate initial demo users, database connections, records, versions, and audit logs."""
    if db.query(User).first() is not None:
        return

    settings = get_settings()

    # 1. Seed Demo Users with distinct RBAC roles
    users_spec = [
        {
            "name": "Dr. Elena Vance",
            "email": "admin@dbtimemachine.dev",
            "password": "Admin@123",
            "role": "admin",
            "title": "Chief Database Architect",
            "avatar_accent": "cyan",
        },
        {
            "name": "Marcus Chen",
            "email": "restorer@dbtimemachine.dev",
            "password": "Restore@123",
            "role": "restorer",
            "title": "Data Recovery Engineer",
            "avatar_accent": "violet",
        },
        {
            "name": "Aisha Patel",
            "email": "auditor@dbtimemachine.dev",
            "password": "Audit@123",
            "role": "auditor",
            "title": "Compliance & Audit Lead",
            "avatar_accent": "amber",
        },
        {
            "name": "Liam Brooks",
            "email": "viewer@dbtimemachine.dev",
            "password": "View@123",
            "role": "viewer",
            "title": "Academic Reviewer",
            "avatar_accent": "emerald",
        },
    ]

    users_by_email: dict[str, User] = {}
    for u in users_spec:
        user_obj = User(
            name=u["name"],
            email=u["email"],
            password_hash=hash_password(u["password"]),
            role=u["role"],
            title=u["title"],
            avatar_accent=u["avatar_accent"],
            created_at=_ago(days=14),
        )
        db.add(user_obj)
        db.flush()
        users_by_email[u["email"]] = user_obj

    admin = users_by_email["admin@dbtimemachine.dev"]
    restorer = users_by_email["restorer@dbtimemachine.dev"]
    auditor = users_by_email["auditor@dbtimemachine.dev"]
    viewer = users_by_email["viewer@dbtimemachine.dev"]

    # 2. Seed Database Connections (never store credentials)
    demo_db_conn = DatabaseConnection(
        name="University & Operations Sandbox (SQLite)",
        database_type="SQLite 3 (Local Demo)",
        connection_status="active" if settings.is_sqlite_demo else "standby",
        environment_badge="DEMO DATABASE",
        is_active=settings.is_sqlite_demo,
        read_only=False,
        description="Controlled local SQLite sandbox with seeded academic, HR, inventory, and order tables.",
        created_at=_ago(days=14),
    )
    pg_conn = DatabaseConnection(
        name="PostgreSQL Production Cluster",
        database_type="PostgreSQL 16",
        connection_status="connected" if not settings.is_sqlite_demo else "disconnected",
        environment_badge="CONNECTED DATABASE" if not settings.is_sqlite_demo else "NOT CONNECTED",
        is_active=not settings.is_sqlite_demo,
        read_only=True,
        description="External PostgreSQL target (requires DATABASE_URL configuration; read-only by default).",
        created_at=_ago(days=14),
    )
    db.add_all([demo_db_conn, pg_conn])
    db.flush()
    active_conn = demo_db_conn if settings.is_sqlite_demo else pg_conn

    def add_versioned_record(
        table_name: str,
        snapshots: list[dict[str, Any]],
        *,
        is_deleted: bool = False,
        is_locked: bool = False,
        lock_reason: str | None = None,
    ) -> TrackedRecord:
        meta = TABLE_REGISTRY[table_name]
        pk_field = meta["pk"]
        latest_snap = snapshots[-1]["data"]
        rec_id = latest_snap[pk_field]
        display = str(latest_snap[meta["display_field"]])

        rec = TrackedRecord(
            database_id=active_conn.id,
            table_name=table_name,
            record_identifier=rec_id,
            display_name=display,
            current_data=latest_snap,
            current_version=len(snapshots),
            is_deleted=is_deleted,
            is_locked=is_locked,
            lock_reason=lock_reason,
            created_at=snapshots[0]["at"],
            updated_at=snapshots[-1]["at"],
        )
        db.add(rec)
        db.flush()

        prev_data: dict[str, Any] | None = None
        for idx, snap in enumerate(snapshots, start=1):
            actor: User = snap["user"]
            change_type: str = snap["type"]
            reason: str = snap["reason"]
            ts: datetime = snap["at"]
            data: dict[str, Any] = snap["data"]

            db.add(
                RecordVersion(
                    tracked_record_id=rec.id,
                    version_number=idx,
                    snapshot_data=data,
                    change_type=change_type,
                    changed_by=actor.id,
                    changed_by_name=actor.name,
                    change_reason=reason,
                    restored_from_version=snap.get("restored_from"),
                    created_at=ts,
                )
            )
            action_map = {
                "created": "RECORD_CREATED",
                "updated": "RECORD_UPDATED",
                "deleted": "RECORD_SOFT_DELETED",
                "restored": "RECORD_RESTORED",
            }
            db.add(
                AuditLog(
                    user_id=actor.id,
                    user_name=actor.name,
                    user_role=actor.role,
                    action=action_map[change_type],
                    table_name=table_name,
                    record_identifier=rec_id,
                    previous_data=prev_data,
                    new_data={"is_deleted": True, **data} if change_type == "deleted" else data,
                    reason=reason,
                    status="success",
                    created_at=ts,
                )
            )
            prev_data = data

        _sync_domain_row(db, table_name, rec_id, latest_snap, is_deleted=is_deleted)
        return rec

    # -------------------------------------------------------------------------
    # STUDENTS (including flagship Rahul 85 -> 90 -> 58 demo scenario)
    # -------------------------------------------------------------------------
    add_versioned_record(
        "Students",
        [
            {
                "data": {
                    "student_id": "STU001",
                    "name": "Rahul",
                    "roll_number": "24AFCSE415",
                    "subject": "Computer Networks",
                    "marks": 85,
                    "attendance_pct": 94,
                    "semester": "Sem 5",
                    "status": "Active",
                },
                "type": "created",
                "user": admin,
                "reason": "Initial midterm gradebook entry for Computer Networks",
                "at": _ago(days=6, hours=4),
            },
            {
                "data": {
                    "student_id": "STU001",
                    "name": "Rahul",
                    "roll_number": "24AFCSE415",
                    "subject": "Computer Networks",
                    "marks": 90,
                    "attendance_pct": 94,
                    "semester": "Sem 5",
                    "status": "Active",
                },
                "type": "updated",
                "user": restorer,
                "reason": "Added +5 lab bonus marks for packet-tracer project",
                "at": _ago(days=3, hours=6),
            },
            {
                "data": {
                    "student_id": "STU001",
                    "name": "Rahul",
                    "roll_number": "24AFCSE415",
                    "subject": "Computer Networks",
                    "marks": 58,
                    "attendance_pct": 94,
                    "semester": "Sem 5",
                    "status": "Active",
                },
                "type": "updated",
                "user": restorer,
                "reason": "Batch CSV import overwrote marks (85/90 -> 58 typo)",
                "at": _ago(hours=2, minutes=20),
            },
        ],
    )

    add_versioned_record(
        "Students",
        [
            {
                "data": {
                    "student_id": "STU002",
                    "name": "Priya",
                    "roll_number": "24AFCSE416",
                    "subject": "Artificial Intelligence",
                    "marks": 88,
                    "attendance_pct": 97,
                    "semester": "Sem 5",
                    "status": "Active",
                },
                "type": "created",
                "user": admin,
                "reason": "Initial AI assessment record created",
                "at": _ago(days=7, hours=2),
            },
            {
                "data": {
                    "student_id": "STU002",
                    "name": "Priya",
                    "roll_number": "24AFCSE416",
                    "subject": "Artificial Intelligence",
                    "marks": 92,
                    "attendance_pct": 98,
                    "semester": "Sem 5",
                    "status": "Active",
                },
                "type": "updated",
                "user": admin,
                "reason": "Updated marks after neural network viva evaluation",
                "at": _ago(days=2, hours=5),
            },
        ],
    )

    other_students = [
        ("STU003", "Siddharth Nair", "24AFCSE417", "Database Management Systems", 79, 89, "Sem 5", "Active", 5),
        ("STU004", "Meera Krishnan", "24AFCSE418", "Operating Systems", 94, 96, "Sem 5", "Active", 4),
        ("STU005", "Arjun Verma", "24AFCSE419", "Compiler Design", 73, 84, "Sem 6", "Active", 4),
        ("STU006", "Sneha Iyer", "24AFCSE420", "Distributed Systems", 89, 93, "Sem 6", "Active", 3),
        ("STU007", "Vikram Desai", "24AFCSE421", "Cloud Architecture", 81, 90, "Sem 6", "Active", 2),
    ]
    for sid, name, roll, subj, marks, att, sem, st, d_ago in other_students:
        add_versioned_record(
            "Students",
            [
                {
                    "data": {
                        "student_id": sid,
                        "name": name,
                        "roll_number": roll,
                        "subject": subj,
                        "marks": marks - 4,
                        "attendance_pct": att - 2,
                        "semester": sem,
                        "status": st,
                    },
                    "type": "created",
                    "user": admin,
                    "reason": f"Initial enrollment record for {name}",
                    "at": _ago(days=d_ago + 3),
                },
                {
                    "data": {
                        "student_id": sid,
                        "name": name,
                        "roll_number": roll,
                        "subject": subj,
                        "marks": marks,
                        "attendance_pct": att,
                        "semester": sem,
                        "status": st,
                    },
                    "type": "updated",
                    "user": restorer,
                    "reason": "Mid-semester continuous assessment update",
                    "at": _ago(days=d_ago),
                },
            ],
        )

    # Soft-deleted student record recoverable in Recovery Center
    add_versioned_record(
        "Students",
        [
            {
                "data": {
                    "student_id": "STU008",
                    "name": "Karan Mehta",
                    "roll_number": "24AFCSE422",
                    "subject": "Information Security",
                    "marks": 87,
                    "attendance_pct": 91,
                    "semester": "Sem 5",
                    "status": "Active",
                },
                "type": "created",
                "user": admin,
                "reason": "Enrolled in Information Security cohort",
                "at": _ago(days=6),
            },
            {
                "data": {
                    "student_id": "STU008",
                    "name": "Karan Mehta",
                    "roll_number": "24AFCSE422",
                    "subject": "Information Security",
                    "marks": 87,
                    "attendance_pct": 91,
                    "semester": "Sem 5",
                    "status": "Active",
                },
                "type": "deleted",
                "user": restorer,
                "reason": "Accidental cleanup of transfer roster row",
                "at": _ago(hours=5),
            },
        ],
        is_deleted=True,
    )

    # Locked student record demonstrating business-rule protection
    add_versioned_record(
        "Students",
        [
            {
                "data": {
                    "student_id": "STU009",
                    "name": "Ananya Rao",
                    "roll_number": "24AFCSE423",
                    "subject": "Software Engineering",
                    "marks": 96,
                    "attendance_pct": 99,
                    "semester": "Sem 8",
                    "status": "Graduated",
                },
                "type": "created",
                "user": admin,
                "reason": "Final degree transcript published",
                "at": _ago(days=8),
            },
            {
                "data": {
                    "student_id": "STU009",
                    "name": "Ananya Rao",
                    "roll_number": "24AFCSE423",
                    "subject": "Software Engineering",
                    "marks": 96,
                    "attendance_pct": 99,
                    "semester": "Sem 8",
                    "status": "Graduated",
                },
                "type": "updated",
                "user": admin,
                "reason": "Transcript ratified by University Examination Senate",
                "at": _ago(days=5),
            },
        ],
        is_locked=True,
        lock_reason="Protected: Examination Senate ratified final transcript; cannot be altered.",
    )

    # -------------------------------------------------------------------------
    # EMPLOYEES
    # -------------------------------------------------------------------------
    add_versioned_record(
        "Employees",
        [
            {
                "data": {
                    "employee_id": "EMP001",
                    "name": "Neha Kulkarni",
                    "department": "Platform Engineering",
                    "role_title": "Senior SRE",
                    "salary_usd": 132000,
                    "performance_rating": "Exceeds",
                    "status": "Active",
                },
                "type": "created",
                "user": admin,
                "reason": "Onboarded into Platform Engineering",
                "at": _ago(days=8),
            },
            {
                "data": {
                    "employee_id": "EMP001",
                    "name": "Neha Kulkarni",
                    "department": "Platform Engineering",
                    "role_title": "Staff SRE",
                    "salary_usd": 154000,
                    "performance_rating": "Outstanding",
                    "status": "Active",
                },
                "type": "updated",
                "user": admin,
                "reason": "Annual promotion & compensation adjustment",
                "at": _ago(days=2),
            },
        ],
    )
    add_versioned_record(
        "Employees",
        [
            {
                "data": {
                    "employee_id": "EMP002",
                    "name": "David Morales",
                    "department": "Data Governance",
                    "role_title": "Database Administrator",
                    "salary_usd": 118000,
                    "performance_rating": "Meets",
                    "status": "Active",
                },
                "type": "created",
                "user": admin,
                "reason": "Initial HR directory seed",
                "at": _ago(days=7),
            },
            {
                "data": {
                    "employee_id": "EMP002",
                    "name": "David Morales",
                    "department": "Data Governance",
                    "role_title": "Lead DBA",
                    "salary_usd": 126000,
                    "performance_rating": "Exceeds",
                    "status": "Active",
                },
                "type": "updated",
                "user": restorer,
                "reason": "Updated title after Postgres cluster migration",
                "at": _ago(days=1, hours=8),
            },
        ],
    )
    add_versioned_record(
        "Employees",
        [
            {
                "data": {
                    "employee_id": "EMP003",
                    "name": "Hannah Lindqvist",
                    "department": "Security Operations",
                    "role_title": "IAM Specialist",
                    "salary_usd": 114000,
                    "performance_rating": "Exceeds",
                    "status": "Active",
                },
                "type": "created",
                "user": admin,
                "reason": "Security Operations hire",
                "at": _ago(days=5),
            },
            {
                "data": {
                    "employee_id": "EMP003",
                    "name": "Hannah Lindqvist",
                    "department": "Security Operations",
                    "role_title": "IAM Specialist",
                    "salary_usd": 114000,
                    "performance_rating": "Exceeds",
                    "status": "Active",
                },
                "type": "deleted",
                "user": restorer,
                "reason": "Archived duplicate contractor profile by mistake",
                "at": _ago(hours=7),
            },
        ],
        is_deleted=True,
    )

    # -------------------------------------------------------------------------
    # PRODUCTS (includes a real historical restoration example!)
    # -------------------------------------------------------------------------
    add_versioned_record(
        "Products",
        [
            {
                "data": {
                    "product_id": "PRD001",
                    "sku": "NVME-GEN5-4TB",
                    "name": "Hyperion NVMe Array 4TB",
                    "category": "Storage",
                    "unit_price": 499,
                    "stock_qty": 84,
                    "warehouse": "BLR-01",
                },
                "type": "created",
                "user": admin,
                "reason": "Catalog SKU registered",
                "at": _ago(days=7),
            },
            {
                "data": {
                    "product_id": "PRD001",
                    "sku": "NVME-GEN5-4TB",
                    "name": "Hyperion NVMe Array 4TB",
                    "category": "Storage",
                    "unit_price": 459,
                    "stock_qty": 62,
                    "warehouse": "BLR-01",
                },
                "type": "updated",
                "user": restorer,
                "reason": "Q4 volume discount & inventory recount",
                "at": _ago(days=1, hours=4),
            },
        ],
    )
    add_versioned_record(
        "Products",
        [
            {
                "data": {
                    "product_id": "PRD002",
                    "sku": "CHRONO-NODE-X2",
                    "name": "Chronos Edge Gateway X2",
                    "category": "Networking",
                    "unit_price": 1290,
                    "stock_qty": 28,
                    "warehouse": "HYD-02",
                },
                "type": "created",
                "user": admin,
                "reason": "Hardware catalog initialization",
                "at": _ago(days=6),
            },
            {
                "data": {
                    "product_id": "PRD002",
                    "sku": "CHRONO-NODE-X2",
                    "name": "Chronos Edge Gateway X2",
                    "category": "Networking",
                    "unit_price": 129,
                    "stock_qty": 28,
                    "warehouse": "HYD-02",
                },
                "type": "updated",
                "user": restorer,
                "reason": "Missing zero in pricing bulk edit ($1290 -> $129)",
                "at": _ago(days=2, hours=9),
            },
            {
                "data": {
                    "product_id": "PRD002",
                    "sku": "CHRONO-NODE-X2",
                    "name": "Chronos Edge Gateway X2",
                    "category": "Networking",
                    "unit_price": 1290,
                    "stock_qty": 28,
                    "warehouse": "HYD-02",
                },
                "type": "restored",
                "user": admin,
                "reason": "Restored from v1: Corrected accidental $129 pricing typo before checkout sync",
                "restored_from": 1,
                "at": _ago(days=2, hours=7),
            },
        ],
    )
    add_versioned_record(
        "Products",
        [
            {
                "data": {
                    "product_id": "PRD003",
                    "sku": "ECC-DDR5-128G",
                    "name": "Server ECC DDR5 128GB Kit",
                    "category": "Memory",
                    "unit_price": 680,
                    "stock_qty": 45,
                    "warehouse": "BLR-01",
                },
                "type": "created",
                "user": admin,
                "reason": "Added ECC memory kit to inventory",
                "at": _ago(days=4),
            },
        ],
    )

    # -------------------------------------------------------------------------
    # ORDERS
    # -------------------------------------------------------------------------
    add_versioned_record(
        "Orders",
        [
            {
                "data": {
                    "order_id": "ORD001",
                    "customer_name": "Apex Compute Labs",
                    "product_sku": "CHRONO-NODE-X2",
                    "quantity": 4,
                    "total_amount": 5160,
                    "order_status": "Processing",
                    "priority": "High",
                },
                "type": "created",
                "user": restorer,
                "reason": "Enterprise purchase order received",
                "at": _ago(days=4, hours=3),
            },
            {
                "data": {
                    "order_id": "ORD001",
                    "customer_name": "Apex Compute Labs",
                    "product_sku": "CHRONO-NODE-X2",
                    "quantity": 4,
                    "total_amount": 5160,
                    "order_status": "Dispatched",
                    "priority": "High",
                },
                "type": "updated",
                "user": restorer,
                "reason": "Shipment handed off to air freight carrier",
                "at": _ago(days=1, hours=2),
            },
        ],
    )
    add_versioned_record(
        "Orders",
        [
            {
                "data": {
                    "order_id": "ORD002",
                    "customer_name": "Quantum University IT",
                    "product_sku": "NVME-GEN5-4TB",
                    "quantity": 10,
                    "total_amount": 4590,
                    "order_status": "Pending Approval",
                    "priority": "Standard",
                },
                "type": "created",
                "user": admin,
                "reason": "Campus lab storage upgrade order",
                "at": _ago(days=3),
            },
            {
                "data": {
                    "order_id": "ORD002",
                    "customer_name": "Quantum University IT",
                    "product_sku": "NVME-GEN5-4TB",
                    "quantity": 12,
                    "total_amount": 5508,
                    "order_status": "Approved",
                    "priority": "High",
                },
                "type": "updated",
                "user": restorer,
                "reason": "Customer requested +2 extra drives and express priority",
                "at": _ago(hours=11),
            },
        ],
    )

    # -------------------------------------------------------------------------
    # DEPARTMENTS
    # -------------------------------------------------------------------------
    add_versioned_record(
        "Departments",
        [
            {
                "data": {
                    "department_id": "DEP001",
                    "name": "Computer Science & Engineering",
                    "head_name": "Dr. R. Subramanian",
                    "annual_budget": 420000,
                    "headcount": 48,
                    "building": "Turing Block",
                },
                "type": "created",
                "user": admin,
                "reason": "Academic fiscal year department allocation",
                "at": _ago(days=8),
            },
            {
                "data": {
                    "department_id": "DEP001",
                    "name": "Computer Science & Engineering",
                    "head_name": "Dr. R. Subramanian",
                    "annual_budget": 485000,
                    "headcount": 52,
                    "building": "Turing Block",
                },
                "type": "updated",
                "user": admin,
                "reason": "Approved GPU cluster grant expansion",
                "at": _ago(days=2),
            },
        ],
    )
    add_versioned_record(
        "Departments",
        [
            {
                "data": {
                    "department_id": "DEP002",
                    "name": "Data Governance & Security",
                    "head_name": "Dr. Elena Vance",
                    "annual_budget": 310000,
                    "headcount": 21,
                    "building": "Chronos Wing",
                },
                "type": "created",
                "user": admin,
                "reason": "Created governance division record",
                "at": _ago(days=7),
            },
        ],
    )

    # Seed one realistic blocked unauthorized restore attempt in AuditLog for analytics & audit visibility
    db.add(
        AuditLog(
            user_id=viewer.id,
            user_name=viewer.name,
            user_role=viewer.role,
            action="RESTORE_BLOCKED",
            table_name="Students",
            record_identifier="STU001",
            previous_data={"marks": 58},
            new_data={"marks": 85},
            reason="Attempted unauthorized marks rollback without restorer privileges",
            status="blocked",
            error_detail="Permission denied: role 'viewer' cannot restore records.",
            created_at=_ago(hours=1, minutes=30),
        )
    )
    db.add(
        AuditLog(
            user_id=auditor.id,
            user_name=auditor.name,
            user_role=auditor.role,
            action="RESTORE_BLOCKED",
            table_name="Students",
            record_identifier="STU009",
            previous_data={"marks": 96},
            new_data={"marks": 96},
            reason="Verification test of senate transcript lock protection",
            status="blocked",
            error_detail="Protected: Examination Senate ratified final transcript; cannot be altered.",
            created_at=_ago(hours=4),
        )
    )

    db.commit()

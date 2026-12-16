"""SQLAlchemy ORM models for DB Time Machine."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """Platform user with role-based permissions."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(180), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="viewer", index=True)
    title: Mapped[str] = mapped_column(String(120), nullable=False, default="Operator")
    avatar_accent: Mapped[str] = mapped_column(String(32), nullable=False, default="cyan")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    versions: Mapped[list["RecordVersion"]] = relationship(back_populates="changed_by_user")
    audit_logs: Mapped[list["AuditLog"]] = relationship(back_populates="user")

    __table_args__ = (
        CheckConstraint("role IN ('admin', 'restorer', 'auditor', 'viewer')", name="ck_users_role"),
    )


class DatabaseConnection(Base):
    """Registered database target metadata (never stores raw credentials)."""

    __tablename__ = "database_connections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    database_type: Mapped[str] = mapped_column(String(48), nullable=False)
    connection_status: Mapped[str] = mapped_column(String(48), nullable=False)
    environment_badge: Mapped[str] = mapped_column(String(48), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    read_only: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    description: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    tracked_records: Mapped[list["TrackedRecord"]] = relationship(
        back_populates="database", cascade="all, delete-orphan"
    )


class TrackedRecord(Base):
    """Current state and version pointer for a tracked database row."""

    __tablename__ = "tracked_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    database_id: Mapped[int] = mapped_column(
        ForeignKey("database_connections.id", ondelete="CASCADE"), nullable=False, index=True
    )
    table_name: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    record_identifier: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    current_data: Mapped[dict] = mapped_column(JSON, nullable=False)
    current_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    is_locked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    lock_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False, index=True
    )

    database: Mapped["DatabaseConnection"] = relationship(back_populates="tracked_records")
    versions: Mapped[list["RecordVersion"]] = relationship(
        back_populates="tracked_record",
        cascade="all, delete-orphan",
        order_by="RecordVersion.version_number.asc()",
    )

    __table_args__ = (
        UniqueConstraint("database_id", "table_name", "record_identifier", name="uq_tracked_record_key"),
        Index("ix_tracked_table_deleted", "table_name", "is_deleted"),
    )


class RecordVersion(Base):
    """Immutable historical snapshot for a tracked record."""

    __tablename__ = "record_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    tracked_record_id: Mapped[int] = mapped_column(
        ForeignKey("tracked_records.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    snapshot_data: Mapped[dict] = mapped_column(JSON, nullable=False)
    change_type: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    changed_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    changed_by_name: Mapped[str] = mapped_column(String(120), nullable=False)
    change_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    restored_from_version: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)

    tracked_record: Mapped["TrackedRecord"] = relationship(back_populates="versions")
    changed_by_user: Mapped["User | None"] = relationship(back_populates="versions")

    __table_args__ = (
        UniqueConstraint("tracked_record_id", "version_number", name="uq_record_version_num"),
        CheckConstraint(
            "change_type IN ('created', 'updated', 'deleted', 'restored')",
            name="ck_record_versions_change_type",
        ),
        Index("ix_version_record_created", "tracked_record_id", "created_at"),
    )


class AuditLog(Base):
    """Append-only audit trail recording all mutations, restores, and blocked operations."""

    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    user_name: Mapped[str] = mapped_column(String(120), nullable=False)
    user_role: Mapped[str] = mapped_column(String(32), nullable=False)
    action: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    table_name: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    record_identifier: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    previous_data: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    new_data: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="success", index=True)
    error_detail: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)

    user: Mapped["User | None"] = relationship(back_populates="audit_logs")

    __table_args__ = (
        CheckConstraint("status IN ('success', 'failed', 'blocked')", name="ck_audit_status"),
        Index("ix_audit_table_status_created", "table_name", "status", "created_at"),
    )


# --- Controlled Demo Domain Tables (synced transactionally with TrackedRecord) ---


class DemoStudent(Base):
    __tablename__ = "demo_students"

    student_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    roll_number: Mapped[str] = mapped_column(String(48), nullable=False)
    subject: Mapped[str] = mapped_column(String(120), nullable=False)
    marks: Mapped[int] = mapped_column(Integer, nullable=False)
    attendance_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=90)
    semester: Mapped[str] = mapped_column(String(32), nullable=False, default="Sem 5")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="Active")
    is_deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class DemoEmployee(Base):
    __tablename__ = "demo_employees"

    employee_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    department: Mapped[str] = mapped_column(String(80), nullable=False)
    role_title: Mapped[str] = mapped_column(String(100), nullable=False)
    salary_usd: Mapped[int] = mapped_column(Integer, nullable=False)
    performance_rating: Mapped[str] = mapped_column(String(24), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="Active")
    is_deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class DemoProduct(Base):
    __tablename__ = "demo_products"

    product_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    sku: Mapped[str] = mapped_column(String(48), nullable=False)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    unit_price: Mapped[int] = mapped_column(Integer, nullable=False)
    stock_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    warehouse: Mapped[str] = mapped_column(String(64), nullable=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class DemoOrder(Base):
    __tablename__ = "demo_orders"

    order_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    customer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    product_sku: Mapped[str] = mapped_column(String(48), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    total_amount: Mapped[int] = mapped_column(Integer, nullable=False)
    order_status: Mapped[str] = mapped_column(String(40), nullable=False)
    priority: Mapped[str] = mapped_column(String(32), nullable=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class DemoDepartment(Base):
    __tablename__ = "demo_departments"

    department_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    head_name: Mapped[str] = mapped_column(String(120), nullable=False)
    annual_budget: Mapped[int] = mapped_column(Integer, nullable=False)
    headcount: Mapped[int] = mapped_column(Integer, nullable=False)
    building: Mapped[str] = mapped_column(String(64), nullable=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

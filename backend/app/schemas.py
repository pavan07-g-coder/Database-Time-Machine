"""Pydantic request and response schemas."""

from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=180)
    password: str = Field(..., min_length=3, max_length=128)


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    title: str
    avatar_accent: str
    permissions: list[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class DemoAccountOut(BaseModel):
    name: str
    email: str
    role: str
    title: str
    avatar_accent: str
    demo_password: str
    can_restore: bool
    can_edit: bool


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class DatabaseConnectionOut(BaseModel):
    id: int
    name: str
    database_type: str
    connection_status: str
    environment_badge: str
    is_active: bool
    read_only: bool
    description: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ColumnDefinitionOut(BaseModel):
    key: str
    label: str
    type: str
    required: bool = False
    readonly: bool = False
    min: int | None = None
    max: int | None = None


class TableMetaOut(BaseModel):
    table_name: str
    description: str
    primary_key: str
    display_field: str
    total_records: int
    active_records: int
    deleted_records: int
    total_versions: int
    columns: list[ColumnDefinitionOut]


class RecordVersionOut(BaseModel):
    id: int
    tracked_record_id: int
    version_number: int
    snapshot_data: dict[str, Any]
    change_type: str
    changed_by: int | None
    changed_by_name: str
    change_reason: str
    restored_from_version: int | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class TrackedRecordOut(BaseModel):
    id: int
    database_id: int
    table_name: str
    record_identifier: str
    display_name: str
    current_data: dict[str, Any]
    current_version: int
    is_deleted: bool
    is_locked: bool
    lock_reason: str | None = None
    version_count: int = 0
    created_at: datetime
    updated_at: datetime


class PaginatedRecordsOut(BaseModel):
    table_name: str
    columns: list[ColumnDefinitionOut]
    items: list[TrackedRecordOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class RecordDetailOut(BaseModel):
    record: TrackedRecordOut
    columns: list[ColumnDefinitionOut]
    versions: list[RecordVersionOut]


class CreateRecordRequest(BaseModel):
    data: dict[str, Any]
    reason: str = Field(..., min_length=3, max_length=400)


class UpdateRecordRequest(BaseModel):
    data: dict[str, Any]
    reason: str = Field(..., min_length=3, max_length=400)
    expected_version: int = Field(..., ge=1)


class DeleteRecordRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=400)
    expected_version: int = Field(..., ge=1)


class LockToggleRequest(BaseModel):
    is_locked: bool
    lock_reason: str | None = Field(default=None, max_length=255)


class CompareRequest(BaseModel):
    source_version_id: int
    target_version_id: int


class DiffFieldOut(BaseModel):
    field: str
    label: str
    status: str  # added | modified | deleted | unchanged
    old_value: Any = None
    new_value: Any = None


class CompareResponseOut(BaseModel):
    record_id: int
    table_name: str
    record_identifier: str
    display_name: str
    source_version: RecordVersionOut
    target_version: RecordVersionOut
    diffs: list[DiffFieldOut]
    summary: dict[str, int]


class RestorePreviewRequest(BaseModel):
    version_id: int


class SafetyCheckOut(BaseModel):
    name: str
    passed: bool
    detail: str


class RestorePreviewOut(BaseModel):
    record: TrackedRecordOut
    selected_version: RecordVersionOut
    diffs: list[DiffFieldOut]
    summary: dict[str, int]
    safety_checks: list[SafetyCheckOut]
    can_restore: bool
    expected_current_version: int


class RestoreExecuteRequest(BaseModel):
    version_id: int
    reason: str = Field(..., min_length=5, max_length=500)
    expected_current_version: int = Field(..., ge=1)


class RestoreExecuteResponseOut(BaseModel):
    message: str
    record: TrackedRecordOut
    new_version: RecordVersionOut
    restored_from_version: int


class AuditLogOut(BaseModel):
    id: int
    user_id: int | None
    user_name: str
    user_role: str
    action: str
    table_name: str
    record_identifier: str
    previous_data: dict[str, Any] | None
    new_data: dict[str, Any] | None
    reason: str
    status: str
    error_detail: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class PaginatedAuditLogsOut(BaseModel):
    items: list[AuditLogOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class ActivityPointOut(BaseModel):
    date: str
    changes: int
    restores: int
    deletes: int


class RecentActivityOut(BaseModel):
    id: int
    record_id: int
    table_name: str
    record_identifier: str
    display_name: str
    version_number: int
    change_type: str
    changed_by_name: str
    change_reason: str
    created_at: datetime


class DashboardStatsOut(BaseModel):
    environment_mode: str
    active_database_name: str
    total_tracked_records: int
    active_records: int
    deleted_records: int
    total_changes: int
    recoverable_versions: int
    restorations_performed: int
    blocked_or_failed_ops: int
    recent_activity: list[RecentActivityOut]
    activity_series: list[ActivityPointOut]
    featured_demo_record_id: int | None = None


class RecoveryCenterItemOut(BaseModel):
    record: TrackedRecordOut
    latest_version: RecordVersionOut
    previous_recoverable_version: RecordVersionOut | None
    total_versions: int
    last_change_type: str
    last_changed_by: str
    last_changed_at: datetime
    recovery_status: str


class RecoveryCenterOut(BaseModel):
    items: list[RecoveryCenterItemOut]
    recent_restorations: list[AuditLogOut]
    counts: dict[str, int]


class AnalyticsOut(BaseModel):
    changes_over_time: list[ActivityPointOut]
    table_modifications: list[dict[str, Any]]
    user_activity: list[dict[str, Any]]
    change_type_breakdown: list[dict[str, Any]]
    recovery_outcomes: list[dict[str, Any]]
    totals: dict[str, int]


class GlobalSearchHitOut(BaseModel):
    record_id: int
    record_identifier: str
    display_name: str
    table_name: str
    current_version: int
    version_count: int
    is_deleted: bool
    is_locked: bool
    updated_at: datetime
    matched_reason: str
    matched_field: str

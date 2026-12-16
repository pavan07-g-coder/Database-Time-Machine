export type UserRole = 'admin' | 'restorer' | 'auditor' | 'viewer'

export interface User {
  id: number
  name: string
  email: string
  role: UserRole
  title: string
  avatar_accent: string
  permissions: string[]
  created_at: string
}

export interface DemoAccount {
  name: string
  email: string
  role: UserRole
  title: string
  avatar_accent: string
  demo_password: string
  can_restore: boolean
  can_edit: boolean
}

export interface DatabaseConnection {
  id: number
  name: string
  database_type: string
  connection_status: string
  environment_badge: string
  is_active: boolean
  read_only: boolean
  description: string
  created_at: string
}

export interface ColumnDefinition {
  key: string
  label: string
  type: 'string' | 'integer'
  required: boolean
  readonly: boolean
  min?: number
  max?: number
}

export interface TableMeta {
  table_name: string
  description: string
  primary_key: string
  display_field: string
  total_records: number
  active_records: number
  deleted_records: number
  total_versions: number
  columns: ColumnDefinition[]
}

export interface RecordVersion {
  id: number
  tracked_record_id: number
  version_number: number
  snapshot_data: Record<string, string | number | boolean>
  change_type: 'created' | 'updated' | 'deleted' | 'restored'
  changed_by: number | null
  changed_by_name: string
  change_reason: string
  restored_from_version?: number | null
  created_at: string
}

export interface TrackedRecord {
  id: number
  database_id: number
  table_name: string
  record_identifier: string
  display_name: string
  current_data: Record<string, string | number | boolean>
  current_version: number
  is_deleted: boolean
  is_locked: boolean
  lock_reason?: string | null
  version_count: number
  created_at: string
  updated_at: string
}

export interface PaginatedRecords {
  table_name: string
  columns: ColumnDefinition[]
  items: TrackedRecord[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface RecordDetail {
  record: TrackedRecord
  columns: ColumnDefinition[]
  versions: RecordVersion[]
}

export interface DiffField {
  field: string
  label: string
  status: 'added' | 'modified' | 'deleted' | 'unchanged'
  old_value: unknown
  new_value: unknown
}

export interface CompareResponse {
  record_id: number
  table_name: string
  record_identifier: string
  display_name: string
  source_version: RecordVersion
  target_version: RecordVersion
  diffs: DiffField[]
  summary: Record<string, number>
}

export interface SafetyCheck {
  name: string
  passed: boolean
  detail: string
}

export interface RestorePreview {
  record: TrackedRecord
  selected_version: RecordVersion
  diffs: DiffField[]
  summary: Record<string, number>
  safety_checks: SafetyCheck[]
  can_restore: boolean
  expected_current_version: number
}

export interface RestoreExecuteResponse {
  message: string
  record: TrackedRecord
  new_version: RecordVersion
  restored_from_version: number
}

export interface AuditLog {
  id: number
  user_id: number | null
  user_name: string
  user_role: string
  action: string
  table_name: string
  record_identifier: string
  previous_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  reason: string
  status: 'success' | 'failed' | 'blocked'
  error_detail: string | null
  created_at: string
}

export interface PaginatedAuditLogs {
  items: AuditLog[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface ActivityPoint {
  date: string
  changes: number
  restores: number
  deletes: number
}

export interface RecentActivity {
  id: number
  record_id: number
  table_name: string
  record_identifier: string
  display_name: string
  version_number: number
  change_type: 'created' | 'updated' | 'deleted' | 'restored'
  changed_by_name: string
  change_reason: string
  created_at: string
}

export interface DashboardStats {
  environment_mode: string
  active_database_name: string
  total_tracked_records: number
  active_records: number
  deleted_records: number
  total_changes: number
  recoverable_versions: number
  restorations_performed: number
  blocked_or_failed_ops: number
  recent_activity: RecentActivity[]
  activity_series: ActivityPoint[]
  featured_demo_record_id?: number | null
}

export interface RecoveryCenterItem {
  record: TrackedRecord
  latest_version: RecordVersion
  previous_recoverable_version: RecordVersion | null
  total_versions: number
  last_change_type: string
  last_changed_by: string
  last_changed_at: string
  recovery_status: 'recoverable' | 'deleted' | 'restored' | 'locked'
}

export interface RecoveryCenterData {
  items: RecoveryCenterItem[]
  recent_restorations: AuditLog[]
  counts: Record<string, number>
}

export interface AnalyticsData {
  changes_over_time: ActivityPoint[]
  table_modifications: Array<{ table: string; updates: number; restores: number; deletes: number; total: number }>
  user_activity: Array<{ user: string; changes: number; restores: number }>
  change_type_breakdown: Array<{ name: string; value: number }>
  recovery_outcomes: Array<{ name: string; value: number; color: string }>
  totals: Record<string, number>
}

export interface GlobalSearchHit {
  record_id: number
  record_identifier: string
  display_name: string
  table_name: string
  current_version: number
  version_count: number
  is_deleted: boolean
  is_locked: boolean
  updated_at: string
  matched_reason: string
  matched_field: string
}

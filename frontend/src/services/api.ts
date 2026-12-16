import type {
  AnalyticsData,
  CompareResponse,
  DashboardStats,
  DatabaseConnection,
  DemoAccount,
  GlobalSearchHit,
  PaginatedAuditLogs,
  PaginatedRecords,
  RecordDetail,
  RecordVersion,
  RecoveryCenterData,
  RestoreExecuteResponse,
  RestorePreview,
  TableMeta,
  TrackedRecord,
  User,
} from '../types/api'

const TOKEN_STORAGE_KEY = 'db_time_machine_token'

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY)
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
  }
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken()
  const headers = new Headers(options.headers)
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const res = await fetch(`/api${path}`, { ...options, headers })
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const errBody = await res.json()
      if (typeof errBody?.detail === 'string') {
        detail = errBody.detail
      } else if (Array.isArray(errBody?.detail)) {
        detail = errBody.detail.map((d: { msg?: string }) => d.msg || 'Validation error').join(', ')
      }
    } catch {
      // keep default message
    }
    throw new ApiError(detail, res.status)
  }

  return res.json() as Promise<T>
}

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string; token_type: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  getMe: () => request<User>('/auth/me'),
  getDemoAccounts: () => request<DemoAccount[]>('/auth/demo-accounts'),

  getDashboardStats: () => request<DashboardStats>('/dashboard/stats'),
  searchGlobal: (q: string) => request<GlobalSearchHit[]>(`/search?q=${encodeURIComponent(q)}`),

  getDatabases: () => request<DatabaseConnection[]>('/databases'),
  getTables: () => request<TableMeta[]>('/tables'),
  getTableRecords: (
    tableName: string,
    params: {
      search?: string
      status_filter?: string
      sort_by?: string
      sort_dir?: string
      page?: number
      page_size?: number
    },
  ) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.status_filter) qs.set('status_filter', params.status_filter)
    if (params.sort_by) qs.set('sort_by', params.sort_by)
    if (params.sort_dir) qs.set('sort_dir', params.sort_dir)
    if (params.page) qs.set('page', String(params.page))
    if (params.page_size) qs.set('page_size', String(params.page_size))
    return request<PaginatedRecords>(`/tables/${encodeURIComponent(tableName)}/records?${qs.toString()}`)
  },

  getRecordDetail: (recordId: number) => request<RecordDetail>(`/records/${recordId}`),
  getRecordHistory: (recordId: number) => request<RecordVersion[]>(`/records/${recordId}/history`),
  createRecord: (tableName: string, data: Record<string, unknown>, reason: string) =>
    request<TrackedRecord>(`/tables/${encodeURIComponent(tableName)}/records`, {
      method: 'POST',
      body: JSON.stringify({ data, reason }),
    }),
  updateRecord: (
    recordId: number,
    data: Record<string, unknown>,
    reason: string,
    expected_version: number,
  ) =>
    request<TrackedRecord>(`/records/${recordId}`, {
      method: 'PATCH',
      body: JSON.stringify({ data, reason, expected_version }),
    }),
  softDeleteRecord: (recordId: number, reason: string, expected_version: number) =>
    request<TrackedRecord>(`/records/${recordId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason, expected_version }),
    }),
  toggleLock: (recordId: number, is_locked: boolean, lock_reason?: string) =>
    request<TrackedRecord>(`/records/${recordId}/lock`, {
      method: 'POST',
      body: JSON.stringify({ is_locked, lock_reason }),
    }),

  compareVersions: (recordId: number, source_version_id: number, target_version_id: number) =>
    request<CompareResponse>(`/records/${recordId}/compare`, {
      method: 'POST',
      body: JSON.stringify({ source_version_id, target_version_id }),
    }),

  previewRestore: (recordId: number, version_id: number) =>
    request<RestorePreview>(`/records/${recordId}/restore/preview`, {
      method: 'POST',
      body: JSON.stringify({ version_id }),
    }),
  executeRestore: (
    recordId: number,
    version_id: number,
    reason: string,
    expected_current_version: number,
  ) =>
    request<RestoreExecuteResponse>(`/records/${recordId}/restore`, {
      method: 'POST',
      body: JSON.stringify({ version_id, reason, expected_current_version }),
    }),

  getRecoveryCenter: (params: {
    table_name?: string
    user_name?: string
    change_type?: string
    recovery_status?: string
    date_from?: string
    date_to?: string
  }) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, v)
    })
    return request<RecoveryCenterData>(`/recovery-center?${qs.toString()}`)
  },

  getAuditLogs: (params: {
    search?: string
    table_name?: string
    status_filter?: string
    page?: number
    page_size?: number
  }) => {
    const qs = new URLSearchParams()
    if (params.search) qs.set('search', params.search)
    if (params.table_name) qs.set('table_name', params.table_name)
    if (params.status_filter) qs.set('status_filter', params.status_filter)
    if (params.page) qs.set('page', String(params.page))
    if (params.page_size) qs.set('page_size', String(params.page_size))
    return request<PaginatedAuditLogs>(`/audit-logs?${qs.toString()}`)
  },
  getAuditSecurityNotes: () =>
    request<{ append_only_api: boolean; delete_or_modify_endpoints: boolean; notes: string[] }>(
      '/audit-logs/security-notes',
    ),

  getAnalytics: () => request<AnalyticsData>('/analytics'),
}

import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowUpDown,
  Clock,
  Database,
  Edit3,
  GitCompareArrows,
  Lock,
  Plus,
  Search,
  Trash2,
  Unlock,
} from 'lucide-react'
import { api, ApiError } from '../services/api'
import type { ColumnDefinition, PaginatedRecords, TableMeta, TrackedRecord } from '../types/api'
import { useAuth } from '../context/AuthContext'
import { formatDateTime } from '../utils/format'
import { RecordEditorModal } from '../components/RecordEditorModal'

export function ExplorerPage() {
  const [tables, setTables] = useState<TableMeta[]>([])
  const [selectedTable, setSelectedTable] = useState<string>('Students')
  const [recordsPage, setRecordsPage] = useState<PaginatedRecords | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'deleted' | 'locked'>('all')
  const [sortBy, setSortBy] = useState('record_identifier')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [selectedRecord, setSelectedRecord] = useState<TrackedRecord | null>(null)
  const [editorState, setEditorState] = useState<{
    open: boolean
    mode: 'create' | 'edit'
    record?: TrackedRecord | null
  }>({ open: false, mode: 'create', record: null })
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const navigate = useNavigate()
  const { can } = useAuth()

  const loadTables = useCallback(async () => {
    const tbls = await api.getTables()
    setTables(tbls)
  }, [])

  const loadRecords = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.getTableRecords(selectedTable, {
        search,
        status_filter: statusFilter,
        sort_by: sortBy,
        sort_dir: sortDir,
        page,
        page_size: 8,
      })
      setRecordsPage(res)
      if (res.items.length > 0) {
        setSelectedRecord((prev) => res.items.find((i) => i.id === prev?.id) ?? res.items[0])
      } else {
        setSelectedRecord(null)
      }
    } finally {
      setLoading(false)
    }
  }, [selectedTable, search, statusFilter, sortBy, sortDir, page])

  useEffect(() => {
    void loadTables()
  }, [loadTables])

  useEffect(() => {
    void loadRecords()
  }, [loadRecords])

  const toggleSort = (colKey: string) => {
    if (sortBy === colKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(colKey)
      setSortDir('asc')
    }
    setPage(1)
  }

  const handleSoftDelete = async (rec: TrackedRecord) => {
    const reason = window.prompt(
      `Soft-delete ${rec.table_name}#${rec.record_identifier}? Enter an audit reason (it can be recovered later in Recovery Center):`,
      'Archived obsolete entry from active table',
    )
    if (!reason || reason.trim().length < 3) return
    try {
      await api.softDeleteRecord(rec.id, reason.trim(), rec.current_version)
      setFeedback({
        type: 'success',
        text: `Soft-deleted ${rec.record_identifier}. Recoverable anytime from Recovery Center.`,
      })
      await Promise.all([loadTables(), loadRecords()])
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Soft delete failed.',
      })
    }
  }

  const handleToggleLock = async (rec: TrackedRecord) => {
    try {
      const nextLock = !rec.is_locked
      const lockReason = nextLock
        ? window.prompt('Enter governance lock reason:', 'Protected by administrator policy') ||
          'Protected by administrator policy'
        : undefined
      await api.toggleLock(rec.id, nextLock, lockReason)
      setFeedback({
        type: 'success',
        text: `${rec.record_identifier} is now ${nextLock ? 'locked' : 'unlocked'}.`,
      })
      await loadRecords()
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Lock update failed.',
      })
    }
  }

  const columns: ColumnDefinition[] = recordsPage?.columns ?? []

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Database Explorer</h1>
          <p className="text-sm text-slate-400">
            Browse versioned tables, inspect current rows, or create/update records with automatic
            snapshot history.
          </p>
        </div>
        {can('create') && (
          <button
            type="button"
            onClick={() => setEditorState({ open: true, mode: 'create', record: null })}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-cyanGlow transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New {selectedTable.slice(0, -1)}
          </button>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left panel: Tables */}
        <aside className="temporal-panel rounded-2xl p-4 lg:col-span-3">
          <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-cyan-300">
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            Tracked Tables
          </h2>
          <ul className="space-y-2">
            {tables.map((tbl) => {
              const active = tbl.table_name === selectedTable
              return (
                <li key={tbl.table_name}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTable(tbl.table_name)
                      setSortBy('record_identifier')
                      setPage(1)
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-cyan-400/60 bg-cyan-500/15 shadow-cyanGlow'
                        : 'border-slate-800/80 bg-slate-950/50 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-semibold text-white">
                        {tbl.table_name}
                      </span>
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
                        {tbl.total_records} rows
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{tbl.description}</p>
                    <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-slate-400">
                      <span>{tbl.total_versions} versions</span>
                      {tbl.deleted_records > 0 && (
                        <span className="text-rose-300">· {tbl.deleted_records} deleted</span>
                      )}
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>

        {/* Right panel: Table Grid + Selected Details */}
        <div className="space-y-4 lg:col-span-9">
          {/* Controls */}
          <div className="temporal-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
            <div className="relative min-w-[220px] flex-1">
              <label htmlFor="table-search" className="visually-hidden">
                Search table records
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="table-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder={`Filter ${selectedTable} by ID, name, or field value...`}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none sm:text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'active', 'deleted', 'locked'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    setStatusFilter(f)
                    setPage(1)
                  }}
                  className={`rounded-lg border px-3 py-1.5 font-mono text-xs uppercase transition ${
                    statusFilter === f
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700/70 bg-slate-900/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* Data Table */}
          <div className="temporal-panel overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                <caption className="visually-hidden">{selectedTable} records</caption>
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/80 text-xs uppercase tracking-wider text-slate-400">
                    {columns.slice(0, 5).map((col) => (
                      <th key={col.key} scope="col" className="px-4 py-3 font-semibold">
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-cyan-300"
                        >
                          {col.label}
                          <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </th>
                    ))}
                    <th scope="col" className="px-4 py-3 font-semibold">Version / State</th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {loading && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                        Loading {selectedTable} records...
                      </td>
                    </tr>
                  )}
                  {!loading && (recordsPage?.items.length ?? 0) === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                        No records match your current filter.
                      </td>
                    </tr>
                  )}
                  {!loading &&
                    recordsPage?.items.map((rec) => {
                      const isSel = selectedRecord?.id === rec.id
                      return (
                        <tr
                          key={rec.id}
                          onClick={() => setSelectedRecord(rec)}
                          className={`cursor-pointer transition ${
                            isSel ? 'bg-cyan-500/10' : 'hover:bg-slate-900/60'
                          } ${rec.is_deleted ? 'opacity-70' : ''}`}
                        >
                          {columns.slice(0, 5).map((col, idx) => (
                            <td
                              key={col.key}
                              className={`px-4 py-3 ${
                                idx === 0
                                  ? 'font-mono text-xs font-semibold text-cyan-300'
                                  : 'text-xs text-slate-200'
                              }`}
                            >
                              {String(rec.current_data[col.key] ?? '—')}
                            </td>
                          ))}
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                              <span className="rounded-full border border-violet-400/40 bg-violet-500/15 px-2 py-0.5 text-violet-200">
                                v{rec.current_version}
                              </span>
                              {rec.is_deleted && (
                                <span className="rounded-full border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-rose-200">
                                  DELETED
                                </span>
                              )}
                              {rec.is_locked && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-amber-200">
                                  <Lock className="h-3 w-3" aria-hidden="true" /> LOCKED
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => navigate(`/timeline/${rec.id}`)}
                                className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                              >
                                <Clock className="inline h-3.5 w-3.5 mr-1" aria-hidden="true" />
                                Timeline
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate(`/history?recordId=${rec.id}`)}
                                aria-label={`Compare versions for ${rec.record_identifier}`}
                                className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-violet-400/50 hover:text-white"
                              >
                                <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              {can('edit') && !rec.is_deleted && !rec.is_locked && (
                                <button
                                  type="button"
                                  onClick={() => setEditorState({ open: true, mode: 'edit', record: rec })}
                                  aria-label={`Edit ${rec.record_identifier}`}
                                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-cyan-400/50 hover:text-white"
                                >
                                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                              {can('delete') && !rec.is_deleted && !rec.is_locked && (
                                <button
                                  type="button"
                                  onClick={() => handleSoftDelete(rec)}
                                  aria-label={`Soft delete ${rec.record_identifier}`}
                                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-rose-300 hover:border-rose-400/50 hover:bg-rose-500/15"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                              {can('manage_locks') && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleLock(rec)}
                                  aria-label={rec.is_locked ? `Unlock ${rec.record_identifier}` : `Lock ${rec.record_identifier}`}
                                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-amber-300 hover:border-amber-400/50"
                                >
                                  {rec.is_locked ? (
                                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {recordsPage && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
                <span>
                  Showing page {recordsPage.page} of {recordsPage.total_pages} ({recordsPage.total}{' '}
                  total rows)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={recordsPage.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-slate-200 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={recordsPage.page >= recordsPage.total_pages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-slate-200 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Selected Record Quick Inspector */}
          {selectedRecord && (
            <div className="temporal-panel rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <span className="font-mono text-xs text-cyan-300">
                    {selectedRecord.table_name}#{selectedRecord.record_identifier}
                  </span>
                  <h2 className="font-display text-base font-semibold text-white">
                    {selectedRecord.display_name} · Snapshot Details (v{selectedRecord.current_version})
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/timeline/${selectedRecord.id}`)}
                    className="rounded-lg bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    Open Record Timeline ({selectedRecord.version_count} versions)
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {columns.map((col) => (
                  <div key={col.key} className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                    <div className="font-mono text-[10px] uppercase text-slate-400">{col.label}</div>
                    <div className="mt-0.5 truncate font-mono text-xs font-semibold text-white">
                      {String(selectedRecord.current_data[col.key] ?? '—')}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 text-[11px] text-slate-400">
                Last updated: {formatDateTime(selectedRecord.updated_at)}
                {selectedRecord.lock_reason ? ` · ${selectedRecord.lock_reason}` : ''}
              </div>
            </div>
          )}
        </div>
      </div>

      <RecordEditorModal
        open={editorState.open}
        mode={editorState.mode}
        tableName={selectedTable}
        columns={columns}
        record={editorState.record}
        onClose={() => setEditorState((prev) => ({ ...prev, open: false }))}
        onSaved={() => {
          setFeedback({ type: 'success', text: 'New version committed and recorded in Audit Logs.' })
          void Promise.all([loadTables(), loadRecords()])
        }}
      />
    </div>
  )
}

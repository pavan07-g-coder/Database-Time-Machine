import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Filter, Lock, RotateCcw, ShieldAlert, Trash2 } from 'lucide-react'
import { api } from '../services/api'
import type { RecoveryCenterData } from '../types/api'
import { formatDateTime } from '../utils/format'
import { RestoreWorkflowModal } from '../components/RestoreWorkflowModal'

const STATUS_BADGES: Record<string, string> = {
  recoverable: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
  deleted: 'border-rose-400/45 bg-rose-500/15 text-rose-200',
  restored: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  locked: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
}

export function RecoveryCenterPage() {
  const [data, setData] = useState<RecoveryCenterData | null>(null)
  const [tableName, setTableName] = useState('all')
  const [userName, setUserName] = useState('')
  const [changeType, setChangeType] = useState('all')
  const [recoveryStatus, setRecoveryStatus] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [restoreTarget, setRestoreTarget] = useState<{ recordId: number; versionId: number } | null>(
    null,
  )

  const loadCenter = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.getRecoveryCenter({
        table_name: tableName,
        user_name: userName,
        change_type: changeType,
        recovery_status: recoveryStatus,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      })
      setData(res)
    } finally {
      setLoading(false)
    }
  }, [tableName, userName, changeType, recoveryStatus, dateFrom, dateTo])

  useEffect(() => {
    void loadCenter()
  }, [loadCenter])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Recovery Center</h1>
        <p className="text-sm text-slate-400">
          Inspect recently modified rows, recover soft-deleted records, and launch verified
          pre-flight restore previews.
        </p>
      </div>

      {/* Status Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { key: 'recoverable', label: 'Modified & Recoverable', color: 'text-cyan-300' },
          { key: 'deleted', label: 'Soft-Deleted (Recoverable)', color: 'text-rose-300' },
          { key: 'restored', label: 'Recently Restored', color: 'text-emerald-300' },
          { key: 'locked', label: 'Protected / Locked', color: 'text-amber-300' },
        ].map((box) => (
          <button
            key={box.key}
            type="button"
            onClick={() => setRecoveryStatus((prev) => (prev === box.key ? 'all' : box.key))}
            className={`temporal-panel rounded-2xl border p-4 text-left transition ${
              recoveryStatus === box.key ? 'border-cyan-400/60 shadow-cyanGlow' : 'border-slate-800'
            }`}
          >
            <div className="text-xs uppercase tracking-wider text-slate-400">{box.label}</div>
            <div className={`mt-2 font-display text-2xl font-bold ${box.color}`}>
              {data?.counts[box.key] ?? 0}
            </div>
          </button>
        ))}
      </div>

      {/* Filters */}
      <section aria-label="Recovery filters" className="temporal-panel rounded-2xl p-4">
        <div className="mb-3 flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-cyan-300">
          <Filter className="h-3.5 w-3.5" aria-hidden="true" />
          Filter Recoverable Targets
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="rc-table" className="mb-1 block text-[11px] text-slate-400">Table</label>
            <select
              id="rc-table"
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-white"
            >
              <option value="all">All Tables</option>
              <option value="Students">Students</option>
              <option value="Employees">Employees</option>
              <option value="Products">Products</option>
              <option value="Orders">Orders</option>
              <option value="Departments">Departments</option>
            </select>
          </div>
          <div>
            <label htmlFor="rc-user" className="mb-1 block text-[11px] text-slate-400">Operator</label>
            <input
              id="rc-user"
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="e.g. Marcus"
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label htmlFor="rc-type" className="mb-1 block text-[11px] text-slate-400">Last Action</label>
            <select
              id="rc-type"
              value={changeType}
              onChange={(e) => setChangeType(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-white"
            >
              <option value="all">All Changes</option>
              <option value="updated">Updated</option>
              <option value="deleted">Deleted</option>
              <option value="restored">Restored</option>
            </select>
          </div>
          <div>
            <label htmlFor="rc-status" className="mb-1 block text-[11px] text-slate-400">Recovery Status</label>
            <select
              id="rc-status"
              value={recoveryStatus}
              onChange={(e) => setRecoveryStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-white"
            >
              <option value="all">All Statuses</option>
              <option value="recoverable">Recoverable</option>
              <option value="deleted">Soft-Deleted</option>
              <option value="restored">Restored</option>
              <option value="locked">Locked</option>
            </select>
          </div>
          <div>
            <label htmlFor="rc-from" className="mb-1 block text-[11px] text-slate-400">From Date</label>
            <input
              id="rc-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label htmlFor="rc-to" className="mb-1 block text-[11px] text-slate-400">To Date</label>
            <input
              id="rc-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-white"
            />
          </div>
        </div>
      </section>

      {/* Recoverable Queue */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="temporal-panel rounded-2xl p-5 lg:col-span-8">
          <h2 className="mb-4 font-display text-base font-semibold text-white">
            Recoverable &amp; Recently Modified Records
          </h2>

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-400">Scanning version ledger...</div>
          ) : (data?.items.length ?? 0) === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No records match these filters.
            </div>
          ) : (
            <div className="space-y-3">
              {data?.items.map((item) => {
                const targetVersion = item.previous_recoverable_version ?? item.latest_version
                return (
                  <div
                    key={item.record.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/65 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-cyan-300">
                          {item.record.table_name}#{item.record.record_identifier}
                        </span>
                        <span className="font-semibold text-white">{item.record.display_name}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${
                            STATUS_BADGES[item.recovery_status] || STATUS_BADGES.recoverable
                          }`}
                        >
                          {item.recovery_status === 'deleted' && (
                            <Trash2 className="mr-1 inline h-3 w-3" aria-hidden="true" />
                          )}
                          {item.recovery_status === 'locked' && (
                            <Lock className="mr-1 inline h-3 w-3" aria-hidden="true" />
                          )}
                          {item.recovery_status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{item.latest_version.change_reason}</p>
                      <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                        Active: v{item.record.current_version} · {item.total_versions} versions · Last by{' '}
                        {item.last_changed_by} ({formatDateTime(item.last_changed_at)})
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        to={`/timeline/${item.record.id}`}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50"
                      >
                        Timeline
                      </Link>
                      {item.previous_recoverable_version && (
                        <button
                          type="button"
                          onClick={() =>
                            setRestoreTarget({
                              recordId: item.record.id,
                              versionId: targetVersion.id,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white shadow-cyanGlow"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          {item.record.is_deleted
                            ? `Recover (v${targetVersion.version_number})`
                            : `Restore v${targetVersion.version_number}`}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Recent Restoration Operations */}
        <section className="temporal-panel rounded-2xl p-5 lg:col-span-4">
          <h2 className="mb-4 font-display text-base font-semibold text-white">
            Recent Restoration Operations
          </h2>
          <ul className="space-y-2.5">
            {(data?.recent_restorations ?? []).map((log) => (
              <li
                key={log.id}
                className={`rounded-xl border p-3 text-xs ${
                  log.status === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                    : 'border-amber-500/35 bg-amber-500/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between font-mono">
                  <span className="font-semibold text-white">
                    {log.table_name}#{log.record_identifier}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${
                      log.status === 'success'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {log.status}
                  </span>
                </div>
                <p className="mt-1 text-slate-300">{log.reason}</p>
                {log.error_detail && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-200">
                    <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {log.error_detail}
                  </p>
                )}
                <div className="mt-1.5 font-mono text-[10px] text-slate-400">
                  {log.user_name} ({log.user_role}) · {formatDateTime(log.created_at)}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <RestoreWorkflowModal
        open={Boolean(restoreTarget)}
        recordId={restoreTarget?.recordId ?? null}
        versionId={restoreTarget?.versionId ?? null}
        onClose={() => setRestoreTarget(null)}
        onRestored={() => void loadCenter()}
      />
    </div>
  )
}

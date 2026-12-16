import { Fragment, useCallback, useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Lock, Search, ShieldCheck } from 'lucide-react'
import { api } from '../services/api'
import type { PaginatedAuditLogs } from '../types/api'
import { formatFullTimestamp } from '../utils/format'

const STATUS_CLASS: Record<string, string> = {
  success: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  blocked: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  failed: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
}

export function AuditLogsPage() {
  const [logsPage, setLogsPage] = useState<PaginatedAuditLogs | null>(null)
  const [securityNotes, setSecurityNotes] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [tableName, setTableName] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  const loadLogs = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.getAuditLogs({
        search,
        table_name: tableName,
        status_filter: statusFilter,
        page,
        page_size: 12,
      })
      setLogsPage(res)
    } finally {
      setLoading(false)
    }
  }, [search, tableName, statusFilter, page])

  useEffect(() => {
    void loadLogs()
  }, [loadLogs])

  useEffect(() => {
    api.getAuditSecurityNotes().then((res) => setSecurityNotes(res.notes)).catch(() => {})
  }, [])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Immutable Audit Logs</h1>
          <p className="text-sm text-slate-400">
            Append-only forensic ledger tracking all edits, soft deletes, restorations, and blocked
            attempts.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-200">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Append-Only API Enforced
        </span>
      </div>

      {/* Filters */}
      <div className="temporal-panel flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <div className="relative min-w-[220px] flex-1">
          <label htmlFor="audit-search" className="visually-hidden">Search audit logs</label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="audit-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search user, record ID, action, or reason..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950/80 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none sm:text-sm"
          />
        </div>

        <select
          aria-label="Filter by table"
          value={tableName}
          onChange={(e) => {
            setTableName(e.target.value)
            setPage(1)
          }}
          className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Tables</option>
          <option value="Students">Students</option>
          <option value="Employees">Employees</option>
          <option value="Products">Products</option>
          <option value="Orders">Orders</option>
          <option value="Departments">Departments</option>
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
          className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Outcomes</option>
          <option value="success">Success</option>
          <option value="blocked">Blocked</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {/* Audit Table */}
      <div className="temporal-panel overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <caption className="visually-hidden">System audit logs</caption>
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/80 uppercase tracking-wider text-slate-400">
                <th scope="col" className="px-4 py-3">Timestamp</th>
                <th scope="col" className="px-4 py-3">Operator</th>
                <th scope="col" className="px-4 py-3">Action</th>
                <th scope="col" className="px-4 py-3">Target</th>
                <th scope="col" className="px-4 py-3">Reason</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3 text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                    Loading audit trail...
                  </td>
                </tr>
              )}
              {!loading &&
                logsPage?.items.map((log) => {
                  const isExpanded = expandedId === log.id
                  return (
                    <Fragment key={log.id}>
                      <tr className="hover:bg-slate-900/55">
                        <td className="px-4 py-3 font-mono text-slate-300">
                          {formatFullTimestamp(log.created_at)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-white">{log.user_name}</div>
                          <div className="font-mono text-[10px] uppercase text-slate-400">
                            {log.user_role}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-cyan-300">
                          {log.action}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-200">
                          {log.table_name}#{log.record_identifier}
                        </td>
                        <td className="max-w-xs px-4 py-3 text-slate-300">
                          <div className="truncate">{log.reason}</div>
                          {log.error_detail && (
                            <div className="truncate text-[11px] text-amber-300">{log.error_detail}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${
                              STATUS_CLASS[log.status] || STATUS_CLASS.success
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : log.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200 hover:border-cyan-400/50"
                          >
                            Diff JSON
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-950/85">
                          <td colSpan={7} className="px-4 py-4">
                            <div className="grid gap-4 md:grid-cols-2">
                              <div>
                                <div className="mb-1 font-mono text-[10px] uppercase text-rose-300">
                                  Previous Data
                                </div>
                                <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-900/80 p-3 font-mono text-[11px] text-slate-200">
                                  {JSON.stringify(log.previous_data, null, 2)}
                                </pre>
                              </div>
                              <div>
                                <div className="mb-1 font-mono text-[10px] uppercase text-emerald-300">
                                  New / Requested Data
                                </div>
                                <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-900/80 p-3 font-mono text-[11px] text-slate-200">
                                  {JSON.stringify(log.new_data, null, 2)}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
            </tbody>
          </table>
        </div>

        {logsPage && (
          <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
            <span>
              Page {logsPage.page} of {logsPage.total_pages} ({logsPage.total} entries)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={logsPage.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-slate-200 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={logsPage.page >= logsPage.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-slate-200 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Security & Demo Limitations Callout */}
      <section className="temporal-panel rounded-2xl border border-violet-500/35 p-5">
        <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
          <ShieldCheck className="h-4 w-4 text-violet-300" aria-hidden="true" />
          Audit Immutability &amp; Demo Environment Limitations
        </h2>
        <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-300">
          {securityNotes.map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}

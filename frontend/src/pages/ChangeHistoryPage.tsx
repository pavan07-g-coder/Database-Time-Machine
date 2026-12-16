import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { GitCompareArrows, RotateCcw } from 'lucide-react'
import { api } from '../services/api'
import type { CompareResponse, GlobalSearchHit, RecordDetail, RecentActivity } from '../types/api'
import { CHANGE_TYPE_META, formatDateTime } from '../utils/format'
import { DiffViewer } from '../components/DiffViewer'
import { RestoreWorkflowModal } from '../components/RestoreWorkflowModal'

export function ChangeHistoryPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const [records, setRecords] = useState<GlobalSearchHit[]>([])
  const [selectedRecordId, setSelectedRecordId] = useState<number | null>(null)
  const [detail, setDetail] = useState<RecordDetail | null>(null)
  const [sourceVerId, setSourceVerId] = useState<number | null>(null)
  const [targetVerId, setTargetVerId] = useState<number | null>(null)
  const [comparison, setComparison] = useState<CompareResponse | null>(null)
  const [recentStream, setRecentStream] = useState<RecentActivity[]>([])
  const [restoreOpen, setRestoreOpen] = useState(false)

  useEffect(() => {
    async function init() {
      const [hits, dash] = await Promise.all([api.searchGlobal('0'), api.getDashboardStats()])
      setRecords(hits)
      setRecentStream(dash.recent_activity)

      const qRecId = Number(searchParams.get('recordId'))
      const initialId = qRecId || dash.featured_demo_record_id || hits[0]?.record_id
      if (initialId) setSelectedRecordId(initialId)
    }
    void init()
  }, [searchParams])

  const loadRecord = useCallback(
    async (recId: number) => {
      const d = await api.getRecordDetail(recId)
      setDetail(d)
      if (d.versions.length >= 2) {
        const qSrc = Number(searchParams.get('sourceVersionId'))
        const qTgt = Number(searchParams.get('targetVersionId'))
        setSourceVerId(
          d.versions.some((v) => v.id === qSrc) ? qSrc : d.versions[0].id,
        )
        setTargetVerId(
          d.versions.some((v) => v.id === qTgt) ? qTgt : d.versions[d.versions.length - 1].id,
        )
      } else if (d.versions.length === 1) {
        setSourceVerId(d.versions[0].id)
        setTargetVerId(d.versions[0].id)
      }
    },
    [searchParams],
  )

  useEffect(() => {
    if (selectedRecordId) {
      void loadRecord(selectedRecordId)
    }
  }, [selectedRecordId, loadRecord])

  useEffect(() => {
    if (!selectedRecordId || !sourceVerId || !targetVerId) return
    async function runCompare() {
      const res = await api.compareVersions(selectedRecordId!, sourceVerId!, targetVerId!)
      setComparison(res)
    }
    void runCompare()
  }, [selectedRecordId, sourceVerId, targetVerId])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Change History &amp; Version Comparison
        </h1>
        <p className="text-sm text-slate-400">
          Select any two versions of a record to inspect added, modified, or deleted fields side by
          side.
        </p>
      </div>

      {/* Selector Bar */}
      <section className="temporal-panel-glow rounded-2xl p-5">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="cmp-record" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Tracked Record
            </label>
            <select
              id="cmp-record"
              value={selectedRecordId ?? ''}
              onChange={(e) => setSelectedRecordId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              {records.map((r) => (
                <option key={r.record_id} value={r.record_id}>
                  {r.table_name} · {r.record_identifier} ({r.display_name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cmp-source" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Baseline / Previous Version
            </label>
            <select
              id="cmp-source"
              value={sourceVerId ?? ''}
              onChange={(e) => setSourceVerId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              {detail?.versions.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.version_number} — {v.change_type.toUpperCase()} ({formatDateTime(v.created_at)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cmp-target" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Target / Selected Version
            </label>
            <select
              id="cmp-target"
              value={targetVerId ?? ''}
              onChange={(e) => setTargetVerId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              {detail?.versions.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.version_number} — {v.change_type.toUpperCase()} ({formatDateTime(v.created_at)})
                </option>
              ))}
            </select>
          </div>
        </div>

        {comparison && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/65 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-cyan-300">
                  <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
                  v{comparison.source_version.version_number} → v{comparison.target_version.version_number}
                </span>
                <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-emerald-300">
                  +{comparison.summary.added ?? 0} Added
                </span>
                <span className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 font-mono text-amber-200">
                  ~{comparison.summary.modified ?? 0} Modified
                </span>
                <span className="rounded-full border border-rose-400/35 bg-rose-500/10 px-2.5 py-0.5 font-mono text-rose-300">
                  -{comparison.summary.deleted ?? 0} Deleted
                </span>
              </div>

              {detail && sourceVerId && comparison.source_version.version_number !== detail.record.current_version && (
                <button
                  type="button"
                  onClick={() => setRestoreOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white shadow-cyanGlow"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Restore Baseline v{comparison.source_version.version_number}
                </button>
              )}
            </div>

            <DiffViewer
              diffs={comparison.diffs}
              oldLabel={`v${comparison.source_version.version_number} (${comparison.source_version.changed_by_name})`}
              newLabel={`v${comparison.target_version.version_number} (${comparison.target_version.changed_by_name})`}
              showUnchanged
            />
          </div>
        )}
      </section>

      {/* Global Recent Change Stream */}
      <section className="temporal-panel rounded-2xl p-5">
        <h2 className="mb-3 font-display text-base font-semibold text-white">
          Recent Global Change Stream
        </h2>
        <div className="space-y-2">
          {recentStream.map((ev) => {
            const meta = CHANGE_TYPE_META[ev.change_type] || CHANGE_TYPE_META.updated
            return (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${meta.badgeClass}`}>
                      {meta.label} · v{ev.version_number}
                    </span>
                    <span className="font-mono font-semibold text-cyan-300">
                      {ev.table_name}#{ev.record_identifier}
                    </span>
                    <span className="font-semibold text-white">{ev.display_name}</span>
                  </div>
                  <p className="mt-1 text-slate-400">
                    {ev.change_reason} · <span className="text-slate-300">{ev.changed_by_name}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-slate-500">
                    {formatDateTime(ev.created_at)}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(`/timeline/${ev.record_id}`)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-cyan-200 hover:border-cyan-400/50"
                  >
                    Inspect
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <RestoreWorkflowModal
        open={restoreOpen}
        recordId={detail?.record.id ?? null}
        versionId={sourceVerId}
        onClose={() => setRestoreOpen(false)}
        onRestored={() => {
          if (selectedRecordId) void loadRecord(selectedRecordId)
        }}
      />
    </div>
  )
}

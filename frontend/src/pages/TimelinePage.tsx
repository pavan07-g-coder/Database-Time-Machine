import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  GitCompareArrows,
  Lock,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { api } from '../services/api'
import type { GlobalSearchHit, RecordDetail, RecordVersion, RestoreExecuteResponse } from '../types/api'
import { CHANGE_TYPE_META, formatFullTimestamp } from '../utils/format'
import { RestoreWorkflowModal } from '../components/RestoreWorkflowModal'

export function TimelinePage() {
  const { recordId } = useParams()
  const navigate = useNavigate()

  const [recordsList, setRecordsList] = useState<GlobalSearchHit[]>([])
  const [detail, setDetail] = useState<RecordDetail | null>(null)
  const [selectedVerIdx, setSelectedVerIdx] = useState(0)
  const [loading, setLoading] = useState(true)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [flashMessage, setFlashMessage] = useState<string | null>(null)

  const loadDirectory = useCallback(async () => {
    const hits = await api.searchGlobal('0') // matches IDs like STU001, EMP001, PRD001...
    setRecordsList(hits)
    return hits
  }, [])

  const loadDetail = useCallback(async (id: number) => {
    setLoading(true)
    try {
      const data = await api.getRecordDetail(id)
      setDetail(data)
      // Highlight the latest version by default (or v1 if STU001 is currently on broken marks=58? Let user see latest first or click!)
      setSelectedVerIdx(Math.max(0, data.versions.length - 1))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    async function init() {
      const hits = await loadDirectory()
      if (recordId) {
        await loadDetail(Number(recordId))
      } else {
        const dash = await api.getDashboardStats()
        const targetId = dash.featured_demo_record_id ?? hits[0]?.record_id
        if (targetId) {
          navigate(`/timeline/${targetId}`, { replace: true })
        }
      }
    }
    void init()
  }, [recordId, loadDirectory, loadDetail, navigate])

  const versions: RecordVersion[] = detail?.versions ?? []
  const selectedVersion = versions[selectedVerIdx] ?? null
  const isCurrentVersion =
    Boolean(selectedVersion) && selectedVersion?.version_number === detail?.record.current_version

  const handleRestored = (res: RestoreExecuteResponse) => {
    setFlashMessage(res.message)
    if (detail) {
      void loadDetail(detail.record.id)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Record Time Machine</h1>
          <p className="text-sm text-slate-400">
            Navigate forward and backward through immutable record snapshots and restore safely.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="timeline-record-select" className="text-xs font-medium text-slate-300">
            Active Record:
          </label>
          <select
            id="timeline-record-select"
            value={detail?.record.id ?? ''}
            onChange={(e) => navigate(`/timeline/${e.target.value}`)}
            className="rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs font-medium text-white focus:border-cyan-400 focus:outline-none sm:text-sm"
          >
            {recordsList.map((r) => (
              <option key={r.record_id} value={r.record_id}>
                {r.table_name} · {r.record_identifier} ({r.display_name})
              </option>
            ))}
          </select>
        </div>
      </div>

      {flashMessage && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-100"
        >
          <span className="flex items-center gap-2 font-medium">
            <Sparkles className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            {flashMessage}
          </span>
          <button type="button" onClick={() => setFlashMessage(null)} className="text-xs underline">
            Dismiss
          </button>
        </motion.div>
      )}

      {loading && (
        <div className="temporal-panel rounded-2xl p-12 text-center text-sm text-cyan-300">
          Loading historical timeline...
        </div>
      )}

      {!loading && detail && (
        <>
          {/* Record Header + Step Controls */}
          <section className="temporal-panel-glow rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-cyan-200">
                    {detail.record.table_name}#{detail.record.record_identifier}
                  </span>
                  <span className="font-mono text-xs text-slate-400">
                    {versions.length} historical versions
                  </span>
                  {detail.record.is_deleted && (
                    <span className="rounded-full border border-rose-400/45 bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] text-rose-200">
                      SOFT-DELETED
                    </span>
                  )}
                  {detail.record.is_locked && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] text-amber-200">
                      <Lock className="h-3 w-3" aria-hidden="true" /> LOCKED
                    </span>
                  )}
                </div>
                <h2 className="mt-2 font-display text-xl font-bold text-white">
                  {detail.record.display_name}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedVerIdx <= 0}
                  onClick={() => setSelectedVerIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Older
                </button>
                <span className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 font-mono text-xs text-cyan-300">
                  v{selectedVersion?.version_number} / v{detail.record.current_version}
                </span>
                <button
                  type="button"
                  disabled={selectedVerIdx >= versions.length - 1}
                  onClick={() => setSelectedVerIdx((i) => Math.min(versions.length - 1, i + 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/50 disabled:opacity-40"
                >
                  Newer
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Interactive Timeline Nodes */}
            <div className="relative mt-6 pb-2">
              <div
                aria-hidden="true"
                className="absolute left-4 right-4 top-8 h-0.5 bg-gradient-to-r from-emerald-400/45 via-cyan-400/60 to-violet-500/65"
              />
              <div className="relative flex gap-4 overflow-x-auto pb-2">
                {versions.map((ver, idx) => {
                  const meta = CHANGE_TYPE_META[ver.change_type] || CHANGE_TYPE_META.updated
                  const active = idx === selectedVerIdx
                  const isLatest = ver.version_number === detail.record.current_version

                  return (
                    <motion.button
                      key={ver.id}
                      type="button"
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedVerIdx(idx)}
                      className={`relative z-10 min-w-[205px] flex-1 rounded-2xl border p-3.5 text-left transition ${
                        active
                          ? 'border-cyan-400 bg-slate-900/95 shadow-cyanGlow'
                          : 'border-slate-700/70 bg-slate-950/80 hover:border-violet-400/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-mono text-xs font-bold text-white">
                          <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                          Version {ver.version_number}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${meta.badgeClass}`}
                        >
                          {isLatest && !detail.record.is_deleted ? 'ACTIVE' : meta.label}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs text-slate-300">{ver.change_reason}</p>
                      <div className="mt-2.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
                        <span>{ver.changed_by_name}</span>
                        <span>{new Date(ver.created_at).toLocaleDateString()}</span>
                      </div>
                    </motion.button>
                  )
                })}
              </div>
            </div>
          </section>

          {/* Selected Snapshot Details */}
          {selectedVersion && (
            <motion.section
              key={selectedVersion.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="temporal-panel rounded-2xl p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2 font-mono text-xs text-cyan-300">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Snapshot Timestamp: {formatFullTimestamp(selectedVersion.created_at)}
                  </div>
                  <h3 className="mt-1 font-display text-lg font-bold text-white">
                    Version {selectedVersion.version_number} Snapshot State
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    Recorded by <strong className="text-white">{selectedVersion.changed_by_name}</strong> —{' '}
                    {selectedVersion.change_reason}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/history?recordId=${detail.record.id}&sourceVersionId=${selectedVersion.id}&targetVersionId=${
                          versions[versions.length - 1].id
                        }`,
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-violet-400/45 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/25"
                  >
                    <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
                    Compare with Current
                  </button>

                  {(!isCurrentVersion || detail.record.is_deleted) && (
                    <button
                      type="button"
                      onClick={() => setRestoreOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-cyanGlow transition hover:brightness-110"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Preview &amp; Restore v{selectedVersion.version_number}
                    </button>
                  )}
                </div>
              </div>

              {/* Field Cards */}
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {detail.columns.map((col) => {
                  const snapVal = selectedVersion.snapshot_data[col.key]
                  const activeVal = detail.record.current_data[col.key]
                  const differs = snapVal !== activeVal
                  return (
                    <div
                      key={col.key}
                      className={`rounded-xl border p-3.5 ${
                        differs
                          ? 'border-amber-400/50 bg-amber-500/10'
                          : 'border-slate-800 bg-slate-950/65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] uppercase text-slate-400">
                          {col.label}
                        </span>
                        {differs && (
                          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-200">
                            DIFFERS
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 font-mono text-base font-bold text-white">
                        {String(snapVal ?? '—')}
                      </div>
                      {differs && (
                        <div className="mt-1 font-mono text-[11px] text-slate-400">
                          Active: <span className="text-rose-300">{String(activeVal ?? '—')}</span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </motion.section>
          )}
        </>
      )}

      <RestoreWorkflowModal
        open={restoreOpen}
        recordId={detail?.record.id ?? null}
        versionId={selectedVersion?.id ?? null}
        onClose={() => setRestoreOpen(false)}
        onRestored={handleRestored}
      />
    </div>
  )
}

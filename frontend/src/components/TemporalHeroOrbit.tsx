import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, Clock, Database, GitCommitHorizontal, RotateCcw, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { RecordDetail, RecordVersion } from '../types/api'
import { CHANGE_TYPE_META, formatDateTime } from '../utils/format'

interface TemporalHeroOrbitProps {
  featuredRecord: RecordDetail | null
  onQuickRestore: (recordId: number, versionId: number) => void
}

export function TemporalHeroOrbit({ featuredRecord, onQuickRestore }: TemporalHeroOrbitProps) {
  const versions = featuredRecord?.versions ?? []
  const [selectedVersionId, setSelectedVersionId] = useState<number | null>(null)

  useEffect(() => {
    if (versions.length > 0) {
      // Default highlight to v1 if Rahul is still in broken v3 state, otherwise latest
      const latest = versions[versions.length - 1]
      const v1 = versions[0]
      if (featuredRecord?.record.record_identifier === 'STU001' && latest.snapshot_data.marks === 58) {
        setSelectedVersionId(v1.id)
      } else {
        setSelectedVersionId(latest.id)
      }
    }
  }, [featuredRecord?.record.id, versions.length])

  const selectedVersion: RecordVersion | undefined =
    versions.find((v) => v.id === selectedVersionId) ?? versions[versions.length - 1]
  const currentVersion = versions[versions.length - 1]

  if (!featuredRecord || versions.length === 0) {
    return (
      <div className="temporal-panel flex min-h-[270px] items-center justify-center rounded-2xl p-6 text-sm text-slate-400">
        Loading temporal state visualizer...
      </div>
    )
  }

  const isRestorable = selectedVersion && currentVersion && selectedVersion.id !== currentVersion.id

  return (
    <div className="temporal-panel-glow relative overflow-hidden rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/50 pb-3">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-cyan-400" />
          </span>
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-cyan-300">
            Live Temporal Node Stream · {featuredRecord.record.table_name}#{featuredRecord.record.record_identifier}
          </span>
        </div>
        <Link
          to={`/timeline/${featuredRecord.record.id}`}
          className="inline-flex items-center gap-1 font-mono text-xs text-violet-300 transition hover:text-cyan-300"
        >
          Open Full Timeline <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Connected Timeline Nodes */}
      <div className="relative mt-5 px-2 py-3">
        <div
          aria-hidden="true"
          className="absolute left-6 right-6 top-1/2 h-[2px] -translate-y-1/2 bg-gradient-to-r from-emerald-400/50 via-cyan-400/60 to-violet-500/70"
        />
        <div className="relative flex items-center justify-between gap-2 overflow-x-auto pb-1">
          {versions.map((ver) => {
            const isSelected = selectedVersion?.id === ver.id
            const isCurrent = ver.version_number === featuredRecord.record.current_version
            const meta = CHANGE_TYPE_META[ver.change_type] || CHANGE_TYPE_META.updated

            return (
              <motion.button
                key={ver.id}
                type="button"
                whileHover={{ y: -3, scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                onClick={() => setSelectedVersionId(ver.id)}
                className={`relative z-10 flex min-w-[92px] flex-col items-center rounded-xl border px-3 py-2.5 text-center transition ${
                  isSelected
                    ? 'border-cyan-400 bg-slate-900/95 shadow-cyanGlow'
                    : 'border-slate-700/70 bg-slate-950/85 hover:border-violet-400/60'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                  <span className="font-mono text-xs font-bold text-white">v{ver.version_number}</span>
                </div>
                <span className="mt-1 font-mono text-[10px] uppercase tracking-wide text-slate-300">
                  {isCurrent ? 'ACTIVE' : meta.label}
                </span>
                {typeof ver.snapshot_data.marks === 'number' && (
                  <span className="mt-1 rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[11px] text-cyan-200">
                    Marks: {ver.snapshot_data.marks}
                  </span>
                )}
              </motion.button>
            )
          })}
        </div>
      </div>

      {/* Selected Snapshot Preview */}
      {selectedVersion && (
        <motion.div
          key={selectedVersion.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="mt-3 rounded-xl border border-slate-700/60 bg-slate-950/75 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitCommitHorizontal className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              <span className="font-mono text-xs font-semibold text-white">
                Snapshot v{selectedVersion.version_number} · {featuredRecord.record.display_name}
              </span>
              {selectedVersion.version_number === featuredRecord.record.current_version ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
                  <Sparkles className="h-3 w-3" aria-hidden="true" /> CURRENT STATE
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/40 bg-violet-500/15 px-2 py-0.5 font-mono text-[10px] text-violet-200">
                  <Clock className="h-3 w-3" aria-hidden="true" /> HISTORICAL SNAPSHOT
                </span>
              )}
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              {formatDateTime(selectedVersion.created_at)} by {selectedVersion.changed_by_name}
            </span>
          </div>

          <p className="mt-2 text-xs text-slate-300">{selectedVersion.change_reason}</p>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Object.entries(selectedVersion.snapshot_data)
              .slice(0, 4)
              .map(([key, val]) => {
                const activeVal = currentVersion?.snapshot_data[key]
                const changed = activeVal !== val
                return (
                  <div
                    key={key}
                    className={`rounded-lg border px-2.5 py-1.5 ${
                      changed
                        ? 'border-amber-400/45 bg-amber-500/10'
                        : 'border-slate-800 bg-slate-900/70'
                    }`}
                  >
                    <div className="font-mono text-[10px] uppercase text-slate-400">{key}</div>
                    <div className="mt-0.5 truncate font-mono text-xs font-semibold text-white">
                      {String(val)}
                    </div>
                  </div>
                )
              })}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
              <Database className="h-3.5 w-3.5 text-violet-400" aria-hidden="true" />
              Current active marks: <strong className="font-mono text-white">{String(currentVersion?.snapshot_data.marks ?? '—')}</strong>
            </span>
            {isRestorable ? (
              <button
                type="button"
                onClick={() => onQuickRestore(featuredRecord.record.id, selectedVersion.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white shadow-cyanGlow transition hover:brightness-110"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Preview &amp; Restore v{selectedVersion.version_number}
              </button>
            ) : (
              <span className="font-mono text-[11px] text-emerald-300">
                Viewing current active database state
              </span>
            )}
          </div>
        </motion.div>
      )}
    </div>
  )
}

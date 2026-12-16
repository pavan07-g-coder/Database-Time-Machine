import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  History,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { api, ApiError } from '../services/api'
import type { RestoreExecuteResponse, RestorePreview } from '../types/api'
import { formatFullTimestamp } from '../utils/format'
import { DiffViewer } from './DiffViewer'
import { useAuth } from '../context/AuthContext'

interface RestoreWorkflowModalProps {
  open: boolean
  recordId: number | null
  versionId: number | null
  onClose: () => void
  onRestored: (result: RestoreExecuteResponse) => void
}

const REASON_PRESETS = [
  'Marks were accidentally modified during batch import.',
  'Reverting unintended typo to verified snapshot.',
  'Recovering accidentally soft-deleted record.',
]

export function RestoreWorkflowModal({
  open,
  recordId,
  versionId,
  onClose,
  onRestored,
}: RestoreWorkflowModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const { user, setAuthModalOpen } = useAuth()

  const [preview, setPreview] = useState<RestorePreview | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [step, setStep] = useState<'preview' | 'confirm' | 'success'>('preview')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<RestoreExecuteResponse | null>(null)

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    if (open && !dlg.open) {
      setStep('preview')
      setReason('')
      setError(null)
      setResult(null)
      dlg.showModal()
    } else if (!open && dlg.open) {
      dlg.close()
    }
  }, [open])

  useEffect(() => {
    if (!open || !recordId || !versionId) return
    let active = true
    async function loadPreview() {
      setLoading(true)
      setError(null)
      try {
        const data = await api.previewRestore(recordId!, versionId!)
        if (active) setPreview(data)
      } catch (err) {
        if (active) {
          setPreview(null)
          setError(err instanceof ApiError ? err.message : 'Unable to load restore preview.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadPreview()
    return () => {
      active = false
    }
  }, [open, recordId, versionId, user?.id])

  const handleConfirmExecute = async () => {
    if (!preview || !recordId || !versionId) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await api.executeRestore(
        recordId,
        versionId,
        reason.trim(),
        preview.expected_current_version,
      )
      setResult(res)
      setStep('success')
      onRestored(res)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Restore transaction failed and was rolled back.')
      setStep('preview')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="restore-modal-title"
      onClose={onClose}
      className="w-full max-w-3xl rounded-2xl"
    >
      <div className="temporal-panel-glow max-h-[88vh] overflow-y-auto rounded-2xl p-6 text-slate-100">
        <div className="flex items-start justify-between gap-4 border-b border-slate-700/50 pb-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-cyan-300">
              Transactional Safe Restore Protocol
            </p>
            <h1 id="restore-modal-title" className="mt-1 font-display text-xl font-bold text-white">
              {step === 'success'
                ? 'Temporal Restoration Complete'
                : preview
                  ? `Restore ${preview.record.table_name}#${preview.record.record_identifier} to v${preview.selected_version.version_number}`
                  : 'Restore Preview & Safety Verification'}
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close restore modal"
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900/70 text-slate-300 hover:border-cyan-400/50 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {loading && (
            <div className="flex items-center justify-center gap-3 py-10 text-sm text-cyan-300">
              <History className="h-5 w-5 animate-spin" aria-hidden="true" />
              Running pre-flight safety checks and snapshot diff...
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-500/10 p-4 text-sm text-rose-200">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                  {error}
                </span>
                {error.toLowerCase().includes('sign in') && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      setAuthModalOpen(true)
                    }}
                    className="rounded-lg bg-cyan-500/20 px-3 py-1 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </div>
          )}

          {!loading && preview && step === 'preview' && (
            <>
              {/* Metadata summary */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Active Version</div>
                  <div className="mt-1 font-mono text-lg font-bold text-white">
                    v{preview.record.current_version}{' '}
                    {preview.record.is_deleted && (
                      <span className="ml-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-300">
                        DELETED
                      </span>
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-violet-500/40 bg-violet-500/10 p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-violet-300">Target Snapshot</div>
                  <div className="mt-1 font-mono text-lg font-bold text-white">
                    v{preview.selected_version.version_number}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-300">
                    {formatFullTimestamp(preview.selected_version.created_at)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Snapshot Author</div>
                  <div className="mt-1 text-sm font-semibold text-cyan-200">
                    {preview.selected_version.changed_by_name}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-400">
                    {preview.selected_version.change_reason}
                  </div>
                </div>
              </div>

              {/* Diff Preview */}
              <div>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Impact Preview (Active State → Restored Snapshot)
                </h2>
                <DiffViewer
                  diffs={preview.diffs}
                  oldLabel={`Current (v${preview.record.current_version})`}
                  newLabel={`Restore Target (v${preview.selected_version.version_number})`}
                  showUnchanged={false}
                />
              </div>

              {/* Safety Checks */}
              <div>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Backend Pre-Flight Safety Checks
                </h2>
                <ul className="space-y-2">
                  {preview.safety_checks.map((chk) => (
                    <li
                      key={chk.name}
                      className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                        chk.passed
                          ? 'border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-100'
                          : 'border-rose-500/40 bg-rose-500/10 text-rose-100'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {chk.passed ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                        )}
                        <div>
                          <div className="font-semibold">{chk.name}</div>
                          <div className="mt-0.5 text-slate-300">{chk.detail}</div>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] font-semibold uppercase">
                        {chk.passed ? 'PASS' : 'BLOCKED'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Reason Input */}
              <div>
                <label htmlFor="restore-reason" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Restoration Reason (Required for Immutable Audit Log)
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setReason(preset)}
                      className="rounded-full border border-slate-700 bg-slate-900/75 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-cyan-400/50 hover:text-cyan-200"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  id="restore-reason"
                  rows={2}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain why this record is being restored (min 5 characters)..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-700/50 pt-4">
                {!preview.can_restore && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      setAuthModalOpen(true)
                    }}
                    className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                  >
                    Switch Operator Role
                  </button>
                )}
                <div className="ml-auto flex items-center gap-2.5">
                  <button
                    type="button"
                    autoFocus
                    onClick={onClose}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!preview.can_restore || reason.trim().length < 5}
                    onClick={() => setStep('confirm')}
                    className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-cyanGlow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Continue to Confirmation
                  </button>
                </div>
              </div>
            </>
          )}

          {!loading && preview && step === 'confirm' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-100">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
                  <div>
                    <h2 className="font-semibold text-white">Confirm Atomic Restoration Transaction</h2>
                    <p className="mt-1 text-xs leading-relaxed text-amber-100/90">
                      This will update the live record{' '}
                      <span className="font-mono font-semibold">{preview.record.record_identifier}</span> from{' '}
                      <span className="font-mono">v{preview.record.current_version}</span> to a brand-new version{' '}
                      <span className="font-mono">v{preview.record.current_version + 1}</span> using snapshot{' '}
                      <span className="font-mono">v{preview.selected_version.version_number}</span>. Existing
                      historical versions will remain permanently preserved.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-4 text-xs">
                <div className="text-slate-400">Recorded Audit Reason:</div>
                <div className="mt-1 font-medium text-white">&ldquo;{reason.trim()}&rdquo;</div>
                <div className="mt-2 text-slate-400">
                  Authorized Operator: <span className="text-cyan-300">{user?.name} ({user?.role})</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-700/50 pt-4">
                <button
                  type="button"
                  autoFocus
                  disabled={submitting}
                  onClick={() => setStep('preview')}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
                >
                  Back to Preview
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmExecute}
                  className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 py-2 text-sm font-semibold text-slate-950 shadow-lg transition hover:brightness-110 disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  {submitting ? 'Executing Transaction...' : 'Execute Safe Restore'}
                </button>
              </div>
            </div>
          )}

          {step === 'success' && result && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              className="space-y-4 py-3 text-center"
            >
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-400/50 bg-emerald-500/15 text-emerald-300 shadow-[0_0_32px_rgba(16,185,129,0.35)]">
                <Sparkles className="h-8 w-8" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  New Version v{result.new_version.version_number} Committed
                </h2>
                <p className="mt-1.5 text-sm text-slate-300">{result.message}</p>
              </div>
              <div className="mx-auto max-w-md rounded-xl border border-slate-700/60 bg-slate-900/75 p-3.5 text-left font-mono text-xs text-slate-200">
                <div>Record: {result.record.table_name}#{result.record.record_identifier}</div>
                <div className="mt-1 text-emerald-300">
                  Change Type: RESTORED (from v{result.restored_from_version})
                </div>
                <div className="mt-1 text-cyan-300">Audit Ledger: APPENDED</div>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  autoFocus
                  onClick={onClose}
                  className="rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-6 py-2.5 text-sm font-semibold text-white shadow-cyanGlow"
                >
                  Done
                </button>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </dialog>
  )
}

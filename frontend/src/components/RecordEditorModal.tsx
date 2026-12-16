import { useEffect, useRef, useState } from 'react'
import { Save, X } from 'lucide-react'
import { api, ApiError } from '../services/api'
import type { ColumnDefinition, TrackedRecord } from '../types/api'

interface RecordEditorModalProps {
  open: boolean
  mode: 'create' | 'edit'
  tableName: string
  columns: ColumnDefinition[]
  record?: TrackedRecord | null
  onClose: () => void
  onSaved: (record: TrackedRecord) => void
}

export function RecordEditorModal({
  open,
  mode,
  tableName,
  columns,
  record,
  onClose,
  onSaved,
}: RecordEditorModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const [formState, setFormState] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    if (open && !dlg.open) {
      const initial: Record<string, string> = {}
      columns.forEach((col) => {
        if (mode === 'edit' && record) {
          initial[col.key] = String(record.current_data[col.key] ?? '')
        } else {
          initial[col.key] = ''
        }
      })
      setFormState(initial)
      setReason(mode === 'create' ? 'Initial record entry' : '')
      setError(null)
      dlg.showModal()
    } else if (!open && dlg.open) {
      dlg.close()
    }
  }, [open, mode, columns, record])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const payload: Record<string, unknown> = {}
      for (const col of columns) {
        const raw = (formState[col.key] ?? '').trim()
        payload[col.key] = col.type === 'integer' ? Number(raw) : raw
      }
      const saved =
        mode === 'create'
          ? await api.createRecord(tableName, payload, reason.trim())
          : await api.updateRecord(record!.id, payload, reason.trim(), record!.current_version)
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save record.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="record-editor-title"
      onClose={onClose}
      className="w-full max-w-xl rounded-2xl"
    >
      <div className="temporal-panel-glow max-h-[88vh] overflow-y-auto rounded-2xl p-6 text-slate-100">
        <div className="flex items-start justify-between gap-4 border-b border-slate-700/50 pb-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-cyan-300">
              {tableName} Table Mutation
            </p>
            <h1 id="record-editor-title" className="mt-1 font-display text-xl font-bold text-white">
              {mode === 'create'
                ? `Create New ${tableName.slice(0, -1)} Record`
                : `Edit ${record?.record_identifier} (v${record?.current_version})`}
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close record editor"
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900/70 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {columns.map((col, idx) => {
              const locked = mode === 'edit' && col.readonly
              return (
                <div key={col.key}>
                  <label htmlFor={`field-${col.key}`} className="mb-1 block text-xs font-medium text-slate-300">
                    {col.label}
                  </label>
                  <input
                    id={`field-${col.key}`}
                    type={col.type === 'integer' ? 'number' : 'text'}
                    min={col.min}
                    max={col.max}
                    required={col.required}
                    readOnly={locked}
                    autoFocus={idx === (mode === 'edit' ? 1 : 0)}
                    value={formState[col.key] ?? ''}
                    onChange={(e) => setFormState((prev) => ({ ...prev, [col.key]: e.target.value }))}
                    className={`w-full rounded-lg border px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none ${
                      locked
                        ? 'cursor-not-allowed border-slate-800 bg-slate-900/40 font-mono text-slate-400'
                        : 'border-slate-700 bg-slate-950/80'
                    }`}
                  />
                </div>
              )
            })}
          </div>

          <div>
            <label htmlFor="mutation-reason" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Change Reason (Creates New Version &amp; Audit Entry)
            </label>
            <input
              id="mutation-reason"
              type="text"
              required
              minLength={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe the reason for this change..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-700/50 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-cyanGlow hover:brightness-110 disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Committing Version...' : mode === 'create' ? 'Create & Version' : 'Save New Version'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  )
}

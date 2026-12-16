import { MinusCircle, PlusCircle, RefreshCw, Check } from 'lucide-react'
import type { DiffField } from '../types/api'

const STATUS_BADGE: Record<
  DiffField['status'],
  { label: string; badgeClass: string; rowClass: string; Icon: typeof RefreshCw }
> = {
  added: {
    label: 'ADDED',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
    rowClass: 'border-emerald-500/25 bg-emerald-500/[0.06]',
    Icon: PlusCircle,
  },
  modified: {
    label: 'MODIFIED',
    badgeClass: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
    rowClass: 'border-cyan-400/35 bg-cyan-500/[0.07]',
    Icon: RefreshCw,
  },
  deleted: {
    label: 'DELETED',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/40',
    rowClass: 'border-rose-500/25 bg-rose-500/[0.07]',
    Icon: MinusCircle,
  },
  unchanged: {
    label: 'UNCHANGED',
    badgeClass: 'bg-slate-800/80 text-slate-400 border-slate-700/70',
    rowClass: 'border-slate-800/80 bg-slate-950/35 opacity-75',
    Icon: Check,
  },
}

interface DiffViewerProps {
  diffs: DiffField[]
  oldLabel?: string
  newLabel?: string
  showUnchanged?: boolean
}

export function DiffViewer({
  diffs,
  oldLabel = 'Previous Value',
  newLabel = 'Target Value',
  showUnchanged = true,
}: DiffViewerProps) {
  const visible = showUnchanged ? diffs : diffs.filter((d) => d.status !== 'unchanged')

  if (visible.length === 0) {
    return (
      <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-4 text-center text-sm text-slate-400">
        No field differences detected between the selected versions.
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-700/60 bg-slate-950/60">
      <table className="w-full min-w-[540px] border-collapse text-left text-sm">
        <caption className="visually-hidden">Field-by-field version comparison</caption>
        <thead>
          <tr className="border-b border-slate-800 bg-slate-900/75 text-xs uppercase tracking-wider text-slate-400">
            <th scope="col" className="px-4 py-2.5 font-semibold">Field</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">Change Type</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">{oldLabel}</th>
            <th scope="col" className="px-4 py-2.5 font-semibold">{newLabel}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70">
          {visible.map((diff) => {
            const meta = STATUS_BADGE[diff.status]
            const Icon = meta.Icon
            return (
              <tr key={diff.field} className={meta.rowClass}>
                <td className="px-4 py-2.5 font-medium text-slate-100">
                  <div>{diff.label}</div>
                  <div className="font-mono text-[11px] text-slate-500">{diff.field}</div>
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${meta.badgeClass}`}
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    {meta.label}
                  </span>
                </td>
                <td className="px-4 py-2.5 font-mono text-xs text-rose-200/90">
                  {diff.old_value === null || diff.old_value === undefined ? (
                    <span className="italic text-slate-500">—</span>
                  ) : (
                    <span className={diff.status === 'modified' ? 'line-through decoration-rose-400/70' : ''}>
                      {String(diff.old_value)}
                    </span>
                  )}
                </td>
                <td className="px-4 py-2.5 font-mono text-xs text-cyan-200">
                  {diff.new_value === null || diff.new_value === undefined ? (
                    <span className="italic text-slate-500">—</span>
                  ) : (
                    <span className={diff.status === 'modified' ? 'font-semibold text-emerald-300' : ''}>
                      {String(diff.new_value)}
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

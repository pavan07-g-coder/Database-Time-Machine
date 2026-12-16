export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatFullTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date)
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso)
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000)
  if (diffSec < 60) return `${Math.max(1, diffSec)}s ago`
  const diffMin = Math.round(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.round(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.round(diffHr / 24)
  return `${diffDay}d ago`
}

export const CHANGE_TYPE_META: Record<
  string,
  { label: string; badgeClass: string; dotClass: string; borderClass: string }
> = {
  created: {
    label: 'CREATED',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
    dotClass: 'bg-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.8)]',
    borderClass: 'border-emerald-400/30',
  },
  updated: {
    label: 'UPDATED',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/35',
    dotClass: 'bg-cyan-400 shadow-[0_0_12px_rgba(0,240,255,0.8)]',
    borderClass: 'border-cyan-400/30',
  },
  deleted: {
    label: 'DELETED',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/35',
    dotClass: 'bg-rose-400 shadow-[0_0_12px_rgba(239,68,68,0.8)]',
    borderClass: 'border-rose-400/30',
  },
  restored: {
    label: 'RESTORED',
    badgeClass: 'bg-violet-500/20 text-violet-200 border-violet-400/45',
    dotClass: 'bg-violet-400 shadow-[0_0_14px_rgba(139,92,246,0.9)]',
    borderClass: 'border-violet-400/40',
  },
}

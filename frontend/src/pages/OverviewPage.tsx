import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  Clock,
  Database,
  GitCompareArrows,
  History,
  Layers,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import type { DashboardStats, RecordDetail, RestoreExecuteResponse } from '../types/api'
import { CHANGE_TYPE_META, formatDateTime } from '../utils/format'
import { TemporalHeroOrbit } from '../components/TemporalHeroOrbit'
import { RestoreWorkflowModal } from '../components/RestoreWorkflowModal'

export function OverviewPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [featured, setFeatured] = useState<RecordDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [restoreTarget, setRestoreTarget] = useState<{ recordId: number; versionId: number } | null>(
    null,
  )
  const navigate = useNavigate()

  const loadData = useCallback(async () => {
    try {
      const dash = await api.getDashboardStats()
      setStats(dash)
      if (dash.featured_demo_record_id) {
        const rec = await api.getRecordDetail(dash.featured_demo_record_id)
        setFeatured(rec)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleRestored = (_res: RestoreExecuteResponse) => {
    void loadData()
  }

  const statCards = [
    {
      label: 'Tracked Records',
      value: stats?.total_tracked_records ?? 0,
      sub: `${stats?.active_records ?? 0} active · ${stats?.deleted_records ?? 0} soft-deleted`,
      icon: Database,
      accent: 'from-cyan-500/20 to-cyan-500/5 border-cyan-400/35 text-cyan-300',
    },
    {
      label: 'Changes Recorded',
      value: stats?.total_changes ?? 0,
      sub: 'Immutable snapshots stored',
      icon: Activity,
      accent: 'from-violet-500/20 to-violet-500/5 border-violet-400/35 text-violet-300',
    },
    {
      label: 'Recoverable Versions',
      value: stats?.recoverable_versions ?? 0,
      sub: 'Point-in-time rollback targets',
      icon: Layers,
      accent: 'from-fuchsia-500/20 to-fuchsia-500/5 border-fuchsia-400/35 text-fuchsia-300',
    },
    {
      label: 'Safe Restorations',
      value: stats?.restorations_performed ?? 0,
      sub: `${stats?.blocked_or_failed_ops ?? 0} blocked by policy/lock`,
      icon: RotateCcw,
      accent: 'from-emerald-500/20 to-emerald-500/5 border-emerald-400/35 text-emerald-300',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Hero Section */}
      <section className="temporal-panel-glow relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-500/10 px-3 py-1 font-mono text-xs font-semibold text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {stats?.environment_mode ?? 'DEMO DATABASE'} · {stats?.active_database_name ?? 'SQLite Sandbox'}
            </div>

            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
                DB TIME MACHINE
              </h1>
              <p className="mt-2 bg-gradient-to-r from-cyan-300 via-violet-300 to-fuchsia-300 bg-clip-text font-display text-lg font-semibold text-transparent sm:text-xl">
                Travel Through Your Data&apos;s History
              </p>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300">
                Track every mutation across database tables, inspect point-in-time snapshots, compare
                field-level diffs, verify permissions, and safely restore accidental edits inside
                atomic transactions without ever erasing audit history.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {featured && (
                <button
                  type="button"
                  onClick={() => navigate(`/timeline/${featured.record.id}`)}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-cyanGlow transition hover:brightness-110"
                >
                  <History className="h-4 w-4" aria-hidden="true" />
                  Launch Rahul Marks Demo ({String(featured.record.current_data.marks ?? 58)} → 85)
                </button>
              )}
              <Link
                to="/explorer"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-cyan-400/50 hover:text-cyan-200"
              >
                <Database className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                Explore Database
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <TemporalHeroOrbit
              featuredRecord={featured}
              onQuickRestore={(recordId, versionId) => setRestoreTarget({ recordId, versionId })}
            />
          </div>
        </div>
      </section>

      {/* KPI Cards */}
      <section aria-label="Database telemetry summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card, i) => {
          const Icon = card.icon
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05, duration: 0.25 }}
              whileHover={{ y: -3 }}
              className={`temporal-panel rounded-2xl border bg-gradient-to-br p-5 ${card.accent}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  {card.label}
                </span>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-3 font-display text-3xl font-bold text-white">
                {loading ? '—' : card.value}
              </div>
              <div className="mt-1 text-xs text-slate-300/85">{card.sub}</div>
            </motion.div>
          )
        })}
      </section>

      {/* Quick Actions */}
      <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            to: '/explorer',
            title: 'Explore Database',
            desc: 'Browse tables, filter rows, create or edit live records.',
            icon: Database,
            color: 'text-cyan-300 border-cyan-400/30 hover:border-cyan-400/60',
          },
          {
            to: '/timeline',
            title: 'View Timeline',
            desc: 'Step forward and backward across version snapshots.',
            icon: Clock,
            color: 'text-violet-300 border-violet-400/30 hover:border-violet-400/60',
          },
          {
            to: '/history',
            title: 'Compare Versions',
            desc: 'Inspect field-by-field diffs between any two snapshots.',
            icon: GitCompareArrows,
            color: 'text-fuchsia-300 border-fuchsia-400/30 hover:border-fuchsia-400/60',
          },
          {
            to: '/recovery',
            title: 'Restore a Record',
            desc: 'Preview safety checks and recover modified or deleted rows.',
            icon: RotateCcw,
            color: 'text-emerald-300 border-emerald-400/30 hover:border-emerald-400/60',
          },
        ].map((action) => {
          const Icon = action.icon
          return (
            <Link
              key={action.to}
              to={action.to}
              className={`temporal-panel group flex items-start justify-between gap-3 rounded-2xl border p-4 transition ${action.color}`}
            >
              <div>
                <div className="flex items-center gap-2 font-display text-sm font-semibold text-white">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {action.title}
                </div>
                <p className="mt-1 text-xs text-slate-400">{action.desc}</p>
              </div>
              <ArrowRight
                className="mt-1 h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-white"
                aria-hidden="true"
              />
            </Link>
          )
        })}
      </section>

      {/* Activity Chart + Recent Activity Timeline */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="temporal-panel rounded-2xl p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Temporal Mutation Velocity
              </h2>
              <p className="text-xs text-slate-400">
                Real version commits and restorations recorded in SQLite over recent days
              </p>
            </div>
            <Link to="/analytics" className="text-xs font-medium text-cyan-300 hover:underline">
              Full Analytics →
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats?.activity_series ?? []}>
                <defs>
                  <linearGradient id="gradChanges" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00f0ff" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#00f0ff" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="gradRestores" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1128',
                    borderColor: 'rgba(0,240,255,0.35)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="changes"
                  name="Total Versions"
                  stroke="#00f0ff"
                  strokeWidth={2}
                  fill="url(#gradChanges)"
                />
                <Area
                  type="monotone"
                  dataKey="restores"
                  name="Restores"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  fill="url(#gradRestores)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="temporal-panel rounded-2xl p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Recent Activity Timeline
              </h2>
              <p className="text-xs text-slate-400">Latest mutations across tracked tables</p>
            </div>
            <Link to="/audit-logs" className="text-xs font-medium text-violet-300 hover:underline">
              Audit Logs →
            </Link>
          </div>
          <ol className="space-y-3">
            {(stats?.recent_activity ?? []).slice(0, 6).map((item) => {
              const meta = CHANGE_TYPE_META[item.change_type] || CHANGE_TYPE_META.updated
              return (
                <li key={item.id}>
                  <Link
                    to={`/timeline/${item.record_id}`}
                    className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 transition hover:border-cyan-400/40"
                  >
                    <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-white">
                          {item.table_name}#{item.record_identifier}{' '}
                          <span className="font-normal text-slate-300">({item.display_name})</span>
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {formatDateTime(item.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-400">{item.change_reason}</p>
                      <div className="mt-1 flex items-center gap-2 font-mono text-[10px]">
                        <span className={`rounded-full border px-1.5 py-0.5 ${meta.badgeClass}`}>
                          {meta.label} · v{item.version_number}
                        </span>
                        <span className="text-slate-400">by {item.changed_by_name}</span>
                      </div>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ol>

          {(stats?.blocked_or_failed_ops ?? 0) > 0 && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>
                {stats?.blocked_or_failed_ops} unauthorized or locked operations safely blocked and
                logged.
              </span>
            </div>
          )}
        </section>
      </div>

      <RestoreWorkflowModal
        open={Boolean(restoreTarget)}
        recordId={restoreTarget?.recordId ?? null}
        versionId={restoreTarget?.versionId ?? null}
        onClose={() => setRestoreTarget(null)}
        onRestored={handleRestored}
      />
    </div>
  )
}

import { useEffect, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import type { AnalyticsData } from '../types/api'

const PIE_COLORS = ['#10b981', '#00f0ff', '#ef4444', '#8b5cf6']

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .getAnalytics()
      .then(setData)
      .finally(() => setLoading(false))
  }, [])

  if (loading || !data) {
    return (
      <div className="temporal-panel rounded-2xl p-12 text-center text-sm text-cyan-300">
        Aggregating live SQL analytics...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Temporal Analytics</h1>
        <p className="text-sm text-slate-400">
          Live metrics computed directly from SQLite version snapshots and audit ledger records.
        </p>
      </div>

      {/* Summary Totals */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Version Commits', val: data.totals.total_versions, cls: 'text-cyan-300' },
          { label: 'Audit Ledger Entries', val: data.totals.total_audit_logs, cls: 'text-violet-300' },
          { label: 'Successful Restores', val: data.totals.restore_success, cls: 'text-emerald-300' },
          {
            label: 'Blocked / Failed Attempts',
            val: (data.totals.restore_blocked ?? 0) + (data.totals.restore_failed ?? 0),
            cls: 'text-amber-300',
          },
        ].map((card) => (
          <div key={card.label} className="temporal-panel rounded-2xl p-4">
            <div className="text-xs uppercase tracking-wider text-slate-400">{card.label}</div>
            <div className={`mt-2 font-display text-3xl font-bold ${card.cls}`}>{card.val}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Changes Over Time */}
        <section className="temporal-panel rounded-2xl p-5 lg:col-span-7">
          <h2 className="mb-4 font-display text-base font-semibold text-white">
            Database Changes &amp; Restorations Over Time
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.changes_over_time}>
                <defs>
                  <linearGradient id="aCyan" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00f0ff" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#00f0ff" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="aViolet" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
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
                  }}
                />
                <Legend />
                <Area type="monotone" dataKey="changes" name="All Changes" stroke="#00f0ff" fill="url(#aCyan)" />
                <Area type="monotone" dataKey="restores" name="Restorations" stroke="#8b5cf6" fill="url(#aViolet)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Recovery Outcomes Pie */}
        <section className="temporal-panel rounded-2xl p-5 lg:col-span-5">
          <h2 className="mb-4 font-display text-base font-semibold text-white">
            Recovery Outcomes (Success vs Blocked)
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.recovery_outcomes.filter((d) => d.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={88}
                  paddingAngle={4}
                >
                  {data.recovery_outcomes
                    .filter((d) => d.value > 0)
                    .map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1128',
                    borderColor: 'rgba(139,92,246,0.45)',
                    borderRadius: '12px',
                  }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Most Frequently Modified Tables */}
        <section className="temporal-panel rounded-2xl p-5 lg:col-span-6">
          <h2 className="mb-4 font-display text-base font-semibold text-white">
            Most Frequently Modified Tables
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.table_modifications}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="table" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1128',
                    borderColor: 'rgba(0,240,255,0.35)',
                    borderRadius: '12px',
                  }}
                />
                <Legend />
                <Bar dataKey="updates" name="Updates" fill="#00f0ff" radius={[6, 6, 0, 0]} />
                <Bar dataKey="restores" name="Restores" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                <Bar dataKey="deletes" name="Soft Deletes" fill="#ec4899" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Most Active Users + Change Type Breakdown */}
        <section className="temporal-panel rounded-2xl p-5 lg:col-span-6">
          <h2 className="mb-4 font-display text-base font-semibold text-white">
            Most Active Operators &amp; Change Types
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.user_activity} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis type="number" stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <YAxis dataKey="user" type="category" width={92} stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b1128',
                      borderColor: 'rgba(0,240,255,0.35)',
                      borderRadius: '12px',
                    }}
                  />
                  <Bar dataKey="changes" name="Versions" fill="#00f0ff" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.change_type_breakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={72}
                  >
                    {data.change_type_breakdown.map((_entry, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b1128',
                      borderColor: 'rgba(0,240,255,0.35)',
                      borderRadius: '12px',
                    }}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

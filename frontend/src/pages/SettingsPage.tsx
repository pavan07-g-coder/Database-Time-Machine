import { useEffect, useState } from 'react'
import { Database, Eye, Shield, Sparkles, UserCheck } from 'lucide-react'
import { api } from '../services/api'
import type { DatabaseConnection } from '../types/api'
import { useAuth } from '../context/AuthContext'
import { useMotionPreferences } from '../context/MotionContext'

export function SettingsPage() {
  const [databases, setDatabases] = useState<DatabaseConnection[]>([])
  const { user, demoAccounts, setAuthModalOpen } = useAuth()
  const {
    backgroundPaused,
    setBackgroundPaused,
    visualIntensity,
    setVisualIntensity,
    prefersReducedMotion,
  } = useMotionPreferences()

  useEffect(() => {
    api.getDatabases().then(setDatabases).catch(() => {})
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Platform Settings</h1>
        <p className="text-sm text-slate-400">
          Inspect active database connections, role permissions, and temporal motion preferences.
        </p>
      </div>

      {/* Database Connections */}
      <section className="temporal-panel rounded-2xl p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-semibold text-white">
          <Database className="h-4 w-4 text-cyan-300" aria-hidden="true" />
          Database Environment Targets
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {databases.map((db) => (
            <div
              key={db.id}
              className={`rounded-xl border p-4 ${
                db.is_active
                  ? 'border-cyan-400/45 bg-cyan-500/[0.08]'
                  : 'border-slate-800 bg-slate-950/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">{db.name}</span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                    db.environment_badge === 'CONNECTED DATABASE'
                      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                      : db.environment_badge === 'DEMO DATABASE'
                        ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {db.environment_badge}
                </span>
              </div>
              <div className="mt-1 font-mono text-xs text-cyan-300">{db.database_type}</div>
              <p className="mt-1.5 text-xs text-slate-400">{db.description}</p>
              <div className="mt-2 font-mono text-[11px] text-slate-400">
                Status: {db.connection_status.toUpperCase()} · Access:{' '}
                {db.read_only ? 'READ-ONLY' : 'SANDBOX READ/WRITE'}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Motion & Accessibility */}
      <section className="temporal-panel rounded-2xl p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-semibold text-white">
          <Sparkles className="h-4 w-4 text-violet-300" aria-hidden="true" />
          Visual Motion &amp; Accessibility
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div>
              <div className="text-sm font-semibold text-white">Animated Temporal Background</div>
              <div className="text-xs text-slate-400">
                {prefersReducedMotion
                  ? 'OS prefers-reduced-motion is active (automatically paused).'
                  : 'Pause or resume background node constellations and light trails.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBackgroundPaused(!backgroundPaused)}
              className="rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200"
            >
              {backgroundPaused ? 'Resume' : 'Pause'}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div>
              <div className="text-sm font-semibold text-white">Particle Density</div>
              <div className="text-xs text-slate-400">
                Reduce background particle count for lower GPU usage.
              </div>
            </div>
            <div className="flex gap-1.5">
              {(['balanced', 'minimal'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setVisualIntensity(mode)}
                  className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs uppercase ${
                    visualIntensity === mode
                      ? 'border-violet-400/60 bg-violet-500/20 text-violet-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* RBAC & Demo Accounts */}
      <section className="temporal-panel rounded-2xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
            <Shield className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            Role-Based Access Control (Demo Accounts)
          </h2>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30"
          >
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Switch Operator
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left text-xs">
            <caption className="visually-hidden">Demo user accounts and permissions</caption>
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th scope="col" className="py-2 pr-4">Name</th>
                <th scope="col" className="py-2 pr-4">Email</th>
                <th scope="col" className="py-2 pr-4">Demo Password</th>
                <th scope="col" className="py-2 pr-4">Role</th>
                <th scope="col" className="py-2">Capabilities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {demoAccounts.map((a) => (
                <tr key={a.email}>
                  <td className="py-2.5 pr-4 font-semibold text-white">
                    {a.name}{' '}
                    {user?.email === a.email && (
                      <span className="ml-1 rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                        YOU
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-cyan-300">{a.email}</td>
                  <td className="py-2.5 pr-4 font-mono text-slate-300">{a.demo_password}</td>
                  <td className="py-2.5 pr-4 font-mono uppercase text-violet-300">{a.role}</td>
                  <td className="py-2.5 text-slate-300">
                    {a.role === 'admin' && 'Full Admin: Create, Edit, Soft Delete, Restore, Lock/Unlock'}
                    {a.role === 'restorer' && 'Operator: Create, Edit, Soft Delete, Safe Restore'}
                    {a.role === 'auditor' && 'Compliance: View History, Compare, Audit Logs (Restore Blocked)'}
                    {a.role === 'viewer' && (
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" /> Read-Only Explorer
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

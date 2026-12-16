import { useEffect, useRef, useState } from 'react'
import { KeyRound, ShieldCheck, UserCheck, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../services/api'

const ROLE_STYLES: Record<string, string> = {
  admin: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40',
  restorer: 'bg-violet-500/15 text-violet-300 border-violet-400/40',
  auditor: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  viewer: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
}

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, demoAccounts, user, login, logout } = useAuth()
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    if (authModalOpen && !dlg.open) {
      setError(null)
      dlg.showModal()
    } else if (!authModalOpen && dlg.open) {
      dlg.close()
    }
  }, [authModalOpen])

  const handleClose = () => {
    setAuthModalOpen(false)
  }

  const handleQuickLogin = async (acctEmail: string, acctPass: string) => {
    setSubmitting(true)
    setError(null)
    try {
      await login(acctEmail, acctPass)
      setAuthModalOpen(false)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to switch account.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await login(email, password)
      setEmail('')
      setPassword('')
      setAuthModalOpen(false)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invalid credentials.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="auth-modal-title"
      onClose={handleClose}
      className="w-full max-w-2xl rounded-2xl"
    >
      <div className="temporal-panel-glow overflow-hidden rounded-2xl p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-700/50 pb-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-cyan-300">
              Identity &amp; RBAC Sandbox
            </p>
            <h1 id="auth-modal-title" className="mt-1 font-display text-xl font-bold text-white">
              Switch Operator or Sign In
            </h1>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close operator dialog"
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900/70 text-slate-300 transition-colors hover:border-cyan-400/50 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                1-Click Demo Accounts (Test Role-Based Permissions)
              </h2>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    logout()
                    handleClose()
                  }}
                  className="text-xs font-medium text-rose-300 underline-offset-2 hover:text-rose-200 hover:underline"
                >
                  Sign Out ({user.role})
                </button>
              )}
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {demoAccounts.map((acct) => {
                const isCurrent = user?.email === acct.email
                return (
                  <button
                    key={acct.email}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleQuickLogin(acct.email, acct.demo_password)}
                    className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                      isCurrent
                        ? 'border-cyan-400/60 bg-cyan-500/10 shadow-cyanGlow'
                        : 'border-slate-700/60 bg-slate-900/60 hover:border-violet-400/50 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{acct.name}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          ROLE_STYLES[acct.role] || ROLE_STYLES.viewer
                        }`}
                      >
                        {acct.role}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{acct.title}</p>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2 font-mono text-[11px] text-slate-300">
                      <span>{acct.can_restore ? 'Can Edit & Restore' : 'Read / Audit Only'}</span>
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 text-cyan-300">
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" /> Active
                        </span>
                      ) : (
                        <span className="text-violet-300 group-hover:text-cyan-300">Activate →</span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-3 border-t border-slate-700/50 pt-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <KeyRound className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              Manual Credentials Sign-In
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="login-email" className="mb-1 block text-xs font-medium text-slate-300">
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@dbtimemachine.dev"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="mb-1 block text-xs font-medium text-slate-300">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                autoFocus
                onClick={handleClose}
                className="rounded-lg border border-slate-700 bg-slate-900/80 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-cyanGlow transition hover:brightness-110 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Authenticating...' : 'Sign In'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </dialog>
  )
}

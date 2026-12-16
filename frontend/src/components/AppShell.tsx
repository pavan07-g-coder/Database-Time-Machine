import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  FileSearch,
  GitCompareArrows,
  History,
  LayoutDashboard,
  Menu,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  UserCircle2,
  X,
} from 'lucide-react'
import { api } from '../services/api'
import type { DatabaseConnection, GlobalSearchHit, RecentActivity } from '../types/api'
import { useAuth } from '../context/AuthContext'
import { useMotionPreferences } from '../context/MotionContext'
import { formatRelativeTime } from '../utils/format'
import { TemporalBackground } from './TemporalBackground'
import { AuthModal } from './AuthModal'

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/explorer', label: 'Database Explorer', icon: Database },
  { to: '/timeline', label: 'Timeline', icon: Clock },
  { to: '/history', label: 'Change History', icon: GitCompareArrows },
  { to: '/recovery', label: 'Recovery Center', icon: RotateCcw },
  { to: '/audit-logs', label: 'Audit Logs', icon: FileSearch },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [databases, setDatabases] = useState<DatabaseConnection[]>([])
  const [selectedDbId, setSelectedDbId] = useState<number | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [searchResults, setSearchResults] = useState<GlobalSearchHit[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchHighlightIdx, setSearchHighlightIdx] = useState(0)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [recentEvents, setRecentEvents] = useState<RecentActivity[]>([])

  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const searchBoxRef = useRef<HTMLDivElement | null>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const { user, setAuthModalOpen } = useAuth()
  const { backgroundPaused, setBackgroundPaused } = useMotionPreferences()

  useEffect(() => {
    setMobileNavOpen(false)
    // Keep document title synchronized per SPA route (accessibility best practice)
    const active = NAV_ITEMS.find((n) =>
      n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to),
    )
    document.title = `${active?.label ?? 'Timeline'} | DB Time Machine`
  }, [location.pathname])

  useEffect(() => {
    async function loadShellMeta() {
      try {
        const [dbs, stats] = await Promise.all([api.getDatabases(), api.getDashboardStats()])
        setDatabases(dbs)
        const active = dbs.find((d) => d.is_active) ?? dbs[0]
        if (active) setSelectedDbId(active.id)
        setRecentEvents(stats.recent_activity.slice(0, 6))
      } catch {
        // Ignore transient startup failure
      }
    }
    void loadShellMeta()
  }, [location.pathname])

  // Keyboard shortcut Cmd/Ctrl+K for global search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
        setSearchOpen(true)
      } else if (e.key === 'Escape') {
        setSearchOpen(false)
        setNotificationsOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Debounced global search
  useEffect(() => {
    if (!searchTerm.trim()) {
      setSearchResults([])
      return
    }
    const timer = setTimeout(async () => {
      try {
        const hits = await api.searchGlobal(searchTerm.trim())
        setSearchResults(hits)
        setSearchHighlightIdx(0)
        setSearchOpen(true)
      } catch {
        setSearchResults([])
      }
    }, 180)
    return () => clearTimeout(timer)
  }, [searchTerm])

  // Close search dropdown on outside click
  useEffect(() => {
    const onPointer = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [])

  const activeDb = databases.find((d) => d.id === selectedDbId) ?? databases[0]
  const envBadge = activeDb?.environment_badge || 'DEMO DATABASE'
  const isRealConnected = envBadge === 'CONNECTED DATABASE'

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!searchOpen || searchResults.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSearchHighlightIdx((prev) => (prev + 1) % searchResults.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSearchHighlightIdx((prev) => (prev - 1 + searchResults.length) % searchResults.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const hit = searchResults[searchHighlightIdx]
      if (hit) {
        setSearchOpen(false)
        setSearchTerm('')
        navigate(`/timeline/${hit.record_id}`)
      }
    }
  }

  return (
    <div className="relative flex min-h-screen text-slate-100">
      <a
        href="#main-content"
        className="visually-hidden fixed left-3 top-3 z-50 rounded-lg bg-cyan-400 px-3 py-2 text-xs font-bold text-slate-950"
      >
        Skip to main content
      </a>

      <TemporalBackground />

      {/* Mobile backdrop */}
      {mobileNavOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/75 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        aria-label="Primary Sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-800/80 bg-[#070c1d]/90 backdrop-blur-xl transition-all duration-200 lg:sticky lg:top-0 lg:h-screen ${
          collapsed ? 'w-[78px]' : 'w-64'
        } ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/50 bg-gradient-to-br from-cyan-500/25 via-violet-500/25 to-fuchsia-500/20 shadow-cyanGlow">
              <History className="h-5 w-5 text-cyan-300" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-bold tracking-wide text-white">
                  DB TIME MACHINE
                </div>
                <div className="truncate font-mono text-[10px] uppercase tracking-widest text-cyan-300/85">
                  Temporal Ledger
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Main sections" className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `group relative flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-gradient-to-r from-cyan-500/20 via-violet-500/15 to-transparent text-white'
                      : 'text-slate-400 hover:bg-slate-800/55 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="activeNavIndicator"
                        className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-gradient-to-b from-cyan-400 to-violet-500 shadow-[0_0_12px_rgba(0,240,255,0.85)]"
                      />
                    )}
                    <Icon
                      className={`h-4 w-4 shrink-0 transition ${
                        isActive ? 'text-cyan-300' : 'text-slate-400 group-hover:text-cyan-200'
                      }`}
                      aria-hidden="true"
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>

        {/* Collapse + User Profile */}
        <div className="border-t border-slate-800/80 p-3 space-y-2">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-xl border border-slate-700/60 bg-slate-900/70 p-2.5 text-left transition hover:border-cyan-400/50"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500/30 to-violet-500/30 text-cyan-200">
              <UserCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-white">
                  {user ? user.name : 'Sign In Required'}
                </div>
                <div className="truncate font-mono text-[10px] uppercase text-cyan-300">
                  {user ? `${user.role} role` : 'Demo Guest'}
                </div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden w-full items-center justify-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 py-1.5 text-xs text-slate-400 transition hover:border-slate-700 hover:text-white lg:flex"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Collapse Sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#060a1a]/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900/70 text-slate-200 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* Environment Status Indicator (never fakes connected status!) */}
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold tracking-wide ${
                isRealConnected
                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isRealConnected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span>{envBadge}</span>
            </div>

            {/* Database Selector */}
            <div className="hidden items-center gap-1.5 xl:flex">
              <label htmlFor="db-selector" className="visually-hidden">
                Select database target
              </label>
              <select
                id="db-selector"
                value={selectedDbId ?? ''}
                onChange={(e) => setSelectedDbId(Number(e.target.value))}
                className="rounded-lg border border-slate-700/70 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
              >
                {databases.map((db) => (
                  <option key={db.id} value={db.id}>
                    {db.name} ({db.connection_status.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Global Search */}
          <div ref={searchBoxRef} className="relative flex-1 max-w-md">
            <label htmlFor="global-search" className="visually-hidden">
              Global database history search
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              id="global-search"
              type="search"
              value={searchTerm}
              onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search ID, Rahul, table, user, v3... (Ctrl+K)"
              className="w-full rounded-xl border border-slate-700/70 bg-slate-950/75 py-1.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none sm:text-sm"
            />

            {searchOpen && searchTerm.trim() && (
              <div
                role="region"
                aria-label="Global search results"
                className="temporal-panel-glow absolute left-0 right-0 top-full z-30 mt-2 max-h-80 overflow-y-auto rounded-xl p-2 shadow-2xl"
              >
                {searchResults.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-slate-400">
                    No tracked records or versions matched &ldquo;{searchTerm}&rdquo;.
                  </div>
                ) : (
                  <ul className="space-y-1">
                    {searchResults.map((hit, idx) => (
                      <li key={hit.record_id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchOpen(false)
                            setSearchTerm('')
                            navigate(`/timeline/${hit.record_id}`)
                          }}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition ${
                            idx === searchHighlightIdx
                              ? 'bg-cyan-500/20 text-white'
                              : 'hover:bg-slate-800/70 text-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 font-semibold">
                              <span className="font-mono text-cyan-300">{hit.record_identifier}</span>
                              <span className="truncate">{hit.display_name}</span>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                                {hit.table_name}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-slate-400">
                              Matched {hit.matched_field}: {hit.matched_reason} · {hit.version_count} versions
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-violet-300">
                            Timeline →
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Right Controls: Motion Pause/Play, Notifications, Profile */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBackgroundPaused(!backgroundPaused)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-900/75 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-400/50 hover:text-white"
            >
              {backgroundPaused ? (
                <>
                  <Play className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span className="hidden sm:inline">Play Motion</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 text-violet-400" aria-hidden="true" />
                  <span className="hidden sm:inline">Pause Motion</span>
                </>
              )}
            </button>

            {/* Notifications dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-label="Recent temporal notifications"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((o) => !o)}
                className="relative inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900/75 text-slate-300 transition hover:border-cyan-400/50 hover:text-white"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {recentEvents.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-cyan-400" />
                )}
              </button>

              {notificationsOpen && (
                <div className="temporal-panel-glow absolute right-0 top-full z-30 mt-2 w-80 rounded-xl p-3 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Activity className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                      Recent Database Events
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                  <ul className="space-y-1.5">
                    {recentEvents.map((ev) => (
                      <li key={ev.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false)
                            navigate(`/timeline/${ev.record_id}`)
                          }}
                          className="w-full rounded-lg border border-slate-800/80 bg-slate-950/60 p-2 text-left text-xs transition hover:border-cyan-400/40"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-semibold text-cyan-300">
                              {ev.table_name}#{ev.record_identifier}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {formatRelativeTime(ev.created_at)}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-slate-300">{ev.change_reason}</div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{user ? `${user.name} (${user.role})` : 'Sign In'}</span>
              <span className="md:hidden">{user ? user.role.toUpperCase() : 'Sign In'}</span>
            </button>
          </div>
        </header>

        {/* Page Container */}
        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="mx-auto max-w-7xl"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <AuthModal />
    </div>
  )
}

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, getStoredToken, setStoredToken } from '../services/api'
import type { DemoAccount, User } from '../types/api'

interface AuthContextValue {
  user: User | null
  demoAccounts: DemoAccount[]
  loading: boolean
  authModalOpen: boolean
  setAuthModalOpen: (open: boolean) => void
  login: (email: string, password: string) => Promise<User>
  logout: () => void
  can: (permission: string) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [authModalOpen, setAuthModalOpen] = useState(false)

  useEffect(() => {
    let active = true
    async function init() {
      try {
        const accounts = await api.getDemoAccounts()
        if (active) setDemoAccounts(accounts)

        const token = getStoredToken()
        if (token) {
          try {
            const me = await api.getMe()
            if (active) setUser(me)
            return
          } catch {
            setStoredToken(null)
          }
        }

        // Default auto-sign-in to Demo Restorer so the CSE demo works smoothly on first visit,
        // while still allowing instant switching to Admin, Auditor, or Viewer in the UI.
        const defaultAccount = accounts.find((a) => a.role === 'restorer') || accounts[0]
        if (defaultAccount) {
          const res = await api.login(defaultAccount.email, defaultAccount.demo_password)
          setStoredToken(res.access_token)
          if (active) setUser(res.user)
        }
      } catch {
        // Backend may still be starting; leave user null cleanly
      } finally {
        if (active) setLoading(false)
      }
    }
    void init()
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email, password)
    setStoredToken(res.access_token)
    setUser(res.user)
    return res.user
  }, [])

  const logout = useCallback(() => {
    setStoredToken(null)
    setUser(null)
  }, [])

  const can = useCallback(
    (permission: string) => Boolean(user?.permissions?.includes(permission)),
    [user],
  )

  return (
    <AuthContext.Provider
      value={{ user, demoAccounts, loading, authModalOpen, setAuthModalOpen, login, logout, can }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

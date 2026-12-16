import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { AuthProvider } from './context/AuthContext'
import { MotionPreferencesProvider } from './context/MotionContext'
import { AppShell } from './components/AppShell'
import { OverviewPage } from './pages/OverviewPage'
import { ExplorerPage } from './pages/ExplorerPage'
import { TimelinePage } from './pages/TimelinePage'
import { ChangeHistoryPage } from './pages/ChangeHistoryPage'
import { RecoveryCenterPage } from './pages/RecoveryCenterPage'
import { AuditLogsPage } from './pages/AuditLogsPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { SettingsPage } from './pages/SettingsPage'

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <MotionPreferencesProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<AppShell />}>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/explorer" element={<ExplorerPage />} />
                <Route path="/timeline" element={<TimelinePage />} />
                <Route path="/timeline/:recordId" element={<TimelinePage />} />
                <Route path="/history" element={<ChangeHistoryPage />} />
                <Route path="/recovery" element={<RecoveryCenterPage />} />
                <Route path="/audit-logs" element={<AuditLogsPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </MotionPreferencesProvider>
    </MotionConfig>
  )
}

export default App

import React, { createContext, useContext, useEffect, useState } from 'react'

interface MotionContextValue {
  backgroundPaused: boolean
  setBackgroundPaused: (paused: boolean) => void
  prefersReducedMotion: boolean
  visualIntensity: 'balanced' | 'minimal'
  setVisualIntensity: (v: 'balanced' | 'minimal') => void
}

const MotionContext = createContext<MotionContextValue | null>(null)

export function MotionPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [backgroundPaused, setBackgroundPaused] = useState(false)
  const [visualIntensity, setVisualIntensity] = useState<'balanced' | 'minimal'>('balanced')
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setPrefersReducedMotion(media.matches)
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return (
    <MotionContext.Provider
      value={{
        backgroundPaused,
        setBackgroundPaused,
        prefersReducedMotion,
        visualIntensity,
        setVisualIntensity,
      }}
    >
      {children}
    </MotionContext.Provider>
  )
}

export function useMotionPreferences() {
  const ctx = useContext(MotionContext)
  if (!ctx) throw new Error('useMotionPreferences must be used inside MotionPreferencesProvider')
  return ctx
}

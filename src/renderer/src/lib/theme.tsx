import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import type { ThemeMode } from '@shared/types'
import { api, useSettings } from './queries'
import { useMediaQuery } from './hooks'

type Resolved = 'light' | 'dark'

interface ThemeContextValue {
  mode: ThemeMode
  resolved: Resolved
  setMode: (mode: ThemeMode) => void
  toggle: () => void
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  resolved: 'dark',
  setMode: () => undefined,
  toggle: () => undefined
})

export function ThemeProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const settings = useSettings()
  const mode: ThemeMode = settings.data?.theme ?? 'system'
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const resolved: Resolved = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolved === 'dark')
    try {
      localStorage.setItem('kd-theme', mode)
    } catch {
      // localStorage может быть недоступен — не критично
    }
    void api.app.setTitleBarTheme(resolved)
  }, [resolved, mode])

  const setMode = useCallback(
    (next: ThemeMode) => {
      void api.settings.set({ theme: next }).then((s) => qc.setQueryData(['settings'], s))
    },
    [qc]
  )

  const toggle = useCallback(() => {
    setMode(resolved === 'dark' ? 'light' : 'dark')
  }, [resolved, setMode])

  const value = useMemo(() => ({ mode, resolved, setMode, toggle }), [mode, resolved, setMode, toggle])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext)
}

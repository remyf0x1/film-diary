import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(id)
  }, [value, delay])
  return debounced
}

/** Инвалидация всех запросов — база локальная, пересчёт дешёвый. */
export function useRefreshAll(): () => void {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries()
  }
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    mql.addEventListener('change', onChange)
    setMatches(mql.matches)
    return () => mql.removeEventListener('change', onChange)
  }, [query])
  return matches
}

/** Глобальные горячие клавиши: Ctrl/Cmd + клавиша. */
export function useHotkey(key: string, handler: (e: KeyboardEvent) => void, enabled = true): void {
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
      if (e.key.toLowerCase() !== key.toLowerCase()) return
      e.preventDefault()
      handler(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [key, handler, enabled])
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    // Electron оборачивает ошибки IPC в "Error invoking remote method '...': Error: текст"
    return err.message.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '')
  }
  return String(err)
}

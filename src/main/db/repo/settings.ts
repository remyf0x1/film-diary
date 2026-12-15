import { getDb } from '../index'
import type { Settings } from '@shared/types'

export const DEFAULT_SETTINGS: Settings = {
  tmdbKey: '',
  omdbKey: '',
  theme: 'system',
  locale: 'ru',
  sidebarCollapsed: false,
  libraryView: 'grid',
  preferredSource: 'tmdb',
  autoExportEnabled: true,
  autoExportDir: ''
}

export function getSettings(): Settings {
  const rows = getDb().prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
  const result: Settings = { ...DEFAULT_SETTINGS }
  for (const row of rows) {
    if (!(row.key in result)) continue
    try {
      const value = JSON.parse(row.value)
      ;(result as unknown as Record<string, unknown>)[row.key] = value
    } catch {
      // повреждённое значение игнорируем и оставляем значение по умолчанию
    }
  }
  return result
}

export function setSettings(patch: Partial<Settings>): Settings {
  const db = getDb()
  const stmt = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  )
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in DEFAULT_SETTINGS) || value === undefined) continue
    stmt.run(key, JSON.stringify(value))
  }
  return getSettings()
}

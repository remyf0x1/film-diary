import clsx, { type ClassValue } from 'clsx'
import { formatDateRu } from '@shared/labels'

export { formatDateRu, formatRuntime, formatDurationLong, kindLabel, statusLabel, pluralRu, KIND_LABELS, STATUS_LABELS } from '@shared/labels'

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs)
}

export function posterUrl(filename: string | null | undefined): string | null {
  if (!filename) return null
  return `poster://local/${encodeURIComponent(filename)}`
}

export function displayTitle(t: { titleLocalized: string; titleOriginal: string }): string {
  return t.titleLocalized || t.titleOriginal || 'Без названия'
}

export function parseListInput(value: string): string[] {
  return [...new Set(value.split(',').map((s) => s.trim()).filter(Boolean))]
}

export function ratingText(r: number | null | undefined): string {
  if (r == null) return '—'
  return Number.isInteger(r) ? String(r) : r.toFixed(1)
}

export function todayISO(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + days)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function longDate(iso: string): string {
  const s = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(`${iso}T00:00:00`)
  )
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function relativeDay(iso: string | null | undefined): string {
  if (!iso) return '—'
  const today = todayISO()
  const a = new Date(`${today}T00:00:00`).getTime()
  const b = new Date(`${iso.slice(0, 10)}T00:00:00`).getTime()
  const diff = Math.round((a - b) / 86400000)
  if (diff === 0) return 'сегодня'
  if (diff === 1) return 'вчера'
  if (diff < 0) return formatDateRu(iso)
  if (diff < 7) return `${diff} дн. назад`
  if (diff < 30) return `${Math.round(diff / 7)} нед. назад`
  if (diff < 365) return `${Math.round(diff / 30)} мес. назад`
  return `${Math.round(diff / 365)} г. назад`
}

/** Детерминированный оттенок для заглушки постера. */
export function hashHue(text: string): number {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360
  return h
}

export function initials(text: string): string {
  const words = text.trim().split(/\s+/).filter((w) => w.length > 2)
  return words.slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')
}

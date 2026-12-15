import type { TitleKind, WatchStatus } from './types'

export const KIND_LABELS: Record<TitleKind, string> = {
  movie: 'Фильм',
  series: 'Сериал',
  miniseries: 'Мини-сериал',
  anime: 'Аниме',
  documentary: 'Документальный'
}

export const KIND_LABELS_GENITIVE: Record<TitleKind, string> = {
  movie: 'фильмов',
  series: 'сериалов',
  miniseries: 'мини-сериалов',
  anime: 'аниме',
  documentary: 'документальных'
}

export const STATUS_LABELS: Record<WatchStatus, string> = {
  planned: 'Хочу посмотреть',
  watching: 'Смотрю',
  completed: 'Просмотрено',
  dropped: 'Брошено',
  postponed: 'Отложено'
}

export function kindLabel(kind: TitleKind): string {
  return KIND_LABELS[kind] ?? kind
}

export function statusLabel(status: WatchStatus): string {
  return STATUS_LABELS[status] ?? status
}

/** «1 час 48 мин» / «48 мин» / «2 ч 5 мин» */
export function formatRuntime(min: number | null | undefined): string {
  if (!min || min <= 0) return '—'
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (h === 0) return `${m} мин`
  if (m === 0) return `${h} ч`
  return `${h} ч ${m} мин`
}

/** «1 день 4 ч» / «5 ч 20 мин» */
export function formatDurationLong(min: number | null | undefined): string {
  if (!min || min <= 0) return '0 мин'
  const days = Math.floor(min / 1440)
  const hours = Math.floor((min % 1440) / 60)
  const minutes = Math.round(min % 60)
  if (days > 0) return `${days} д ${hours} ч`
  if (hours > 0) return `${hours} ч ${minutes} мин`
  return `${minutes} мин`
}

/** «12 нояб. 2026» */
export function formatDateRu(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  if (!iso) return '—'
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat('ru-RU', opts).format(d).replace('.', '')
}

export function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

import { getDb } from '../index'
import type { DeletedTitle, TitleKind, WatchStatus } from '@shared/types'
import { nowISO, toISODate } from '../../util/date'

function mapRow(row: Record<string, unknown>): DeletedTitle {
  return {
    id: String(row.id),
    titleLocalized: String(row.title_localized ?? ''),
    titleOriginal: String(row.title_original ?? ''),
    kind: String(row.kind ?? 'movie') as TitleKind,
    year: row.year == null ? null : Number(row.year),
    rating: row.rating == null ? null : Number(row.rating),
    statusBefore: (row.status_before as WatchStatus | null) ?? null,
    deletedOn: String(row.deleted_on),
    deletedAt: String(row.deleted_at)
  }
}

export function listDeleted(): DeletedTitle[] {
  const rows = getDb()
    .prepare('SELECT * FROM deleted_titles ORDER BY deleted_on DESC, deleted_at DESC')
    .all() as Record<string, unknown>[]
  return rows.map(mapRow)
}

export function listDeletedInPeriod(from: string, to: string): DeletedTitle[] {
  const rows = getDb()
    .prepare('SELECT * FROM deleted_titles WHERE deleted_on >= ? AND deleted_on <= ? ORDER BY deleted_on DESC, deleted_at DESC')
    .all(from, to) as Record<string, unknown>[]
  return rows.map(mapRow)
}

export function countDeleted(): number {
  const row = getDb().prepare('SELECT COUNT(*) AS c FROM deleted_titles').get() as { c: number }
  return row?.c ?? 0
}

export interface TombstoneInput {
  id: string
  titleLocalized: string
  titleOriginal?: string
  kind: TitleKind
  year?: number | null
  rating?: number | null
  statusBefore?: WatchStatus | null
  deletedOn?: string
}

/** Запоминает удалённую запись, чтобы она осталась в статистике удалённых. */
export function addTombstone(input: TombstoneInput): void {
  const now = nowISO()
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO deleted_titles
        (id, title_localized, title_original, kind, year, rating, status_before, deleted_on, deleted_at)
       VALUES (?,?,?,?,?,?,?,?,?)`
    )
    .run(
      input.id,
      input.titleLocalized,
      input.titleOriginal ?? '',
      input.kind,
      input.year ?? null,
      input.rating ?? null,
      input.statusBefore ?? null,
      input.deletedOn ?? toISODate(new Date()),
      now
    )
}

export function removeTombstone(id: string): void {
  getDb().prepare('DELETE FROM deleted_titles WHERE id = ?').run(id)
}

/** Убирает след удаления, если запись снова вернулась в библиотеку (по любому из названий). */
export function removeTombstoneByTitle(titleLocalized: string, titleOriginal: string, year: number | null): void {
  getDb()
    .prepare(
      `DELETE FROM deleted_titles
       WHERE (lower(title_localized) = lower(?) OR lower(title_original) = lower(?))
         AND COALESCE(year, -1) = COALESCE(?, -1)`
    )
    .run(titleLocalized, titleOriginal || titleLocalized, year ?? null)
}

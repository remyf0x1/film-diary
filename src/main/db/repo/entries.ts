import { randomUUID } from 'node:crypto'
import { getDb } from '../index'
import { rowToEntry } from '../mappers'
import type { Entry, EntryInput } from '@shared/types'
import { nowISO } from '../../util/date'
import { setStatus } from './titles'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function normalizeRating(rating: number | null | undefined): number | null {
  if (rating == null) return null
  const n = Number(rating)
  if (!Number.isFinite(n)) return null
  const clamped = Math.min(10, Math.max(1, n))
  return Math.round(clamped * 2) / 2
}

function getEntry(id: string): Entry | null {
  const row = getDb().prepare('SELECT * FROM entries WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined
  return row ? rowToEntry(row) : null
}

export function addEntry(input: EntryInput): Entry {
  const db = getDb()
  const title = db.prepare('SELECT id, watch_status FROM titles WHERE id = ?').get(input.titleId) as
    | { id: string; watch_status: string }
    | undefined
  if (!title) throw new Error('Фильм не найден')
  if (!DATE_RE.test(input.watchedOn)) throw new Error('Некорректная дата просмотра')

  const existing = db.prepare('SELECT COUNT(*) AS c FROM entries WHERE title_id = ?').get(input.titleId) as {
    c: number
  }
  const id = randomUUID()
  const now = nowISO()
  const isRewatch = input.isRewatch ?? existing.c > 0
  db.prepare(
    `INSERT INTO entries (id, title_id, watched_on, rating, review_md, is_rewatch, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(
    id,
    input.titleId,
    input.watchedOn,
    normalizeRating(input.rating),
    input.reviewMd ?? '',
    isRewatch ? 1 : 0,
    now,
    now
  )
  if (title.watch_status !== 'watching') setStatus(input.titleId, 'completed')
  return getEntry(id)!
}

export function updateEntry(id: string, patch: Partial<Omit<EntryInput, 'titleId'>>): Entry {
  const db = getDb()
  const prev = getEntry(id)
  if (!prev) throw new Error('Просмотр не найден')
  const watchedOn = patch.watchedOn ?? prev.watchedOn
  if (!DATE_RE.test(watchedOn)) throw new Error('Некорректная дата просмотра')
  const rating = 'rating' in patch ? normalizeRating(patch.rating) : prev.rating
  const reviewMd = patch.reviewMd ?? prev.reviewMd
  const isRewatch = patch.isRewatch ?? prev.isRewatch
  db.prepare(
    'UPDATE entries SET watched_on = ?, rating = ?, review_md = ?, is_rewatch = ?, updated_at = ? WHERE id = ?'
  ).run(watchedOn, rating, reviewMd, isRewatch ? 1 : 0, nowISO(), id)
  return getEntry(id)!
}

export function removeEntry(id: string): Entry {
  const prev = getEntry(id)
  if (!prev) throw new Error('Просмотр не найден')
  getDb().prepare('DELETE FROM entries WHERE id = ?').run(id)
  return prev
}

export function restoreEntry(entry: Entry): void {
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO entries (id, title_id, watched_on, rating, review_md, is_rewatch, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    .run(
      entry.id,
      entry.titleId,
      entry.watchedOn,
      entry.rating,
      entry.reviewMd,
      entry.isRewatch ? 1 : 0,
      entry.createdAt,
      entry.updatedAt
    )
}

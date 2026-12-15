import { randomUUID } from 'node:crypto'
import { getDb } from '../index'
import { rowToList } from '../mappers'
import type { LibraryFilter, ListDetail, ListInput, ListSummary, TitleCard } from '@shared/types'
import { nowISO } from '../../util/date'
import { allCards } from './titles'
import { filterCards, sortCards } from '../../services/libraryQuery'

const DEFAULT_COLORS = ['#E8A33D', '#5B8DEF', '#D9644A', '#4FA37A', '#B07CC6', '#C9A227']

function nextPosition(listId: string): number {
  const row = getDb()
    .prepare('SELECT COALESCE(MAX(position), 0) AS m FROM list_items WHERE list_id = ?')
    .get(listId) as { m: number }
  return (row?.m ?? 0) + 1
}

function listRows(): Record<string, unknown>[] {
  return getDb().prepare('SELECT * FROM lists ORDER BY position ASC, created_at ASC').all() as Record<
    string,
    unknown
  >[]
}

function parseFilter(row: Record<string, unknown>): LibraryFilter | null {
  if (typeof row.filter_json !== 'string' || !row.filter_json) return null
  try {
    return JSON.parse(row.filter_json) as LibraryFilter
  } catch {
    return null
  }
}

function orderedIdsForList(listId: string): string[] {
  const rows = getDb()
    .prepare('SELECT title_id FROM list_items WHERE list_id = ? ORDER BY position ASC, added_at ASC')
    .all(listId) as { title_id: string }[]
  return rows.map((r) => r.title_id)
}

export function allLists(): ListSummary[] {
  const cards = allCards()
  const byId = new Map(cards.map((c) => [c.id, c]))
  return listRows().map((row) => {
    const id = String(row.id)
    if (row.kind === 'smart') {
      const filtered = sortCards(filterCards(cards, parseFilter(row) ?? {}), { key: 'rating', dir: 'desc' })
      return rowToList(row, filtered.length, filtered.slice(0, 3).map((c) => c.posterPath).filter(Boolean) as string[])
    }
    const ids = orderedIdsForList(id)
    const items = ids.map((tid) => byId.get(tid)).filter((c): c is TitleCard => !!c)
    return rowToList(row, items.length, items.slice(0, 3).map((c) => c.posterPath).filter(Boolean) as string[])
  })
}

export function getList(id: string): ListDetail {
  const row = getDb().prepare('SELECT * FROM lists WHERE id = ?').get(id) as Record<string, unknown> | undefined
  if (!row) throw new Error('Список не найден')
  const cards = allCards()
  const byId = new Map(cards.map((c) => [c.id, c]))
  if (row.kind === 'smart') {
    const filtered = sortCards(filterCards(cards, parseFilter(row) ?? {}), { key: 'rating', dir: 'desc' })
    const summary = rowToList(row, filtered.length, filtered.slice(0, 3).map((c) => c.posterPath).filter(Boolean) as string[])
    return { list: summary, items: filtered }
  }
  const ids = orderedIdsForList(id)
  const items = ids.map((tid) => byId.get(tid)).filter((c): c is TitleCard => !!c)
  const summary = rowToList(row, items.length, items.slice(0, 3).map((c) => c.posterPath).filter(Boolean) as string[])
  return { list: summary, items }
}

export function createList(input: ListInput): ListSummary {
  const db = getDb()
  const name = input.name.trim()
  if (!name) throw new Error('Название списка не может быть пустым')
  const id = randomUUID()
  const now = nowISO()
  const countRow = db.prepare('SELECT COUNT(*) AS c FROM lists').get() as { c: number }
  const color = input.color || DEFAULT_COLORS[countRow.c % DEFAULT_COLORS.length]
  const kind = input.kind ?? 'custom'
  db.prepare(
    `INSERT INTO lists (id, name, description, color, kind, filter_json, is_system, position, created_at, updated_at)
     VALUES (?,?,?,?,?,?,0,?,?,?)`
  ).run(
    id,
    name,
    (input.description ?? '').trim(),
    color,
    kind,
    kind === 'smart' ? JSON.stringify(input.filter ?? {}) : null,
    countRow.c,
    now,
    now
  )
  return getList(id).list
}

export function updateList(id: string, patch: Partial<ListInput>): ListSummary {
  const db = getDb()
  const row = db.prepare('SELECT * FROM lists WHERE id = ?').get(id) as Record<string, unknown> | undefined
  if (!row) throw new Error('Список не найден')
  const name = patch.name != null ? patch.name.trim() : String(row.name)
  if (!name) throw new Error('Название списка не может быть пустым')
  const description = patch.description != null ? patch.description.trim() : String(row.description)
  const color = patch.color ?? String(row.color)
  const filterJson =
    patch.filter !== undefined
      ? patch.filter
        ? JSON.stringify(patch.filter)
        : null
      : (row.filter_json as string | null)
  db.prepare('UPDATE lists SET name = ?, description = ?, color = ?, filter_json = ?, updated_at = ? WHERE id = ?').run(
    name,
    description,
    color,
    filterJson,
    nowISO(),
    id
  )
  return getList(id).list
}

export function removeList(id: string): void {
  const db = getDb()
  const row = db.prepare('SELECT is_system FROM lists WHERE id = ?').get(id) as { is_system: number } | undefined
  if (!row) return
  if (Number(row.is_system) === 1) throw new Error('Встроенный список нельзя удалить')
  db.prepare('DELETE FROM lists WHERE id = ?').run(id)
}

export function addItem(listId: string, titleId: string): void {
  const db = getDb()
  const list = db.prepare('SELECT kind FROM lists WHERE id = ?').get(listId) as { kind: string } | undefined
  if (!list) throw new Error('Список не найден')
  if (list.kind === 'smart') throw new Error('В умный список нельзя добавлять вручную')
  db.prepare(
    'INSERT OR IGNORE INTO list_items (list_id, title_id, position, added_at) VALUES (?,?,?,?)'
  ).run(listId, titleId, nextPosition(listId), nowISO())
}

export function removeItem(listId: string, titleId: string): void {
  getDb().prepare('DELETE FROM list_items WHERE list_id = ? AND title_id = ?').run(listId, titleId)
}

export function reorderList(listId: string, orderedTitleIds: string[]): void {
  const db = getDb()
  const stmt = db.prepare('UPDATE list_items SET position = ? WHERE list_id = ? AND title_id = ?')
  db.exec('BEGIN')
  try {
    orderedTitleIds.forEach((tid, index) => stmt.run(index + 1, listId, tid))
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function listMembershipForTitle(titleId: string): string[] {
  const rows = getDb().prepare('SELECT list_id FROM list_items WHERE title_id = ?').all(titleId) as {
    list_id: string
  }[]
  return rows.map((r) => r.list_id)
}

/** titleId -> список id (только обычные и watchlist, без умных). */
export function membershipMap(): Record<string, string[]> {
  const rows = getDb()
    .prepare(
      `SELECT li.title_id, li.list_id FROM list_items li
       JOIN lists l ON l.id = li.list_id WHERE l.kind != 'smart'`
    )
    .all() as { title_id: string; list_id: string }[]
  const map: Record<string, string[]> = {}
  for (const r of rows) {
    if (!map[r.title_id]) map[r.title_id] = []
    map[r.title_id].push(r.list_id)
  }
  return map
}

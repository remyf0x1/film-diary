import { randomUUID } from 'node:crypto'
import { getDb } from '../index'
import { rowToCard, rowToEntry, rowToEpisode, rowToSeason, rowToTitle } from '../mappers'
import type {
  Entry,
  Episode,
  LibraryFacets,
  LibraryFilter,
  Season,
  SortSpec,
  Title,
  TitleCard,
  TitleDetail,
  TitleInput
} from '@shared/types'
import { nowISO } from '../../util/date'
import { applyLibraryQuery } from '../../services/libraryQuery'
import { addTombstone, removeTombstone, removeTombstoneByTitle } from './deleted'

const CARD_SELECT = `
  SELECT t.*,
    (SELECT e.rating FROM entries e WHERE e.title_id = t.id
      ORDER BY e.watched_on DESC, e.created_at DESC LIMIT 1) AS c_rating,
    (SELECT COUNT(*) FROM entries e WHERE e.title_id = t.id) AS c_entry_count,
    (SELECT MAX(e.watched_on) FROM entries e WHERE e.title_id = t.id) AS c_last_watched,
    (SELECT COUNT(*) FROM episodes ep JOIN seasons s ON s.id = ep.season_id
      WHERE s.title_id = t.id AND ep.watched = 1) AS c_watched_eps,
    (SELECT COUNT(*) FROM episodes ep JOIN seasons s ON s.id = ep.season_id
      WHERE s.title_id = t.id) AS c_tracked_eps
  FROM titles t
`

function json(v: unknown): string {
  return JSON.stringify(Array.isArray(v) ? v : [])
}

export function allCards(): TitleCard[] {
  const rows = getDb().prepare(CARD_SELECT).all() as Record<string, unknown>[]
  return rows.map(rowToCard)
}

export function getCard(id: string): TitleCard | null {
  const row = getDb().prepare(`${CARD_SELECT} WHERE t.id = ?`).get(id) as
    | Record<string, unknown>
    | undefined
  return row ? rowToCard(row) : null
}

export function getTitle(id: string): Title | null {
  const row = getDb().prepare('SELECT * FROM titles WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined
  return row ? rowToTitle(row) : null
}

export function listTitles(filter: LibraryFilter, sort: SortSpec): TitleCard[] {
  const cards = allCards()
  return applyLibraryQuery(cards, filter, sort)
}

export function getSeasons(titleId: string): Season[] {
  const db = getDb()
  const seasonRows = db
    .prepare('SELECT * FROM seasons WHERE title_id = ? ORDER BY season_number ASC')
    .all(titleId) as Record<string, unknown>[]
  const epStmt = db.prepare('SELECT * FROM episodes WHERE season_id = ? ORDER BY episode_number ASC')
  return seasonRows.map((s) => {
    const eps = (epStmt.all(String(s.id)) as Record<string, unknown>[]).map(rowToEpisode)
    return rowToSeason(s, eps)
  })
}

export function getEntries(titleId: string): Entry[] {
  const rows = getDb()
    .prepare('SELECT * FROM entries WHERE title_id = ? ORDER BY watched_on DESC, created_at DESC')
    .all(titleId) as Record<string, unknown>[]
  return rows.map(rowToEntry)
}

export function getListIds(titleId: string): string[] {
  const rows = getDb()
    .prepare('SELECT list_id FROM list_items WHERE title_id = ?')
    .all(titleId) as { list_id: string }[]
  return rows.map((r) => r.list_id)
}

export function getDetail(id: string): TitleDetail | null {
  const card = getCard(id)
  if (!card) return null
  return {
    ...card,
    entries: getEntries(id),
    seasons: getSeasons(id),
    listIds: getListIds(id)
  }
}

export function createTitle(input: TitleInput, opts: { isDemo?: boolean } = {}): TitleDetail {
  const db = getDb()
  const id = randomUUID()
  const now = nowISO()
  const status = input.watchStatus ?? 'planned'
  db.prepare(
    `INSERT INTO titles (
      id, tmdb_id, imdb_id, kind, title_original, title_localized, year, runtime_min,
      countries, overview, director, cast_json, genres_json, tags_json, mood,
      poster_path, backdrop_path, accent_color, tmdb_rating, imdb_rating,
      total_seasons, total_episodes, watch_status, is_demo, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    id,
    input.tmdbId ?? null,
    input.imdbId ?? null,
    input.kind,
    (input.titleOriginal ?? '').trim(),
    (input.titleLocalized ?? '').trim(),
    input.year ?? null,
    input.runtimeMin ?? null,
    json(input.countries),
    input.overview ?? '',
    (input.director ?? '').trim(),
    json(input.cast),
    json(input.genres),
    json(input.tags),
    (input.mood ?? '').trim(),
    input.posterPath ?? null,
    input.backdropPath ?? null,
    input.accentColor ?? null,
    input.tmdbRating ?? null,
    input.imdbRating ?? null,
    input.totalSeasons ?? null,
    input.totalEpisodes ?? null,
    status,
    opts.isDemo ? 1 : 0,
    now,
    now
  )
  if (status === 'planned') {
    db.prepare(
      `INSERT OR IGNORE INTO list_items (list_id, title_id, position, added_at)
       VALUES ('watchlist', ?, COALESCE((SELECT MAX(position) FROM list_items WHERE list_id = 'watchlist'), 0) + 1, ?)`
    ).run(id, now)
  }
  // если фильм когда-то удаляли, а теперь он снова в дневнике — след удаления не нужен
  removeTombstoneByTitle(input.titleLocalized ?? '', input.titleOriginal ?? '', input.year ?? null)
  return getDetail(id)!
}

const UPDATABLE: Record<keyof TitleInput, string> = {
  tmdbId: 'tmdb_id',
  imdbId: 'imdb_id',
  kind: 'kind',
  titleOriginal: 'title_original',
  titleLocalized: 'title_localized',
  year: 'year',
  runtimeMin: 'runtime_min',
  countries: 'countries',
  overview: 'overview',
  director: 'director',
  cast: 'cast_json',
  genres: 'genres_json',
  tags: 'tags_json',
  mood: 'mood',
  posterPath: 'poster_path',
  backdropPath: 'backdrop_path',
  accentColor: 'accent_color',
  tmdbRating: 'tmdb_rating',
  imdbRating: 'imdb_rating',
  totalSeasons: 'total_seasons',
  totalEpisodes: 'total_episodes',
  watchStatus: 'watch_status'
}

const JSON_FIELDS = new Set<keyof TitleInput>(['countries', 'cast', 'genres', 'tags'])

export function updateTitle(id: string, patch: Partial<TitleInput>): TitleDetail {
  const db = getDb()
  const prev = getTitle(id)
  if (!prev) throw new Error('Запись не найдена')
  const sets: string[] = []
  const values: (string | number | null)[] = []
  for (const [key, column] of Object.entries(UPDATABLE) as [keyof TitleInput, string][]) {
    if (!(key in patch)) continue
    const value = patch[key]
    sets.push(`${column} = ?`)
    if (JSON_FIELDS.has(key)) values.push(json(value))
    else if (typeof value === 'string') values.push(value.trim())
    else values.push((value ?? null) as string | number | null)
  }
  if (sets.length) {
    sets.push('updated_at = ?')
    values.push(nowISO())
    values.push(id)
    db.prepare(`UPDATE titles SET ${sets.join(', ')} WHERE id = ?`).run(...values)
  }
  if (patch.watchStatus && patch.watchStatus !== prev.watchStatus) {
    syncWatchlistMembership(id, patch.watchStatus)
  }
  return getDetail(id)!
}

/** Статус planned — фильм в watchlist; любой другой статус убирает его оттуда. */
function syncWatchlistMembership(id: string, status: string): void {
  const db = getDb()
  if (status === 'planned') {
    db.prepare(
      `INSERT OR IGNORE INTO list_items (list_id, title_id, position, added_at)
       VALUES ('watchlist', ?, COALESCE((SELECT MAX(position) FROM list_items WHERE list_id = 'watchlist'), 0) + 1, ?)`
    ).run(id, nowISO())
  } else {
    db.prepare(`DELETE FROM list_items WHERE list_id = 'watchlist' AND title_id = ?`).run(id)
  }
}

export function removeTitle(id: string): TitleDetail {
  const snapshot = getDetail(id)
  if (!snapshot) throw new Error('Запись не найдена')
  // оставляем след в журнале удалённых: запись исчезает из библиотеки, но остаётся в статистике
  addTombstone({
    id: snapshot.id,
    titleLocalized: snapshot.titleLocalized || snapshot.titleOriginal,
    titleOriginal: snapshot.titleOriginal,
    kind: snapshot.kind,
    year: snapshot.year,
    rating: snapshot.rating,
    statusBefore: snapshot.watchStatus
  })
  getDb().prepare('DELETE FROM titles WHERE id = ?').run(id)
  return snapshot
}

/** Восстанавливает запись после удаления (кнопка «Отменить»). */
export function restoreTitle(snapshot: TitleDetail): void {
  const db = getDb()
  const t = snapshot
  removeTombstone(t.id)
  db.exec('BEGIN')
  try {
    db.prepare(
      `INSERT INTO titles (
        id, tmdb_id, imdb_id, kind, title_original, title_localized, year, runtime_min,
        countries, overview, director, cast_json, genres_json, tags_json, mood,
        poster_path, backdrop_path, accent_color, tmdb_rating, imdb_rating,
        total_seasons, total_episodes, watch_status, is_demo, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      t.id,
      t.tmdbId,
      t.imdbId,
      t.kind,
      t.titleOriginal,
      t.titleLocalized,
      t.year,
      t.runtimeMin,
      json(t.countries),
      t.overview,
      t.director,
      json(t.cast),
      json(t.genres),
      json(t.tags),
      t.mood,
      t.posterPath,
      t.backdropPath,
      t.accentColor,
      t.tmdbRating,
      t.imdbRating,
      t.totalSeasons,
      t.totalEpisodes,
      t.watchStatus,
      t.isDemo ? 1 : 0,
      t.createdAt,
      t.updatedAt
    )
    const entryStmt = db.prepare(
      `INSERT OR IGNORE INTO entries (id, title_id, watched_on, rating, review_md, is_rewatch, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    for (const e of t.entries) {
      entryStmt.run(e.id, e.titleId, e.watchedOn, e.rating, e.reviewMd, e.isRewatch ? 1 : 0, e.createdAt, e.updatedAt)
    }
    const seasonStmt = db.prepare(
      'INSERT OR IGNORE INTO seasons (id, title_id, season_number, name, episode_count) VALUES (?,?,?,?,?)'
    )
    const epStmt = db.prepare(
      `INSERT OR IGNORE INTO episodes (id, season_id, episode_number, name, runtime_min, watched, watched_on)
       VALUES (?,?,?,?,?,?,?)`
    )
    for (const s of t.seasons) {
      seasonStmt.run(s.id, s.titleId, s.seasonNumber, s.name, s.episodeCount)
      for (const ep of s.episodes) {
        epStmt.run(ep.id, ep.seasonId, ep.episodeNumber, ep.name, ep.runtimeMin, ep.watched ? 1 : 0, ep.watchedOn)
      }
    }
    const liStmt = db.prepare(
      `INSERT OR IGNORE INTO list_items (list_id, title_id, position, added_at)
       VALUES (?, ?, COALESCE((SELECT MAX(position) FROM list_items WHERE list_id = ?), 0) + 1, ?)`
    )
    for (const listId of t.listIds) {
      liStmt.run(listId, t.id, listId, nowISO())
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function facets(): LibraryFacets {
  const cards = allCards()
  const genres = new Set<string>()
  const tags = new Set<string>()
  const directors = new Set<string>()
  const moods = new Set<string>()
  const countries = new Set<string>()
  let yearMin: number | null = null
  let yearMax: number | null = null
  for (const c of cards) {
    c.genres.forEach((g) => genres.add(g))
    c.tags.forEach((t) => tags.add(t))
    if (c.director) directors.add(c.director)
    if (c.mood) moods.add(c.mood)
    c.countries.forEach((x) => countries.add(x))
    if (c.year != null) {
      yearMin = yearMin == null ? c.year : Math.min(yearMin, c.year)
      yearMax = yearMax == null ? c.year : Math.max(yearMax, c.year)
    }
  }
  const sortStr = (s: Set<string>) => [...s].sort((a, b) => a.localeCompare(b, 'ru'))
  return {
    genres: sortStr(genres),
    tags: sortStr(tags),
    directors: sortStr(directors),
    moods: sortStr(moods),
    countries: sortStr(countries),
    yearMin,
    yearMax
  }
}

export function setAccent(id: string, color: string | null): void {
  getDb().prepare('UPDATE titles SET accent_color = ?, updated_at = ? WHERE id = ?').run(color, nowISO(), id)
}

export function setStatus(id: string, status: Title['watchStatus']): void {
  const db = getDb()
  db.prepare('UPDATE titles SET watch_status = ?, updated_at = ? WHERE id = ?').run(status, nowISO(), id)
  syncWatchlistMembership(id, status)
}

export function findExistingByExternal(tmdbId: number | null, imdbId: string | null, title: string, year: number | null): Title | null {
  const db = getDb()
  let row: Record<string, unknown> | undefined
  if (tmdbId != null) {
    row = db.prepare('SELECT * FROM titles WHERE tmdb_id = ?').get(tmdbId) as Record<string, unknown> | undefined
  }
  if (!row && imdbId) {
    row = db.prepare('SELECT * FROM titles WHERE imdb_id = ?').get(imdbId) as Record<string, unknown> | undefined
  }
  if (!row) {
    row = db
      .prepare(
        `SELECT * FROM titles WHERE lower(title_localized) = lower(?) AND COALESCE(year, -1) = COALESCE(?, -1)`
      )
      .get(title, year) as Record<string, unknown> | undefined
  }
  return row ? rowToTitle(row) : null
}

export function replaceEpisodesForSeason(
  seasonId: string,
  episodes: { episodeNumber: number; name: string; runtimeMin: number | null }[]
): void {
  const db = getDb()
  const insert = db.prepare(
    `INSERT INTO episodes (id, season_id, episode_number, name, runtime_min, watched, watched_on)
     VALUES (?,?,?,?,?,0,NULL)
     ON CONFLICT(season_id, episode_number) DO UPDATE SET name = excluded.name, runtime_min = excluded.runtime_min`
  )
  for (const ep of episodes) {
    insert.run(randomUUID(), seasonId, ep.episodeNumber, ep.name, ep.runtimeMin)
  }
  db.prepare('UPDATE seasons SET episode_count = ? WHERE id = ?').run(episodes.length, seasonId)
}

export function ensureEpisodes(seasonId: string, count: number): void {
  const db = getDb()
  const existing = db.prepare('SELECT COUNT(*) AS c FROM episodes WHERE season_id = ?').get(seasonId) as { c: number }
  const insert = db.prepare(
    'INSERT OR IGNORE INTO episodes (id, season_id, episode_number, name, runtime_min, watched, watched_on) VALUES (?,?,?,?,NULL,0,NULL)'
  )
  for (let i = (existing?.c ?? 0) + 1; i <= count; i++) {
    insert.run(randomUUID(), seasonId, i, '')
  }
}

export function insertEpisodeRow(seasonId: string, ep: Episode): void {
  getDb()
    .prepare(
      `INSERT OR IGNORE INTO episodes (id, season_id, episode_number, name, runtime_min, watched, watched_on)
       VALUES (?,?,?,?,?,?,?)`
    )
    .run(ep.id, ep.seasonId, ep.episodeNumber, ep.name, ep.runtimeMin, ep.watched ? 1 : 0, ep.watchedOn)
}

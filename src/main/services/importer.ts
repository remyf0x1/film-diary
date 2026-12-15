import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { dialog } from 'electron'
import AdmZip from 'adm-zip'
import type { ImportReport, TitleKind, WatchStatus } from '@shared/types'
import { getDb } from '../db'
import { addItem, createList } from '../db/repo/lists'
import { addTombstone, listDeleted, removeTombstoneByTitle } from '../db/repo/deleted'
import { getTitle, updateTitle } from '../db/repo/titles'
import { nowISO, todayISO } from '../util/date'
import { getSettings } from '../db/repo/settings'
import { accentFromPoster, cacheImageFromUrl } from './posters'
import { tmdbDetails, tmdbSearch } from './tmdb'
import { ensureSeasons } from '../db/repo/seasons'

const KINDS: TitleKind[] = ['movie', 'series', 'miniseries', 'anime', 'documentary']
const STATUSES: WatchStatus[] = ['planned', 'watching', 'completed', 'dropped', 'postponed']
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const KIND_BY_LABEL: Record<string, TitleKind> = {
  фильм: 'movie',
  кино: 'movie',
  movie: 'movie',
  film: 'movie',
  сериал: 'series',
  series: 'series',
  tv: 'series',
  тв: 'series',
  телесериал: 'series',
  'мини-сериал': 'miniseries',
  miniseries: 'miniseries',
  'mini-series': 'miniseries',
  минисериал: 'miniseries',
  аниме: 'anime',
  anime: 'anime',
  документальный: 'documentary',
  документалка: 'documentary',
  documentary: 'documentary',
  doc: 'documentary'
}

const STATUS_BY_LABEL: Record<string, WatchStatus | 'deleted'> = {
  'хочу посмотреть': 'planned',
  planned: 'planned',
  'буду смотреть': 'planned',
  хочу: 'planned',
  'в планах': 'planned',
  планирую: 'planned',
  watchlist: 'planned',
  'will watch': 'planned',
  'to watch': 'planned',
  'want to watch': 'planned',
  plan: 'planned',
  смотрю: 'watching',
  watching: 'watching',
  'in progress': 'watching',
  просмотрено: 'completed',
  completed: 'completed',
  смотрел: 'completed',
  посмотрел: 'completed',
  просмотрен: 'completed',
  watched: 'completed',
  done: 'completed',
  завершён: 'completed',
  завершен: 'completed',
  брошено: 'dropped',
  бросил: 'dropped',
  брошен: 'dropped',
  dropped: 'dropped',
  abandoned: 'dropped',
  отложено: 'postponed',
  отложил: 'postponed',
  postponed: 'postponed',
  'on hold': 'postponed',
  удалено: 'deleted',
  удалён: 'deleted',
  удален: 'deleted',
  удалил: 'deleted',
  deleted: 'deleted',
  removed: 'deleted'
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : v == null ? fallback : String(v)
}

function asNumber(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = Number(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

function asStringArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean)
  if (typeof v === 'string') {
    return v
      .split(/[;,]/)
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return []
}

function asKind(v: unknown): TitleKind {
  const s = asString(v).toLowerCase().trim()
  if ((KINDS as string[]).includes(s)) return s as TitleKind
  return KIND_BY_LABEL[s] ?? 'movie'
}

function asStatus(v: unknown, fallback: WatchStatus): WatchStatus | 'deleted' {
  const s = asString(v).toLowerCase().trim()
  if ((STATUSES as string[]).includes(s)) return s as WatchStatus
  return STATUS_BY_LABEL[s] ?? fallback
}

function cleanRating(v: unknown): number | null {
  const n = asNumber(v)
  if (n == null) return null
  return Math.round(Math.min(10, Math.max(1, n)) * 2) / 2
}

function normalizeDate(v: unknown): string | null {
  const s = asString(v).trim()
  if (DATE_RE.test(s)) return s
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`
  if (/^\d{4}$/.test(s)) return `${s}-01-01`
  return null
}

function emptyReport(format: string): ImportReport {
  return { titles: 0, entries: 0, lists: 0, deleted: 0, skipped: 0, format, errors: [] }
}

function truncateErrors(report: ImportReport): ImportReport {
  if (report.errors.length > 20) report.errors = [...report.errors.slice(0, 20), '…и другие ошибки']
  return report
}

function normalizedTitle(value: string): string {
  return value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

/** Подвязывает импортированные записи к TMDB, если ключ задан и найдено точное совпадение. */
async function enrichImportedTitles(ctx: ImportContext): Promise<void> {
  const key = getSettings().tmdbKey.trim()
  if (!key || !ctx.importedTitleIds.size) return
  const ids = [...ctx.importedTitleIds]
  let failed = 0
  let cursor = 0
  const worker = async () => {
    while (cursor < ids.length) {
      const id = ids[cursor++]
      try {
        const title = getTitle(id)
        if (!title) continue
        let externalId = title.tmdbId != null
          ? `${['series', 'miniseries', 'anime'].includes(title.kind) ? 'tv' : 'movie'}:${title.tmdbId}`
          : null
        if (!externalId) {
          const query = [title.titleOriginal || title.titleLocalized, title.year].filter(Boolean).join(' ')
          const results = await tmdbSearch(query, key)
          const names = new Set([title.titleOriginal, title.titleLocalized].filter(Boolean).map(normalizedTitle))
          const match = results.find((result) => {
            const exactName = names.has(normalizedTitle(result.title)) || names.has(normalizedTitle(result.originalTitle))
            const yearMatches = title.year == null || result.year == null || Math.abs(title.year - result.year) <= 1
            const kindMatches = ['series', 'miniseries', 'anime'].includes(title.kind) === result.externalId.startsWith('tv:')
            return exactName && yearMatches && kindMatches
          })
          if (!match) continue
          externalId = match.externalId
        }
        const details = await tmdbDetails(externalId, key)
        const posterPath = (await cacheImageFromUrl(details.posterUrl, `tmdb-${details.tmdbId}`)) ?? title.posterPath
        const backdropPath = (await cacheImageFromUrl(details.backdropUrl, `tmdb-${details.tmdbId}-backdrop`)) ?? title.backdropPath
        updateTitle(id, {
          tmdbId: details.tmdbId,
          imdbId: title.imdbId ?? details.imdbId,
          kind: details.kind,
          titleOriginal: details.titleOriginal,
          titleLocalized: details.titleLocalized,
          year: title.year ?? details.year,
          runtimeMin: title.runtimeMin ?? details.runtimeMin,
          countries: title.countries.length ? title.countries : details.countries,
          overview: title.overview || details.overview,
          director: title.director || details.director,
          cast: title.cast.length ? title.cast : details.cast,
          genres: title.genres.length ? title.genres : details.genres,
          posterPath,
          backdropPath,
          accentColor: title.accentColor ?? accentFromPoster(posterPath),
          tmdbRating: title.tmdbRating ?? details.tmdbRating,
          totalSeasons: title.totalSeasons ?? details.totalSeasons,
          totalEpisodes: title.totalEpisodes ?? details.totalEpisodes
        })
        if (details.seasons.length) ensureSeasons(id, details.seasons)
      } catch {
        failed += 1
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, ids.length) }, worker))
  if (failed) ctx.report.errors.push(`TMDB: не удалось обогатить данными ${failed} записей; остальные импортированы без изменений.`)
}

function decodeTextFile(buffer: Buffer): string {
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) return buffer.subarray(2).toString('utf16le')
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    const body = Buffer.from(buffer.subarray(2))
    for (let i = 0; i + 1 < body.length; i += 2) {
      const byte = body[i]
      body[i] = body[i + 1]
      body[i + 1] = byte
    }
    return body.toString('utf16le')
  }
  return buffer.toString('utf8')
}

interface RawSeason {
  seasonNumber: number
  name: string
  episodeCount: number
  episodes?: { episodeNumber: number; name?: string; runtimeMin?: number | null; watched?: boolean; watchedOn?: string | null }[]
}

interface RawTitle {
  id?: string
  tmdbId?: number | null
  imdbId?: string | null
  kind?: unknown
  titleOriginal?: unknown
  titleLocalized?: unknown
  year?: unknown
  runtimeMin?: unknown
  countries?: unknown
  overview?: unknown
  director?: unknown
  cast?: unknown
  genres?: unknown
  tags?: unknown
  mood?: unknown
  posterPath?: string | null
  backdropPath?: string | null
  accentColor?: string | null
  tmdbRating?: unknown
  imdbRating?: unknown
  totalSeasons?: unknown
  totalEpisodes?: unknown
  watchStatus?: unknown
  entries?: {
    watchedOn?: unknown
    rating?: unknown
    reviewMd?: unknown
    isRewatch?: unknown
  }[]
  seasons?: RawSeason[]
}

interface ImportContext {
  report: ImportReport
  idMap: Map<string, string>
  importedTitleIds: Set<string>
}

function idExists(table: 'titles', id: string): boolean {
  return !!getDb().prepare(`SELECT 1 AS x FROM ${table} WHERE id = ?`).get(id)
}

/** Вставляет запись (с просмотрами и сезонами) «как есть», минуя UI-валидацию, но с проверками полей. */
function insertTitleRaw(raw: RawTitle, ctx: ImportContext): string | null {
  const localized = asString(raw.titleLocalized).trim()
  const original = asString(raw.titleOriginal).trim()
  if (!localized && !original) {
    ctx.report.skipped += 1
    ctx.report.errors.push('Пропущена запись без названия')
    return null
  }
  const db = getDb()
  const tmdbId = asNumber(raw.tmdbId)
  const imdbId = asString(raw.imdbId).trim() || null
  const year = asNumber(raw.year)

  // дедупликация: тот же TMDB/IMDb id или совпадение названия и года
  let existing: { id: string } | undefined
  if (tmdbId != null) existing = db.prepare('SELECT id FROM titles WHERE tmdb_id = ?').get(tmdbId) as { id: string } | undefined
  if (!existing && imdbId) existing = db.prepare('SELECT id FROM titles WHERE imdb_id = ?').get(imdbId) as { id: string } | undefined
  if (!existing) {
    const name = localized || original
    existing = db
      .prepare(
        `SELECT id FROM titles
         WHERE (lower(title_localized) = lower(?) OR lower(title_original) = lower(?))
           AND COALESCE(year, -1) = COALESCE(?, -1)`
      )
      .get(name, original || localized, year) as { id: string } | undefined
  }
  if (existing) {
    ctx.report.skipped += 1
    ctx.importedTitleIds.add(existing.id)
    if (raw.id) ctx.idMap.set(raw.id, existing.id)
    return null
  }

  const id = raw.id && /^[a-zA-Z0-9-]{8,64}$/.test(raw.id) && !idExists('titles', raw.id) ? raw.id : randomUUID()
  if (raw.id) ctx.idMap.set(raw.id, id)
  const now = nowISO()
  const status = asStatus(raw.watchStatus, 'planned') === 'deleted' ? 'dropped' : (asStatus(raw.watchStatus, 'planned') as WatchStatus)
  db.prepare(
    `INSERT INTO titles (
      id, tmdb_id, imdb_id, kind, title_original, title_localized, year, runtime_min,
      countries, overview, director, cast_json, genres_json, tags_json, mood,
      poster_path, backdrop_path, accent_color, tmdb_rating, imdb_rating,
      total_seasons, total_episodes, watch_status, is_demo, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)`
  ).run(
    id,
    tmdbId,
    imdbId,
    asKind(raw.kind),
    original || localized,
    localized || original,
    year,
    asNumber(raw.runtimeMin),
    JSON.stringify(asStringArray(raw.countries)),
    asString(raw.overview),
    asString(raw.director),
    JSON.stringify(asStringArray(raw.cast)),
    JSON.stringify(asStringArray(raw.genres)),
    JSON.stringify(asStringArray(raw.tags)),
    asString(raw.mood),
    raw.posterPath ?? null,
    raw.backdropPath ?? null,
    raw.accentColor ?? null,
    asNumber(raw.tmdbRating),
    asNumber(raw.imdbRating),
    asNumber(raw.totalSeasons),
    asNumber(raw.totalEpisodes),
    status,
    now,
    now
  )
  ctx.report.titles += 1
  ctx.importedTitleIds.add(id)

  if (status === 'planned') {
    db.prepare(
      `INSERT OR IGNORE INTO list_items (list_id, title_id, position, added_at)
       VALUES ('watchlist', ?, COALESCE((SELECT MAX(position) FROM list_items WHERE list_id = 'watchlist'), 0) + 1, ?)`
    ).run(id, now)
  }
  removeTombstoneByTitle(localized || original, original || localized, year)

  const entryStmt = db.prepare(
    `INSERT INTO entries (id, title_id, watched_on, rating, review_md, is_rewatch, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?)`
  )
  for (const e of raw.entries ?? []) {
    const date = asString(e.watchedOn).slice(0, 10)
    if (!DATE_RE.test(date)) {
      ctx.report.errors.push(`«${localized || original}»: пропущен просмотр с некорректной датой`)
      continue
    }
    entryStmt.run(randomUUID(), id, date, cleanRating(e.rating), asString(e.reviewMd), e.isRewatch ? 1 : 0, now, now)
    ctx.report.entries += 1
  }

  for (const s of raw.seasons ?? []) {
    if (!Number.isFinite(s.seasonNumber) || s.seasonNumber < 0) continue
    const seasonId = randomUUID()
    const episodes = s.episodes ?? []
    const count = Math.max(s.episodeCount || 0, episodes.length)
    db.prepare('INSERT INTO seasons (id, title_id, season_number, name, episode_count) VALUES (?,?,?,?,?)').run(
      seasonId,
      id,
      s.seasonNumber,
      asString(s.name) || `Сезон ${s.seasonNumber}`,
      count
    )
    const epStmt = db.prepare(
      `INSERT OR IGNORE INTO episodes (id, season_id, episode_number, name, runtime_min, watched, watched_on)
       VALUES (?,?,?,?,?,?,?)`
    )
    for (let i = 1; i <= count; i++) {
      const ep = episodes.find((x) => x.episodeNumber === i)
      epStmt.run(
        randomUUID(),
        seasonId,
        i,
        asString(ep?.name),
        ep?.runtimeMin ?? null,
        ep?.watched ? 1 : 0,
        ep?.watchedOn && DATE_RE.test(ep.watchedOn) ? ep.watchedOn : null
      )
    }
  }
  return id
}

/** Добавляет «надгробие» удалённой записи, если её ещё нет в журнале и нет в библиотеке. */
function addDeletedRow(
  row: { titleLocalized: string; titleOriginal?: string; kind?: TitleKind; year?: number | null; rating?: number | null; deletedOn: string },
  ctx: ImportContext
): void {
  const db = getDb()
  const names = [row.titleLocalized.toLowerCase(), (row.titleOriginal || row.titleLocalized).toLowerCase()]
  const inLibrary = db
    .prepare(
      `SELECT 1 AS x FROM titles
       WHERE (lower(title_localized) = lower(?) OR lower(title_original) = lower(?))
         AND COALESCE(year, -1) = COALESCE(?, -1)`
    )
    .get(row.titleLocalized, row.titleOriginal || row.titleLocalized, row.year ?? null)
  if (inLibrary) {
    ctx.report.skipped += 1
    return
  }
  const dup = listDeleted().some(
    (d) =>
      (names.includes(d.titleLocalized.toLowerCase()) || names.includes(d.titleOriginal.toLowerCase())) &&
      (d.year ?? null) === (row.year ?? null) &&
      d.deletedOn === row.deletedOn
  )
  if (dup) {
    ctx.report.skipped += 1
    return
  }
  addTombstone({
    id: randomUUID(),
    titleLocalized: row.titleLocalized,
    titleOriginal: row.titleOriginal ?? row.titleLocalized,
    kind: row.kind ?? 'movie',
    year: row.year ?? null,
    rating: row.rating ?? null,
    statusBefore: null,
    deletedOn: row.deletedOn
  })
  ctx.report.deleted += 1
}

// ── JSON (наш бэкап) ──────────────────────────────────────────

async function importJson(text: string): Promise<ImportReport> {
  const report = emptyReport('json')
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    report.errors.push('Файл не является корректным JSON')
    return report
  }
  const ctx: ImportContext = { report, idMap: new Map(), importedTitleIds: new Set() }
  const rawTitles: RawTitle[] = Array.isArray(data)
    ? (data as RawTitle[])
    : Array.isArray((data as { titles?: RawTitle[] }).titles)
      ? (data as { titles: RawTitle[] }).titles
      : []
  interface RawList {
    id?: string
    name?: string
    description?: string
    color?: string
    kind?: string
    filter?: unknown
    titleIds?: string[]
    isSystem?: boolean
  }
  const rawLists: RawList[] = Array.isArray(data)
    ? []
    : Array.isArray((data as { lists?: RawList[] }).lists)
      ? (data as { lists: RawList[] }).lists
      : []
  interface RawDeleted {
    titleLocalized?: string
    titleOriginal?: string
    kind?: unknown
    year?: unknown
    rating?: unknown
    deletedOn?: unknown
  }
  const deletedSrc = Array.isArray(data) ? undefined : (data as { deleted?: RawDeleted[] }).deleted
  const rawDeleted: RawDeleted[] = Array.isArray(deletedSrc) ? deletedSrc : []

  const db = getDb()
  db.exec('BEGIN')
  try {
    for (const raw of rawTitles) insertTitleRaw(raw, ctx)
    const existingLists = db.prepare('SELECT id, name, kind FROM lists').all() as { id: string; name: string; kind: string }[]
    for (const l of rawLists) {
      const name = asString(l.name).trim()
      if (!name || l.isSystem || l.kind === 'watchlist') continue
      if (existingLists.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
        report.skipped += 1
        continue
      }
      const created = createList({
        name,
        description: asString(l.description),
        color: asString(l.color) || undefined,
        kind: l.kind === 'smart' ? 'smart' : 'custom',
        filter: l.kind === 'smart' ? ((l.filter as never) ?? {}) : null
      })
      report.lists += 1
      if (created.kind !== 'smart') {
        for (const oldId of l.titleIds ?? []) {
          const newId = ctx.idMap.get(oldId) ?? oldId
          try {
            addItem(created.id, newId)
          } catch {
            // запись могла быть пропущена как дубликат
          }
        }
      }
    }
    for (const d of rawDeleted) {
      const title = asString(d.titleLocalized).trim()
      if (!title) continue
      addDeletedRow(
        {
          titleLocalized: title,
          titleOriginal: asString(d.titleOriginal) || title,
          kind: asKind(d.kind),
          year: asNumber(d.year),
          rating: cleanRating(d.rating),
          deletedOn: normalizeDate(d.deletedOn) ?? todayISO()
        },
        ctx
      )
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    report.errors.push(err instanceof Error ? err.message : 'Ошибка импорта')
  }
  await enrichImportedTitles(ctx)
  return report
}

// ── CSV-парсер ────────────────────────────────────────────────

/** Разбор CSV с поддержкой кавычек, переводов строк внутри полей и автоопределением разделителя. */
function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\ufeff/, '')
  const firstLine = clean.split(/\r?\n/)[0] ?? ''
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"'
          i += 1
        } else inQuotes = false
      } else cell += ch
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1
      row.push(cell)
      cell = ''
      if (row.some((c) => c.trim() !== '')) rows.push(row)
      row = []
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    if (row.some((c) => c.trim() !== '')) rows.push(row)
  }
  return rows
}

function rowsToRecords(rows: string[][]): Record<string, string>[] {
  if (!rows.length) return []
  const headers = rows[0].map((h) => h.trim())
  return rows.slice(1).map((cells) => {
    const rec: Record<string, string> = {}
    headers.forEach((h, i) => {
      rec[h] = (cells[i] ?? '').trim()
    })
    return rec
  })
}

// ── Универсальный CSV (наш формат и похожие таблицы) ─────────

const HEADER_ALIASES: Record<string, string> = {
  название: 'title',
  'название фильма': 'title',
  'название (рус)': 'title',
  фильм: 'title',
  name: 'title',
  title: 'title',
  'оригинальное название': 'original',
  оригинальное_название: 'original',
  original_title: 'original',
  'original title': 'original',
  original: 'original',
  тип: 'kind',
  kind: 'kind',
  type: 'kind',
  год: 'year',
  'год выпуска': 'year',
  year: 'year',
  'release year': 'year',
  режиссёр: 'director',
  режиссер: 'director',
  director: 'director',
  жанры: 'genres',
  жанр: 'genres',
  genres: 'genres',
  genre: 'genres',
  'длительность, мин': 'runtime',
  длительность: 'runtime',
  минут: 'runtime',
  runtime: 'runtime',
  страны: 'countries',
  страна: 'countries',
  countries: 'countries',
  country: 'countries',
  оценка: 'rating',
  'моя оценка': 'rating',
  рейтинг: 'rating',
  rating: 'rating',
  score: 'rating',
  'дата просмотра': 'watchedOn',
  дата: 'watchedOn',
  date: 'watchedOn',
  watched_on: 'watchedOn',
  'watched date': 'watchedOn',
  пересмотр: 'rewatch',
  rewatch: 'rewatch',
  рецензия: 'review',
  отзыв: 'review',
  комментарий: 'review',
  review: 'review',
  comment: 'review',
  note: 'review',
  теги: 'tags',
  тег: 'tags',
  tags: 'tags',
  настроение: 'mood',
  mood: 'mood',
  'tmdb id': 'tmdbId',
  tmdb: 'tmdbId',
  tmdb_id: 'tmdbId',
  'imdb id': 'imdbId',
  imdb: 'imdbId',
  imdb_id: 'imdbId',
  статус: 'status',
  status: 'status',
  состояние: 'status',
  актёры: 'cast',
  актеры: 'cast',
  cast: 'cast',
  actors: 'cast',
  'дата удаления': 'deletedOn',
  deleted_on: 'deletedOn',
  'deleted on': 'deletedOn'
}

async function importCsv(text: string): Promise<ImportReport> {
  const report = emptyReport('csv')
  const rows = parseCsv(text)
  if (rows.length < 2) {
    report.errors.push('CSV пуст или содержит только заголовок')
    return report
  }
  const headers = rows[0].map((h) => HEADER_ALIASES[h.trim().toLowerCase()] ?? '')
  if (!headers.includes('title')) {
    report.errors.push('В CSV не найдена колонка «Название»')
    return report
  }
  const ctx: ImportContext = { report, idMap: new Map(), importedTitleIds: new Set() }
  const db = getDb()
  db.exec('BEGIN')
  try {
    for (const cells of rows.slice(1)) {
      const rec: Record<string, string> = {}
      headers.forEach((h, i) => {
        if (h) rec[h] = (cells[i] ?? '').trim()
      })
      if (!rec.title) continue
      const year = asNumber(rec.year)
      const status = asStatus(rec.status, rec.watchedOn ? 'completed' : 'planned')
      if (status === 'deleted') {
        addDeletedRow(
          {
            titleLocalized: rec.title,
            titleOriginal: rec.original || rec.title,
            kind: asKind(rec.kind),
            year,
            rating: cleanRating(rec.rating),
            deletedOn: normalizeDate(rec.deletedOn) ?? todayISO()
          },
          ctx
        )
        continue
      }
      const hasEntry = (status === 'completed' || status === 'watching') && !!normalizeDate(rec.watchedOn)
      // «просмотрено» без даты тоже учитываем в статистике — считаем датой сегодняшний день
      const autoEntry = status === 'completed' && !hasEntry
      const raw: RawTitle = {
        tmdbId: asNumber(rec.tmdbId),
        imdbId: rec.imdbId || null,
        kind: rec.kind || 'movie',
        titleLocalized: rec.title,
        titleOriginal: rec.original || rec.title,
        year,
        runtimeMin: asNumber(rec.runtime),
        countries: rec.countries ?? '',
        overview: '',
        director: rec.director ?? '',
        cast: rec.cast ?? '',
        genres: rec.genres ?? '',
        tags: rec.tags ?? '',
        mood: rec.mood ?? '',
        watchStatus: status,
        entries: hasEntry || autoEntry
          ? [
              {
                watchedOn: hasEntry ? normalizeDate(rec.watchedOn) : todayISO(),
                rating: cleanRating(rec.rating),
                reviewMd: rec.review ?? '',
                isRewatch: /^(да|yes|true|1)$/i.test(rec.rewatch ?? '')
              }
            ]
          : []
      }
      // если такая запись уже есть в этом же импорте — добавляем к ней просмотр
      const existing = db
        .prepare('SELECT id FROM titles WHERE lower(title_localized) = lower(?) AND COALESCE(year, -1) = COALESCE(?, -1)')
        .get(asString(raw.titleLocalized), year) as { id: string } | undefined
      if (existing && raw.entries?.length) {
        ctx.importedTitleIds.add(existing.id)
        const e = raw.entries[0]
        db.prepare(
          `INSERT INTO entries (id, title_id, watched_on, rating, review_md, is_rewatch, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?)`
        ).run(randomUUID(), existing.id, asString(e.watchedOn), cleanRating(e.rating), asString(e.reviewMd), e.isRewatch ? 1 : 0, nowISO(), nowISO())
        report.entries += 1
        continue
      }
      insertTitleRaw(raw, ctx)
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    report.errors.push(err instanceof Error ? err.message : 'Ошибка импорта CSV')
  }
  await enrichImportedTitles(ctx)
  return report
}

// ── Letterboxd: ZIP-экспорт и одиночные CSV ──────────────────

interface LbEntry {
  watchedOn: string
  rating: number | null
  rewatch: boolean
  tags: string[]
  review: string
}

interface LbFilm {
  key: string
  name: string
  year: number | null
  watchedDate: string | null
  rating: number | null
  watchlistDate: string | null
  diary: LbEntry[]
  tags: Set<string>
}

/** Звёзды Letterboxd (0.5–5) → наша шкала 1–10 с шагом 0.5. */
function lbRatingToTen(v: string | undefined): number | null {
  const n = asNumber(v)
  if (n == null || n <= 0) return null
  return Math.round(Math.min(10, Math.max(1, n * 2)) * 2) / 2
}

function splitTags(v: string | undefined): string[] {
  return [...new Set(asString(v).split(',').map((s) => s.trim()).filter(Boolean))]
}

function filmKey(name: string, year: number | null): string {
  return `${name.trim().toLowerCase()}|${year ?? ''}`
}

function makeLbCollector() {
  const films = new Map<string, LbFilm>()
  const get = (name: string, yearRaw: unknown): LbFilm => {
    const year = asNumber(yearRaw)
    const key = filmKey(name, year)
    let film = films.get(key)
    if (!film) {
      film = { key, name: name.trim(), year, watchedDate: null, rating: null, watchlistDate: null, diary: [], tags: new Set() }
      films.set(key, film)
    }
    return film
  }
  const addDiaryRow = (rec: Record<string, string>): LbFilm | null => {
    const name = rec.Name
    if (!name) return null
    const film = get(name, rec.Year)
    const watchedOn = normalizeDate(rec['Watched Date']) ?? normalizeDate(rec.Date) ?? todayISO()
    const tags = splitTags(rec.Tags)
    tags.forEach((t) => film.tags.add(t))
    film.diary.push({
      watchedOn,
      rating: lbRatingToTen(rec.Rating),
      rewatch: /^(yes|true|1)$/i.test(rec.Rewatch ?? ''),
      tags,
      review: rec.Review ?? ''
    })
    if (!film.watchedDate || watchedOn < film.watchedDate) film.watchedDate = watchedOn
    return film
  }
  return { films, get, addDiaryRow }
}

interface LbListFile {
  name: string
  description: string
  items: { name: string; year: number | null }[]
}

function parseLbList(text: string): LbListFile | null {
  const rows = parseCsv(text)
  const metaIdx = rows.findIndex((r) => r[0]?.trim() === 'Date' && r.some((c) => c.trim() === 'Name'))
  const posIdx = rows.findIndex((r) => r[0]?.trim() === 'Position')
  if (metaIdx < 0 || posIdx < 0) return null
  const meta = rows[metaIdx + 1]
  if (!meta) return null
  const name = (meta[1] ?? '').trim()
  if (!name) return null
  const description = (meta[4] ?? '').trim()
  const items: LbListFile['items'] = []
  for (const r of rows.slice(posIdx + 1)) {
    const n = (r[1] ?? '').trim()
    if (!n) continue
    items.push({ name: n, year: asNumber(r[2]) })
  }
  return { name, description, items }
}

/** Создаёт записи из собранных фильмов Letterboxd; возвращает id записей в ctx.idMap (ключ — filmKey). */
function materializeLbFilms(collector: ReturnType<typeof makeLbCollector>, ctx: ImportContext): void {
  const db = getDb()
  const sorted = [...collector.films.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'))
  for (const film of sorted) {
    const watched = film.diary.length > 0 || !!film.watchedDate
    if (!watched && !film.watchlistDate) continue
    const existing = db
      .prepare(
        `SELECT id FROM titles
         WHERE (lower(title_localized) = lower(?) OR lower(title_original) = lower(?))
           AND COALESCE(year, -1) = COALESCE(?, -1)`
      )
      .get(film.name, film.name, film.year) as { id: string } | undefined
    if (existing) {
      ctx.idMap.set(film.key, existing.id)
      ctx.importedTitleIds.add(existing.id)
      const now = nowISO()
      const entryStmt = db.prepare(
        `INSERT INTO entries (id, title_id, watched_on, rating, review_md, is_rewatch, created_at, updated_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (
           SELECT 1 FROM entries WHERE title_id = ? AND watched_on = ?
             AND COALESCE(rating, -1) = COALESCE(?, -1)
             AND review_md = ? AND is_rewatch = ?
         )`
      )
      for (const entry of film.diary) {
        const result = entryStmt.run(
          randomUUID(), existing.id, entry.watchedOn, entry.rating, entry.review, entry.rewatch ? 1 : 0, now, now,
          existing.id, entry.watchedOn, entry.rating, entry.review, entry.rewatch ? 1 : 0
        )
        if (result.changes > 0) ctx.report.entries += 1
      }
      if (watched) {
        db.prepare("UPDATE titles SET watch_status = 'completed', updated_at = ? WHERE id = ? AND watch_status != 'completed'")
          .run(now, existing.id)
      }
      if (film.watchlistDate) {
        try {
          addItem('watchlist', existing.id)
        } catch {
          // Запись уже находится в списке или список недоступен.
        }
      }
      ctx.report.skipped += 1
      continue
    }
    const entries = film.diary.length
      ? film.diary.map((e) => ({ watchedOn: e.watchedOn, rating: e.rating, reviewMd: e.review, isRewatch: e.rewatch }))
      : watched
        ? [{ watchedOn: film.watchedDate!, rating: film.rating, reviewMd: '', isRewatch: false }]
        : []
    const raw: RawTitle = {
      kind: 'movie',
      titleLocalized: film.name,
      titleOriginal: film.name,
      year: film.year,
      watchStatus: watched ? 'completed' : 'planned',
      tags: [...film.tags],
      entries
    }
    const id = insertTitleRaw(raw, ctx)
    if (id) ctx.idMap.set(film.key, id)
  }
}

function importLbLists(listFiles: LbListFile[], ctx: ImportContext): void {
  const db = getDb()
  const findTitleId = (name: string, year: number | null): string | null => {
    const fromMap = ctx.idMap.get(filmKey(name, year))
    if (fromMap) return fromMap
    const row = db
      .prepare(
        `SELECT id FROM titles
         WHERE (lower(title_localized) = lower(?) OR lower(title_original) = lower(?))
           AND COALESCE(year, -1) = COALESCE(?, -1)`
      )
      .get(name, name, year) as { id: string } | undefined
    return row?.id ?? null
  }
  for (const lf of listFiles) {
    if (!lf.name || !lf.items.length) continue
    const existing = db
      .prepare("SELECT id, kind FROM lists WHERE lower(name) = lower(?) AND kind != 'smart'")
      .get(lf.name) as { id: string; kind: string } | undefined
    let listId: string
    if (existing) {
      if (existing.kind === 'watchlist') continue
      listId = existing.id
    } else {
      const created = createList({ name: lf.name, description: lf.description, kind: 'custom' })
      listId = created.id
      ctx.report.lists += 1
    }
    for (const item of lf.items) {
      const titleId = findTitleId(item.name, item.year)
      if (!titleId) continue
      try {
        addItem(listId, titleId)
      } catch {
        // умный список или дубликат — пропускаем
      }
    }
  }
}

function importLikes(
  rows: Record<string, string>[],
  ctx: ImportContext
): void {
  const liked = rows.filter((r) => r.Name)
  if (!liked.length) return
  const db = getDb()
  const existing = db.prepare("SELECT id FROM lists WHERE lower(name) = lower('Любимое') AND kind != 'smart'").get() as
    | { id: string }
    | undefined
  let listId: string
  if (existing) listId = existing.id
  else {
    listId = createList({ name: 'Любимое', description: 'Отмечено сердечком в экспорте Letterboxd', color: '#D9644A' }).id
    ctx.report.lists += 1
  }
  for (const r of liked) {
    const year = asNumber(r.Year)
    const id =
      ctx.idMap.get(filmKey(r.Name, year)) ??
      (
        db
          .prepare(
            `SELECT id FROM titles
             WHERE (lower(title_localized) = lower(?) OR lower(title_original) = lower(?))
               AND COALESCE(year, -1) = COALESCE(?, -1)`
          )
          .get(r.Name.trim(), r.Name.trim(), year) as { id: string } | undefined
      )?.id
    if (id) {
      try {
        addItem(listId, id)
      } catch {
        // ignore
      }
    }
  }
}

async function importLetterboxdZip(buffer: Buffer): Promise<ImportReport> {
  const report = emptyReport('letterboxd-zip')
  const ctx: ImportContext = { report, idMap: new Map(), importedTitleIds: new Set() }
  let zip: AdmZip
  try {
    zip = new AdmZip(buffer)
  } catch {
    report.errors.push('Не удалось открыть ZIP-архив')
    return report
  }
  const files = new Map<string, string>()
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue
    const name = entry.entryName.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase()
    files.set(name, entry.getData().toString('utf8'))
  }
  const records = (name: string): Record<string, string>[] => {
    const text = files.get(name)
    if (!text) return []
    try {
      return rowsToRecords(parseCsv(text))
    } catch {
      return []
    }
  }

  const collector = makeLbCollector()
  // 1. Просмотренное
  for (const r of records('watched.csv')) {
    if (!r.Name) continue
    const film = collector.get(r.Name, r.Year)
    const d = normalizeDate(r.Date)
    if (d && (!film.watchedDate || d < film.watchedDate)) film.watchedDate = d
  }
  // 2. Оценки
  for (const r of records('ratings.csv')) {
    if (!r.Name) continue
    const film = collector.get(r.Name, r.Year)
    film.rating = lbRatingToTen(r.Rating)
    const d = normalizeDate(r.Date)
    if (d && (!film.watchedDate || d < film.watchedDate)) film.watchedDate = d
  }
  // 3. Дневник (самый подробный источник)
  for (const r of records('diary.csv')) collector.addDiaryRow(r)
  // 4. «Осиротевшие» записи — фильма нет в базе TMDB, но просмотр был
  for (const r of records('orphaned/diary.csv')) collector.addDiaryRow(r)
  // 5. Рецензии
  for (const r of records('reviews.csv')) {
    if (!r.Name) continue
    const watchedOn = normalizeDate(r['Watched Date']) ?? normalizeDate(r.Date)
    const film = collector.get(r.Name, r.Year)
    const existingEntry = watchedOn
      ? film.diary.find((e) => e.watchedOn === watchedOn && (e.review === '' || e.review === r.Review))
      : film.diary[film.diary.length - 1]
    if (existingEntry && !existingEntry.review) {
      existingEntry.review = r.Review ?? ''
      if (existingEntry.rating == null) existingEntry.rating = lbRatingToTen(r.Rating)
    } else if (!existingEntry) {
      const entry: LbEntry = {
        watchedOn: watchedOn ?? todayISO(),
        rating: lbRatingToTen(r.Rating),
        rewatch: /^(yes|true|1)$/i.test(r.Rewatch ?? ''),
        tags: splitTags(r.Tags),
        review: r.Review ?? ''
      }
      entry.tags.forEach((t) => film.tags.add(t))
      film.diary.push(entry)
      if (!film.watchedDate) film.watchedDate = entry.watchedOn
    }
  }
  // 6. Хочу посмотреть
  for (const r of records('watchlist.csv')) {
    if (!r.Name) continue
    const film = collector.get(r.Name, r.Year)
    film.watchlistDate = normalizeDate(r.Date) ?? todayISO()
  }

  // 7. Удалённые
  const deletedRows: { name: string; year: number | null; rating: number | null; deletedOn: string }[] = []
  for (const file of ['deleted/diary.csv', 'deleted/reviews.csv']) {
    for (const r of records(file)) {
      if (!r.Name) continue
      deletedRows.push({
        name: r.Name.trim(),
        year: asNumber(r.Year),
        rating: lbRatingToTen(r.Rating),
        deletedOn: normalizeDate(r.Date) ?? todayISO()
      })
    }
  }

  // 8. Списки
  const listFiles: LbListFile[] = []
  for (const [name, text] of files) {
    if (!name.startsWith('lists/') || !name.endsWith('.csv')) continue
    const parsed = parseLbList(text)
    if (parsed) listFiles.push(parsed)
  }
  listFiles.sort((a, b) => a.name.localeCompare(b.name, 'ru'))

  const db = getDb()
  db.exec('BEGIN')
  try {
    materializeLbFilms(collector, ctx)
    for (const d of deletedRows) {
      // если фильм всё же есть в библиотеке (просмотрен), удалённым не считаем
      const film = collector.films.get(filmKey(d.name, d.year))
      if (film && (film.diary.length > 0 || film.watchedDate)) continue
      addDeletedRow(
        { titleLocalized: d.name, titleOriginal: d.name, kind: 'movie', year: d.year, rating: d.rating, deletedOn: d.deletedOn },
        ctx
      )
    }
    importLikes(records('likes/films.csv'), ctx)
    importLbLists(listFiles, ctx)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    report.errors.push(err instanceof Error ? err.message : 'Ошибка импорта Letterboxd')
  }
  await enrichImportedTitles(ctx)
  return report
}

/** Импорт одиночного CSV из экспорта Letterboxd (watched / watchlist / diary / ratings / reviews). */
async function importLetterboxdCsv(text: string, fileName: string): Promise<ImportReport> {
  const report = emptyReport('letterboxd-csv')
  const ctx: ImportContext = { report, idMap: new Map(), importedTitleIds: new Set() }
  const rows = parseCsv(text)
  if (rows.length < 2) {
    report.errors.push('CSV пуст или содержит только заголовок')
    return report
  }
  const headers = rows[0].map((h) => h.trim())
  const has = (name: string) => headers.some((h) => h.toLowerCase() === name.toLowerCase())
  const recs = rowsToRecords(rows)
  const collector = makeLbCollector()
  const lowerName = fileName.toLowerCase()

  if (has('Watched Date') || has('Review')) {
    for (const r of recs) collector.addDiaryRow(r)
  } else if (has('Rating')) {
    for (const r of recs) {
      if (!r.Name) continue
      const film = collector.get(r.Name, r.Year)
      film.rating = lbRatingToTen(r.Rating)
      const d = normalizeDate(r.Date)
      if (d && (!film.watchedDate || d < film.watchedDate)) film.watchedDate = d
    }
  } else if (lowerName.includes('watchlist') || lowerName.includes('хочу')) {
    for (const r of recs) {
      if (!r.Name) continue
      collector.get(r.Name, r.Year).watchlistDate = normalizeDate(r.Date) ?? todayISO()
    }
  } else {
    for (const r of recs) {
      if (!r.Name) continue
      const film = collector.get(r.Name, r.Year)
      const d = normalizeDate(r.Date)
      if (d && (!film.watchedDate || d < film.watchedDate)) film.watchedDate = d
    }
  }

  const db = getDb()
  db.exec('BEGIN')
  try {
    materializeLbFilms(collector, ctx)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    report.errors.push(err instanceof Error ? err.message : 'Ошибка импорта CSV Letterboxd')
  }
  await enrichImportedTitles(ctx)
  return report
}

// ── Точка входа ───────────────────────────────────────────────

export async function runImport(): Promise<ImportReport | null> {
  const res = await dialog.showOpenDialog({
    title: 'Импорт: бэкап JSON, CSV или экспорт Letterboxd (ZIP)',
    properties: ['openFile'],
    filters: [
      { name: 'Бэкап, CSV или экспорт Letterboxd', extensions: ['zip', 'json', 'csv'] },
      { name: 'Все файлы', extensions: ['*'] }
    ]
  })
  if (res.canceled || !res.filePaths[0]) return null
  const file = res.filePaths[0]
  const lower = file.toLowerCase()
  let report: ImportReport
  try {
    if (lower.endsWith('.zip')) {
      report = await importLetterboxdZip(await readFile(file))
    } else {
      const text = decodeTextFile(await readFile(file))
      if (lower.endsWith('.json')) report = await importJson(text)
      else if (
        /letterboxd uri|letterboxd list export/i.test(text.slice(0, 2000)) ||
        parseCsv(text)[0]?.some((header) => header.trim().replace(/^\ufeff/, '').toLowerCase() === 'letterboxd uri')
      ) {
        report = await importLetterboxdCsv(text, basename(file))
      } else report = await importCsv(text)
    }
  } catch (err) {
    report = emptyReport('unknown')
    report.errors.push(err instanceof Error ? err.message : 'Не удалось прочитать файл')
  }
  return truncateErrors(report)
}

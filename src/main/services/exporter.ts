import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, dialog } from 'electron'
import ExcelJS from 'exceljs'
import AdmZip from 'adm-zip'
import type {
  DeletedTitle,
  Entry,
  ExportFormat,
  ExportResult,
  ExportScope,
  ListSummary,
  Season,
  TitleCard,
  WatchStatus
} from '@shared/types'
import { KIND_LABELS, STATUS_LABELS, formatDateRu, formatRuntime, pluralRu } from '@shared/labels'
import { allCards, getDetail, listTitles } from '../db/repo/titles'
import { allLists, getList } from '../db/repo/lists'
import { listDeleted } from '../db/repo/deleted'
import { getStats, presetRange } from './stats'
import { todayISO } from '../util/date'

export interface ExportTitle extends TitleCard {
  entries: Entry[]
  seasons: Season[]
}

export interface ExportList extends ListSummary {
  titleIds: string[]
}

export interface ExportBundle {
  app: 'film-diary'
  version: 2
  exportedAt: string
  titles: ExportTitle[]
  lists: ExportList[]
  deleted: DeletedTitle[]
}

const STATUS_ORDER: WatchStatus[] = ['completed', 'watching', 'planned', 'postponed', 'dropped']

const STATUS_SECTION_TITLES: Record<WatchStatus, string> = {
  completed: 'ПРОСМОТРЕНО',
  watching: 'СМОТРЮ',
  planned: 'ХОЧУ ПОСМОТРЕТЬ',
  postponed: 'ОТЛОЖЕНО',
  dropped: 'БРОШЕНО'
}

export function collectBundle(scope: ExportScope): ExportBundle {
  let cards: TitleCard[]
  let lists: ListSummary[]
  if (scope.type === 'list' && scope.listId) {
    const detail = getList(scope.listId)
    cards = detail.items
    lists = [detail.list]
  } else if (scope.type === 'filter') {
    cards = listTitles(scope.filter ?? {}, scope.sort ?? { key: 'recent', dir: 'desc' })
    lists = []
  } else {
    cards = listTitles({}, scope.sort ?? { key: 'recent', dir: 'desc' })
    lists = allLists()
  }
  const titles: ExportTitle[] = cards.map((c) => {
    const d = getDetail(c.id)!
    return { ...d, entries: d.entries, seasons: d.seasons }
  })
  const exportLists: ExportList[] = lists.map((l) => ({
    ...l,
    titleIds: getList(l.id).items.map((i) => i.id)
  }))
  const deleted = scope.type === 'filter' || scope.type === 'list' ? [] : listDeleted()
  return { app: 'film-diary', version: 2, exportedAt: new Date().toISOString(), titles, lists: exportLists, deleted }
}

function stars(rating: number | null): string {
  if (rating == null) return '—'
  const full = Math.floor(rating / 2)
  const half = rating / 2 - full >= 0.5
  return '★'.repeat(full) + (half ? '⯪' : '') + '☆'.repeat(Math.max(0, 5 - full - (half ? 1 : 0)))
}

function ratingStr(rating: number | null): string {
  return rating == null ? '—' : `${rating.toFixed(1).replace(/\.0$/, '')}/10`
}

function kindOf(t: { kind: TitleCard['kind'] }): string {
  return KIND_LABELS[t.kind] ?? t.kind
}

function nowLabel(): string {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(
    new Date()
  )
}

function deletedLine(d: DeletedTitle): string {
  return `${d.titleLocalized}${d.year ? ` (${d.year})` : ''} — ${kindOf(d)}, удалено ${formatDateRu(d.deletedOn)}`
}

// ── TXT ───────────────────────────────────────────────────────

/** Текстовая ведомость: записи сгруппированы по статусам, удалённые — отдельным разделом. */
export function buildTxt(bundle: ExportBundle, header = true): string {
  const lines: string[] = []
  if (header) {
    lines.push('КИНОДНЕВНИК')
    lines.push(`Обновлено: ${nowLabel()} · записей: ${bundle.titles.length}`)
  }
  const byStatus = new Map<WatchStatus, ExportTitle[]>(STATUS_ORDER.map((s) => [s, []]))
  for (const t of bundle.titles) byStatus.get(t.watchStatus)?.push(t)
  const summary = STATUS_ORDER.map((s) => `${STATUS_LABELS[s].toLowerCase()}: ${byStatus.get(s)!.length}`)
  if (bundle.deleted.length) summary.push(`удалено: ${bundle.deleted.length}`)
  lines.push(`Итого — ${summary.join(' · ')}`)
  lines.push('')

  for (const status of STATUS_ORDER) {
    const group = byStatus.get(status)!
    if (!group.length) continue
    lines.push('='.repeat(64))
    lines.push(`${STATUS_SECTION_TITLES[status]} (${group.length})`)
    lines.push('='.repeat(64))
    lines.push('')
    for (const t of group) {
      lines.push(`▸ ${t.titleLocalized || t.titleOriginal}${t.titleOriginal && t.titleOriginal !== t.titleLocalized ? ` / ${t.titleOriginal}` : ''}`)
      const meta: string[] = [kindOf(t)]
      if (t.year) meta.push(String(t.year))
      if (t.runtimeMin) meta.push(formatRuntime(t.runtimeMin))
      if (t.director) meta.push(`реж. ${t.director}`)
      lines.push(`  ${meta.join(' · ')}`)
      if (t.genres.length) lines.push(`  Жанры: ${t.genres.join(', ')}`)
      if (t.countries.length) lines.push(`  Страны: ${t.countries.join(', ')}`)
      if (t.tags.length) lines.push(`  Теги: ${t.tags.join(', ')}`)
      if (status === 'watching' && t.trackedEpisodes > 0) {
        lines.push(`  Прогресс: ${t.watchedEpisodes} из ${t.trackedEpisodes} эпизодов`)
      }
      if (!t.entries.length) {
        lines.push(status === 'completed' ? '  Оценка: —' : '  Просмотров пока нет.')
      }
      for (const e of t.entries) {
        lines.push(`  Просмотр: ${formatDateRu(e.watchedOn)}${e.isRewatch ? ' (пересмотр)' : ''} · Оценка: ${ratingStr(e.rating)} ${stars(e.rating)}`)
        if (e.reviewMd.trim()) {
          lines.push('  Рецензия:')
          for (const l of e.reviewMd.trim().split('\n')) lines.push(`      ${l}`)
        }
      }
      lines.push('')
    }
  }

  if (bundle.deleted.length) {
    lines.push('='.repeat(64))
    lines.push(`УДАЛЕНО (${bundle.deleted.length})`)
    lines.push('='.repeat(64))
    lines.push('')
    for (const d of bundle.deleted) {
      lines.push(`  ✕ ${deletedLine(d)}${d.rating != null ? ` · оценка была ${ratingStr(d.rating)}` : ''}`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

// ── Markdown ──────────────────────────────────────────────────

function buildMarkdown(bundle: ExportBundle): string {
  const lines: string[] = []
  const rated = bundle.titles.flatMap((t) => t.entries).filter((e) => e.rating != null)
  const avg = rated.length ? rated.reduce((s, e) => s + (e.rating ?? 0), 0) / rated.length : null
  lines.push('# Кинодневник')
  lines.push('')
  lines.push(
    `_Экспорт от ${formatDateRu(todayISO(), { day: 'numeric', month: 'long', year: 'numeric' })} · ${bundle.titles.length} ${pluralRu(bundle.titles.length, 'запись', 'записи', 'записей')}${avg ? ` · средняя оценка ${avg.toFixed(1)}` : ''}_`
  )
  lines.push('')
  lines.push('| Название | Год | Тип | Статус | Оценка | Просмотров | Последний просмотр |')
  lines.push('| --- | ---: | --- | --- | :---: | ---: | --- |')
  for (const t of bundle.titles) {
    const title = (t.titleLocalized || t.titleOriginal).replace(/\|/g, '\\|')
    lines.push(
      `| **${title}** | ${t.year ?? '—'} | ${kindOf(t)} | ${STATUS_LABELS[t.watchStatus]} | ${t.rating != null ? `${stars(t.rating)} ${t.rating.toFixed(1)}` : '—'} | ${t.entryCount} | ${t.lastWatched ? formatDateRu(t.lastWatched) : '—'} |`
    )
  }
  lines.push('')

  for (const t of bundle.titles) {
    lines.push('---')
    lines.push('')
    lines.push(`## ${t.titleLocalized || t.titleOriginal}`)
    if (t.titleOriginal && t.titleOriginal !== t.titleLocalized) {
      lines.push(`*${t.titleOriginal}*`)
    }
    lines.push('')
    const meta: string[] = []
    if (t.year) meta.push(`**Год:** ${t.year}`)
    meta.push(`**Тип:** ${kindOf(t)}`)
    if (t.runtimeMin) meta.push(`**Длительность:** ${formatRuntime(t.runtimeMin)}`)
    if (t.director) meta.push(`**Режиссёр:** ${t.director}`)
    meta.push(`**Статус:** ${STATUS_LABELS[t.watchStatus]}`)
    lines.push(meta.join(' · '))
    lines.push('')
    if (t.genres.length) lines.push(`**Жанры:** ${t.genres.join(', ')}  `)
    if (t.countries.length) lines.push(`**Страны:** ${t.countries.join(', ')}  `)
    if (t.tags.length) lines.push(`**Теги:** ${t.tags.join(', ')}  `)
    if (t.tmdbRating || t.imdbRating) {
      const ratings: string[] = []
      if (t.tmdbRating) ratings.push(`TMDB ${t.tmdbRating}`)
      if (t.imdbRating) ratings.push(`IMDb ${t.imdbRating}`)
      lines.push(`**Рейтинги:** ${ratings.join(' · ')}`)
    }
    if (t.overview) {
      lines.push('')
      lines.push(`> ${t.overview}`)
    }
    if (t.entries.length) {
      lines.push('')
      lines.push('### Просмотры')
      for (const e of t.entries) {
        const head = `**${formatDateRu(e.watchedOn)}**${e.isRewatch ? ' · пересмотр' : ''} · ${e.rating != null ? `${stars(e.rating)} **${e.rating.toFixed(1)}/10**` : 'без оценки'}`
        lines.push(`- ${head}`)
        if (e.reviewMd.trim()) {
          lines.push('')
          lines.push(e.reviewMd.trim().replace(/^/gm, '  '))
          lines.push('')
        }
      }
    }
    lines.push('')
  }

  if (bundle.lists.length) {
    lines.push('---')
    lines.push('')
    lines.push('## Списки')
    lines.push('')
    for (const l of bundle.lists) {
      lines.push(`### ${l.name}`)
      if (l.description) lines.push(`_${l.description}_`)
      lines.push('')
      const titlesById = new Map(bundle.titles.map((t) => [t.id, t]))
      const items = l.titleIds.map((id) => titlesById.get(id)).filter(Boolean) as ExportTitle[]
      if (items.length) {
        items.forEach((t, i) => lines.push(`${i + 1}. ${t.titleLocalized || t.titleOriginal}${t.year ? ` (${t.year})` : ''}`))
      } else {
        lines.push('_Список пуст_')
      }
      lines.push('')
    }
  }

  if (bundle.deleted.length) {
    lines.push('---')
    lines.push('')
    lines.push('## Удалённые из дневника')
    lines.push('')
    for (const d of bundle.deleted) {
      lines.push(`- ${deletedLine(d)}${d.rating != null ? ` · оценка была ${d.rating.toFixed(1)}` : ''}`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

// ── CSV (наш формат, пригоден для обратного импорта) ─────────

function csvEscape(v: unknown): string {
  const s = v == null ? '' : String(v)
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export const CSV_HEADERS = [
  'Название',
  'Оригинальное название',
  'Тип',
  'Год',
  'Режиссёр',
  'Жанры',
  'Длительность, мин',
  'Страны',
  'Оценка',
  'Дата просмотра',
  'Пересмотр',
  'Рецензия',
  'Теги',
  'Настроение',
  'TMDB ID',
  'IMDb ID',
  'Статус',
  'Дата удаления'
]

function buildCsv(bundle: ExportBundle): string {
  // заголовки тоже экранируем: «Длительность, мин» содержит запятую
  const rows: string[] = [CSV_HEADERS.map(csvEscape).join(',')]
  for (const t of bundle.titles) {
    const base = [
      t.titleLocalized,
      t.titleOriginal,
      t.kind,
      t.year ?? '',
      t.director,
      t.genres.join('; '),
      t.runtimeMin ?? '',
      t.countries.join('; '),
      t.tags.join('; '),
      t.mood,
      t.tmdbId ?? '',
      t.imdbId ?? '',
      t.watchStatus
    ]
    const entries = t.entries.length ? t.entries : [null]
    for (const e of entries) {
      const row = [
        base[0],
        base[1],
        base[2],
        base[3],
        base[4],
        base[5],
        base[6],
        base[7],
        e?.rating ?? '',
        e?.watchedOn ?? '',
        e ? (e.isRewatch ? 'да' : 'нет') : '',
        e?.reviewMd ?? '',
        base[8],
        base[9],
        base[10],
        base[11],
        base[12],
        ''
      ]
      rows.push(row.map(csvEscape).join(','))
    }
  }
  for (const d of bundle.deleted) {
    rows.push(
      [
        d.titleLocalized,
        d.titleOriginal,
        d.kind,
        d.year ?? '',
        '',
        '',
        '',
        '',
        d.rating ?? '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        'deleted',
        d.deletedOn
      ]
        .map(csvEscape)
        .join(',')
    )
  }
  return `\ufeff${rows.join('\r\n')}\r\n`
}

// ── Excel ─────────────────────────────────────────────────────

export async function buildXlsxBuffer(bundle: ExportBundle): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Кинодневник'
  wb.created = new Date()
  const ink = 'FF1C1A18'
  const paper = 'FFF7F5F1'
  const line = 'FFE2DCD2'
  const accent = 'FFE8A33D'

  const styleHeader = (row: ExcelJS.Row) => {
    row.height = 24
    row.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFDFCFA' }, size: 11 }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ink } }
      cell.alignment = { vertical: 'middle', horizontal: 'left' }
      cell.border = { bottom: { style: 'thin', color: { argb: accent } } }
    })
  }
  const zebra = (ws: ExcelJS.Worksheet) => {
    ws.eachRow((row, number) => {
      if (number === 1) return
      if (number % 2 === 0) {
        row.eachCell((cell) => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: paper } }
        })
      }
      row.eachCell((cell) => {
        cell.border = { bottom: { style: 'hair', color: { argb: line } } }
        cell.alignment = { ...cell.alignment, vertical: 'top', wrapText: true }
      })
    })
  }

  // Лист «Фильмы»
  const wsTitles = wb.addWorksheet('Фильмы', { views: [{ state: 'frozen', ySplit: 1 }] })
  wsTitles.columns = [
    { header: 'Название', key: 'title', width: 34 },
    { header: 'Оригинальное название', key: 'original', width: 34 },
    { header: 'Тип', key: 'kind', width: 16 },
    { header: 'Год', key: 'year', width: 8 },
    { header: 'Режиссёр', key: 'director', width: 24 },
    { header: 'Жанры', key: 'genres', width: 28 },
    { header: 'Минут', key: 'runtime', width: 9 },
    { header: 'Страны', key: 'countries', width: 18 },
    { header: 'Оценка', key: 'rating', width: 9 },
    { header: 'Просмотров', key: 'entries', width: 11 },
    { header: 'Последний просмотр', key: 'last', width: 16 },
    { header: 'Статус', key: 'status', width: 16 },
    { header: 'Теги', key: 'tags', width: 22 },
    { header: 'Настроение', key: 'mood', width: 14 },
    { header: 'TMDB', key: 'tmdb', width: 9 },
    { header: 'IMDb', key: 'imdb', width: 13 },
    { header: 'Описание', key: 'overview', width: 60 }
  ]
  for (const t of bundle.titles) {
    wsTitles.addRow({
      title: t.titleLocalized || t.titleOriginal,
      original: t.titleOriginal,
      kind: KIND_LABELS[t.kind],
      year: t.year ?? '',
      director: t.director,
      genres: t.genres.join(', '),
      runtime: t.runtimeMin ?? '',
      countries: t.countries.join(', '),
      rating: t.rating ?? '',
      entries: t.entryCount,
      last: t.lastWatched ? formatDateRu(t.lastWatched) : '',
      status: STATUS_LABELS[t.watchStatus],
      tags: t.tags.join(', '),
      mood: t.mood,
      tmdb: t.tmdbId ?? '',
      imdb: t.imdbId ?? '',
      overview: t.overview
    })
  }
  styleHeader(wsTitles.getRow(1))
  wsTitles.getColumn('rating').numFmt = '0.0'
  wsTitles.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 17 } }
  zebra(wsTitles)

  // Лист «Просмотры»
  const wsEntries = wb.addWorksheet('Просмотры', { views: [{ state: 'frozen', ySplit: 1 }] })
  wsEntries.columns = [
    { header: 'Название', key: 'title', width: 34 },
    { header: 'Тип', key: 'kind', width: 16 },
    { header: 'Дата просмотра', key: 'date', width: 16 },
    { header: 'Оценка', key: 'rating', width: 9 },
    { header: 'Пересмотр', key: 'rewatch', width: 11 },
    { header: 'Рецензия', key: 'review', width: 72 }
  ]
  for (const t of bundle.titles) {
    for (const e of t.entries) {
      wsEntries.addRow({
        title: t.titleLocalized || t.titleOriginal,
        kind: KIND_LABELS[t.kind],
        date: formatDateRu(e.watchedOn),
        rating: e.rating ?? '',
        rewatch: e.isRewatch ? 'да' : 'нет',
        review: e.reviewMd
      })
    }
  }
  styleHeader(wsEntries.getRow(1))
  wsEntries.getColumn('rating').numFmt = '0.0'
  wsEntries.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 6 } }
  zebra(wsEntries)

  // Лист «Хочу посмотреть»
  const wsPlan = wb.addWorksheet('Хочу посмотреть', { views: [{ state: 'frozen', ySplit: 1 }] })
  wsPlan.columns = [
    { header: 'Название', key: 'title', width: 34 },
    { header: 'Оригинальное название', key: 'original', width: 34 },
    { header: 'Тип', key: 'kind', width: 16 },
    { header: 'Год', key: 'year', width: 8 },
    { header: 'Режиссёр', key: 'director', width: 24 },
    { header: 'Жанры', key: 'genres', width: 28 },
    { header: 'Минут', key: 'runtime', width: 9 },
    { header: 'Добавлено', key: 'added', width: 16 }
  ]
  for (const t of bundle.titles.filter((x) => x.watchStatus === 'planned')) {
    wsPlan.addRow({
      title: t.titleLocalized || t.titleOriginal,
      original: t.titleOriginal,
      kind: KIND_LABELS[t.kind],
      year: t.year ?? '',
      director: t.director,
      genres: t.genres.join(', '),
      runtime: t.runtimeMin ?? '',
      added: formatDateRu(t.createdAt.slice(0, 10))
    })
  }
  styleHeader(wsPlan.getRow(1))
  zebra(wsPlan)

  // Лист «Списки»
  const wsLists = wb.addWorksheet('Списки', { views: [{ state: 'frozen', ySplit: 1 }] })
  wsLists.columns = [
    { header: 'Список', key: 'name', width: 28 },
    { header: 'Описание', key: 'description', width: 42 },
    { header: 'Записей', key: 'count', width: 10 },
    { header: 'Фильмы', key: 'items', width: 80 }
  ]
  const byId = new Map(bundle.titles.map((t) => [t.id, t]))
  for (const l of bundle.lists) {
    const names = l.titleIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((t) => `${t!.titleLocalized || t!.titleOriginal}${t!.year ? ` (${t!.year})` : ''}`)
    wsLists.addRow({ name: l.name, description: l.description, count: l.titleIds.length, items: names.join('; ') })
  }
  styleHeader(wsLists.getRow(1))
  zebra(wsLists)

  // Лист «Статистика»
  const range = presetRange('all')
  const stats = getStats(range.from, range.to)
  const wsStats = wb.addWorksheet('Статистика', { views: [{ state: 'frozen', ySplit: 1 }] })
  wsStats.columns = [
    { header: 'Показатель', key: 'k', width: 34 },
    { header: 'Значение', key: 'v', width: 40 }
  ]
  const statRows: [string, string | number][] = [
    ['Всего записей', bundle.titles.length],
    ['Всего просмотров', stats.totals.entries],
    ['Фильмов просмотрено', stats.totals.movies],
    ['Сериалов просмотрено', stats.totals.series],
    ['Эпизодов отмечено', stats.totals.episodes],
    ['Пересмотров', stats.totals.rewatches],
    ['Время просмотра, мин', stats.totals.minutes],
    ['Время просмотра, ч', Math.round((stats.totals.minutes / 60) * 10) / 10],
    ['Средняя оценка', stats.totals.avgRating ?? '—'],
    ['Любимый жанр', stats.records.topGenre ? `${stats.records.topGenre.name} (${stats.records.topGenre.count})` : '—'],
    ['Любимый режиссёр', stats.records.topDirector ? `${stats.records.topDirector.name} (${stats.records.topDirector.count})` : '—'],
    ['Самый активный месяц', stats.records.mostActiveMonth ? stats.records.mostActiveMonth.month : '—'],
    ['Самая длинная серия дней', stats.records.longestStreak ? `${stats.records.longestStreak.days}` : '—'],
    ['Хочу посмотреть (сейчас)', stats.statusCounts.planned],
    ['Смотрю (сейчас)', stats.statusCounts.watching],
    ['Удалено из дневника', stats.statusCounts.deletedTotal],
    ['Экспорт от', formatDateRu(todayISO())]
  ]
  for (const [k, v] of statRows) wsStats.addRow({ k, v })
  styleHeader(wsStats.getRow(1))
  wsStats.getColumn('k').font = { bold: true }
  zebra(wsStats)
  wsStats.getCell('B10').numFmt = '0.0'

  // Лист «Удалённые»
  const wsDeleted = wb.addWorksheet('Удалённые', { views: [{ state: 'frozen', ySplit: 1 }] })
  wsDeleted.columns = [
    { header: 'Название', key: 'title', width: 34 },
    { header: 'Оригинальное название', key: 'original', width: 34 },
    { header: 'Тип', key: 'kind', width: 16 },
    { header: 'Год', key: 'year', width: 8 },
    { header: 'Оценка', key: 'rating', width: 9 },
    { header: 'Статус до удаления', key: 'status', width: 20 },
    { header: 'Дата удаления', key: 'deletedOn', width: 16 }
  ]
  for (const d of bundle.deleted) {
    wsDeleted.addRow({
      title: d.titleLocalized,
      original: d.titleOriginal,
      kind: KIND_LABELS[d.kind],
      year: d.year ?? '',
      rating: d.rating ?? '',
      status: d.statusBefore ? STATUS_LABELS[d.statusBefore] : '',
      deletedOn: formatDateRu(d.deletedOn)
    })
  }
  styleHeader(wsDeleted.getRow(1))
  wsDeleted.getColumn('rating').numFmt = '0.0'
  zebra(wsDeleted)

  const out = await wb.xlsx.writeBuffer()
  return Buffer.from(out as ArrayBuffer)
}

// ── Letterboxd ZIP ────────────────────────────────────────────

function lbStars(rating: number | null): string {
  if (rating == null) return ''
  const v = Math.round((rating / 2) * 2) / 2
  return Number.isInteger(v) ? String(v) : v.toFixed(1)
}

function csvFile(header: string[], rows: (string | number)[][]): Buffer {
  const body = [header.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\n')
  return Buffer.from(`\ufeff${body}\n`, 'utf8')
}

function safeFileName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'list'
  )
}

/** Экспорт в формате выгрузки Letterboxd: ZIP с watched/diary/ratings/reviews/watchlist/deleted/lists. */
export function buildLetterboxdZip(bundle: ExportBundle): Buffer {
  const zip = new AdmZip()
  const watched: (string | number)[][] = []
  const diary: (string | number)[][] = []
  const ratings: (string | number)[][] = []
  const reviews: (string | number)[][] = []
  const watchlist: (string | number)[][] = []
  const deleted: (string | number)[][] = []

  for (const t of bundle.titles) {
    const name = t.titleOriginal || t.titleLocalized
    const year = t.year ?? ''
    const entries = [...t.entries].sort((a, b) => a.watchedOn.localeCompare(b.watchedOn))
    if (entries.length) {
      watched.push([entries[entries.length - 1].watchedOn, name, year, ''])
      for (const e of entries) {
        const tags = t.tags.join(',')
        diary.push([e.watchedOn, name, year, '', lbStars(e.rating), e.isRewatch ? 'Yes' : '', tags, e.watchedOn])
        if (e.rating != null) ratings.push([e.watchedOn, name, year, '', lbStars(e.rating)])
        if (e.reviewMd.trim()) {
          reviews.push([e.watchedOn, name, year, '', lbStars(e.rating), e.isRewatch ? 'Yes' : '', e.reviewMd, tags, e.watchedOn])
        }
      }
    } else if (t.watchStatus === 'planned') {
      watchlist.push([t.createdAt.slice(0, 10), name, year, ''])
    }
  }
  for (const d of bundle.deleted) {
    deleted.push([d.deletedOn, d.titleOriginal || d.titleLocalized, d.year ?? '', '', lbStars(d.rating), '', '', d.deletedOn])
  }

  zip.addFile('watched.csv', csvFile(['Date', 'Name', 'Year', 'Letterboxd URI'], watched))
  zip.addFile('diary.csv', csvFile(['Date', 'Name', 'Year', 'Letterboxd URI', 'Rating', 'Rewatch', 'Tags', 'Watched Date'], diary))
  zip.addFile('ratings.csv', csvFile(['Date', 'Name', 'Year', 'Letterboxd URI', 'Rating'], ratings))
  zip.addFile('reviews.csv', csvFile(['Date', 'Name', 'Year', 'Letterboxd URI', 'Rating', 'Rewatch', 'Review', 'Tags', 'Watched Date'], reviews))
  zip.addFile('watchlist.csv', csvFile(['Date', 'Name', 'Year', 'Letterboxd URI'], watchlist))
  zip.addFile('deleted/diary.csv', csvFile(['Date', 'Name', 'Year', 'Letterboxd URI', 'Rating', 'Rewatch', 'Tags', 'Watched Date'], deleted))

  const byId = new Map(bundle.titles.map((t) => [t.id, t]))
  const usedNames = new Set<string>()
  for (const l of bundle.lists) {
    if (l.kind !== 'custom') continue
    const items = l.titleIds.map((id) => byId.get(id)).filter(Boolean) as ExportTitle[]
    let file = safeFileName(l.name)
    while (usedNames.has(file)) file = `${file}-2`
    usedNames.add(file)
    const lines: string[] = ['Letterboxd list export v7', 'Date,Name,Tags,URL,Description']
    lines.push(`${l.createdAt.slice(0, 10)},${csvEscape(l.name)},,,${csvEscape(l.description)}`)
    lines.push('')
    lines.push('Position,Name,Year,URL,Description')
    items.forEach((t, i) => {
      lines.push(`${i + 1},${csvEscape(t.titleOriginal || t.titleLocalized)},${t.year ?? ''},,`)
    })
    zip.addFile(`lists/${file}.csv`, Buffer.from(`\ufeff${lines.join('\n')}\n`, 'utf8'))
  }
  return zip.toBuffer()
}

// ── Сохранение ────────────────────────────────────────────────

const EXT: Record<ExportFormat, string> = { txt: 'txt', md: 'md', csv: 'csv', json: 'json', xlsx: 'xlsx', letterboxd: 'zip' }
const FORMAT_NAMES: Record<ExportFormat, string> = {
  txt: 'Текст',
  md: 'Markdown',
  csv: 'CSV',
  json: 'JSON (бэкап)',
  xlsx: 'Excel',
  letterboxd: 'Letterboxd (ZIP)'
}

export async function runExport(format: ExportFormat, scope: ExportScope): Promise<ExportResult | null> {
  const bundle = collectBundle(scope)
  const date = todayISO()
  const res = await dialog.showSaveDialog({
    title: `Экспорт в ${FORMAT_NAMES[format]}`,
    defaultPath: join(
      app.getPath('documents'),
      format === 'letterboxd' ? `kinodnevnik-letterboxd-${date}.zip` : `kinodnevnik-${date}.${EXT[format]}`
    ),
    filters: [{ name: FORMAT_NAMES[format], extensions: [EXT[format]] }]
  })
  if (res.canceled || !res.filePath) return null
  let payload: string | Buffer
  switch (format) {
    case 'txt':
      payload = buildTxt(bundle)
      break
    case 'md':
      payload = buildMarkdown(bundle)
      break
    case 'csv':
      payload = buildCsv(bundle)
      break
    case 'json':
      payload = JSON.stringify(bundle, null, 2)
      break
    case 'xlsx':
      payload = await buildXlsxBuffer(bundle)
      break
    case 'letterboxd':
      payload = buildLetterboxdZip(bundle)
      break
  }
  await writeFile(res.filePath, payload)
  return { path: res.filePath, count: bundle.titles.length }
}

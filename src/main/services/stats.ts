import type { Entry, StatsPayload, StatsTitleRef, TitleCard, TitleKind } from '@shared/types'
import { allCards } from '../db/repo/titles'
import { getDb } from '../db'
import { countDeleted, listDeletedInPeriod } from '../db/repo/deleted'
import { addDays, diffDays, endOfMonth, startOfMonth, startOfWeek, todayISO } from '../util/date'

interface WatchedEpisodeRow {
  title_id: string
  watched_on: string
  runtime_min: number | null
}

const SERIES_KINDS: TitleKind[] = ['series', 'miniseries', 'anime']

function isSeries(kind: TitleKind): boolean {
  return SERIES_KINDS.includes(kind)
}

const dayFmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })
const monthFmt = new Intl.DateTimeFormat('ru-RU', { month: 'short' })
const monthYearFmt = new Intl.DateTimeFormat('ru-RU', { month: 'short', year: '2-digit' })

function shortDate(iso: string): string {
  return dayFmt.format(new Date(`${iso}T00:00:00`)).replace('.', '')
}

function emptyBucketKey(date: string, bucket: 'day' | 'week' | 'month'): string {
  if (bucket === 'day') return date
  if (bucket === 'week') return startOfWeek(date)
  return date.slice(0, 7)
}

function bucketLabel(key: string, bucket: 'day' | 'week' | 'month'): string {
  if (bucket === 'day') return shortDate(key)
  if (bucket === 'week') {
    const d = new Date(`${key}T00:00:00`)
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`
  }
  const [y, m] = key.split('-').map(Number)
  return monthYearFmt.format(new Date(y, m - 1, 1)).replace('.', '')
}

function listBuckets(from: string, to: string, bucket: 'day' | 'week' | 'month'): string[] {
  const keys: string[] = []
  if (bucket === 'day') {
    let cur = from
    while (cur <= to) {
      keys.push(cur)
      cur = addDays(cur, 1)
    }
  } else if (bucket === 'week') {
    let cur = startOfWeek(from)
    while (cur <= to) {
      keys.push(cur)
      cur = addDays(cur, 7)
    }
  } else {
    let cur = from.slice(0, 7)
    const end = to.slice(0, 7)
    while (cur <= end) {
      keys.push(cur)
      const [y, m] = cur.split('-').map(Number)
      const next = new Date(y, m, 1)
      cur = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
    }
  }
  return keys
}

export function getStats(from: string, to: string): StatsPayload {
  const cards = allCards()
  const byId = new Map<string, TitleCard>(cards.map((c) => [c.id, c]))
  const db = getDb()
  const allEntries = (db.prepare('SELECT * FROM entries ORDER BY watched_on ASC').all() as Record<string, unknown>[]).map(
    (r) => ({
      id: String(r.id),
      titleId: String(r.title_id),
      watchedOn: String(r.watched_on),
      rating: r.rating == null ? null : Number(r.rating),
      isRewatch: Number(r.is_rewatch) === 1
    })
  ) as Pick<Entry, 'id' | 'titleId' | 'watchedOn' | 'rating' | 'isRewatch'>[]
  const watchedEpisodes = db
    .prepare(
      `SELECT s.title_id AS title_id, ep.watched_on AS watched_on, ep.runtime_min AS runtime_min
       FROM episodes ep JOIN seasons s ON s.id = ep.season_id
       WHERE ep.watched = 1 AND ep.watched_on IS NOT NULL`
    )
    .all() as unknown as WatchedEpisodeRow[]

  // минуты сериалов по дням: titleId -> date -> { count, minutes }
  const epByTitleDate = new Map<string, Map<string, { count: number; minutes: number }>>()
  for (const ep of watchedEpisodes) {
    const card = byId.get(ep.title_id)
    if (!card) continue
    const perMinute = ep.runtime_min ?? card.runtimeMin ?? 45
    let m = epByTitleDate.get(ep.title_id)
    if (!m) {
      m = new Map()
      epByTitleDate.set(ep.title_id, m)
    }
    const cur = m.get(ep.watched_on) ?? { count: 0, minutes: 0 }
    cur.count += 1
    cur.minutes += perMinute
    m.set(ep.watched_on, cur)
  }

  function entryMinutes(e: { titleId: string; watchedOn: string }): number {
    const card = byId.get(e.titleId)
    if (!card) return 0
    if (isSeries(card.kind)) {
      const ep = epByTitleDate.get(e.titleId)?.get(e.watchedOn)
      if (ep) return ep.minutes
      return card.runtimeMin ?? 0
    }
    return card.runtimeMin ?? 0
  }

  function aggregate(a: string, b: string) {
    const entries = allEntries.filter((e) => e.watchedOn >= a && e.watchedOn <= b)
    const titleIds = new Set(entries.map((e) => e.titleId))
    let minutes = 0
    const coveredSeriesDates = new Set<string>()
    for (const e of entries) {
      minutes += entryMinutes(e)
      if (isSeries(byId.get(e.titleId)?.kind ?? 'movie')) coveredSeriesDates.add(`${e.titleId}|${e.watchedOn}`)
    }
    let episodes = 0
    for (const [titleId, m] of epByTitleDate) {
      const card = byId.get(titleId)
      if (!card || !isSeries(card.kind)) continue
      for (const [date, v] of m) {
        if (date < a || date > b) continue
        episodes += v.count
        if (!coveredSeriesDates.has(`${titleId}|${date}`)) minutes += v.minutes
      }
    }
    const rated = entries.filter((e) => e.rating != null)
    const avgRating = rated.length
      ? Math.round((rated.reduce((s, e) => s + (e.rating ?? 0), 0) / rated.length) * 100) / 100
      : null
    let movies = 0
    let series = 0
    for (const id of titleIds) {
      const card = byId.get(id)
      if (!card) continue
      if (isSeries(card.kind)) series += 1
      else movies += 1
    }
    return {
      entries,
      titleIds,
      minutes,
      episodes,
      avgRating,
      ratedCount: rated.length,
      movies,
      series,
      rewatches: entries.filter((e) => e.isRewatch).length
    }
  }

  const days = diffDays(from, to) + 1
  const prevTo = addDays(from, -1)
  const prevFrom = addDays(prevTo, -(days - 1))
  const cur = aggregate(from, to)
  const prev = aggregate(prevFrom, prevTo)

  const bucket: 'day' | 'week' | 'month' = days <= 31 ? 'day' : days <= 120 ? 'week' : 'month'
  const keys = listBuckets(from, to, bucket)
  const activityMap = new Map<string, { count: number; minutes: number }>(keys.map((k) => [k, { count: 0, minutes: 0 }]))
  for (const e of cur.entries) {
    const key = emptyBucketKey(e.watchedOn, bucket)
    const slot = activityMap.get(key)
    if (slot) {
      slot.count += 1
      slot.minutes += entryMinutes(e)
    }
  }
  const activity = keys.map((key) => ({
    key,
    label: bucketLabel(key, bucket),
    count: activityMap.get(key)?.count ?? 0,
    minutes: activityMap.get(key)?.minutes ?? 0
  }))

  // heatmap: 53 недели, заканчивая сегодняшним днём
  const today = todayISO()
  const heatStart = addDays(today, -370)
  const heatCounts = new Map<string, number>()
  for (const e of allEntries) {
    if (e.watchedOn >= heatStart && e.watchedOn <= today) {
      heatCounts.set(e.watchedOn, (heatCounts.get(e.watchedOn) ?? 0) + 1)
    }
  }
  const heatmap: { date: string; count: number }[] = []
  for (let i = 0; i <= 370; i++) {
    const date = addDays(heatStart, i)
    heatmap.push({ date, count: heatCounts.get(date) ?? 0 })
  }

  // распределения
  const genreMap = new Map<string, number>()
  const directorMap = new Map<string, { count: number; sum: number; rated: number }>()
  const actorMap = new Map<string, number>()
  const decadeMap = new Map<string, number>()
  const countryMap = new Map<string, number>()
  const kindMap = new Map<TitleKind, number>()
  const ratingBuckets = new Map<number, number>()

  for (const e of cur.entries) {
    const card = byId.get(e.titleId)
    if (!card) continue
    kindMap.set(card.kind, (kindMap.get(card.kind) ?? 0) + 1)
    for (const g of card.genres) genreMap.set(g, (genreMap.get(g) ?? 0) + 1)
    for (const a of card.cast.slice(0, 5)) actorMap.set(a, (actorMap.get(a) ?? 0) + 1)
    if (card.director) {
      for (const d of card.director.split(',').map((s) => s.trim()).filter(Boolean)) {
        const curD = directorMap.get(d) ?? { count: 0, sum: 0, rated: 0 }
        curD.count += 1
        if (e.rating != null) {
          curD.sum += e.rating
          curD.rated += 1
        }
        directorMap.set(d, curD)
      }
    }
    if (card.year) {
      const dec = `${Math.floor(card.year / 10) * 10}-е`
      decadeMap.set(dec, (decadeMap.get(dec) ?? 0) + 1)
    }
    for (const c of card.countries) countryMap.set(c, (countryMap.get(c) ?? 0) + 1)
    if (e.rating != null) {
      const b = Math.round(e.rating * 2) / 2
      ratingBuckets.set(b, (ratingBuckets.get(b) ?? 0) + 1)
    }
  }

  const topMap = (m: Map<string, number>, limit: number) =>
    [...m.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'))
      .slice(0, limit)

  const ratings = Array.from({ length: 19 }, (_, i) => {
    const value = 1 + i * 0.5
    return { bucket: Number.isInteger(value) ? String(value) : value.toFixed(1), count: ratingBuckets.get(value) ?? 0 }
  })

  const ratedEntries = cur.entries
    .filter((e) => e.rating != null && byId.has(e.titleId))
    .map((e) => ({
      id: e.titleId,
      title: byId.get(e.titleId)!.titleLocalized || byId.get(e.titleId)!.titleOriginal,
      posterPath: byId.get(e.titleId)!.posterPath,
      accentColor: byId.get(e.titleId)!.accentColor,
      rating: e.rating,
      watchedOn: e.watchedOn,
      kind: byId.get(e.titleId)!.kind
    }))
  const best: StatsTitleRef[] = [...ratedEntries].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 5)
  const worst: StatsTitleRef[] = [...ratedEntries].sort((a, b) => (a.rating ?? 0) - (b.rating ?? 0)).slice(0, 5)

  // рекорды за всё время
  const dates = [...new Set(allEntries.map((e) => e.watchedOn))].sort()
  let longestStreak: { days: number; from: string; to: string } | null = null
  let runStart = ''
  let prevDate = ''
  let run = 0
  for (const d of dates) {
    if (prevDate && diffDays(prevDate, d) === 1) run += 1
    else {
      run = 1
      runStart = d
    }
    prevDate = d
    if (!longestStreak || run > longestStreak.days) longestStreak = { days: run, from: runStart, to: d }
  }
  const monthCounts = new Map<string, number>()
  const allGenre = new Map<string, number>()
  const allDirector = new Map<string, number>()
  for (const e of allEntries) {
    const m = e.watchedOn.slice(0, 7)
    monthCounts.set(m, (monthCounts.get(m) ?? 0) + 1)
    const card = byId.get(e.titleId)
    if (!card) continue
    for (const g of card.genres) allGenre.set(g, (allGenre.get(g) ?? 0) + 1)
    if (card.director) {
      for (const d of card.director.split(',').map((s) => s.trim()).filter(Boolean)) {
        allDirector.set(d, (allDirector.get(d) ?? 0) + 1)
      }
    }
  }
  const mostActiveMonth = [...monthCounts.entries()]
    .map(([month, count]) => ({ month, count }))
    .sort((a, b) => b.count - a.count || b.month.localeCompare(a.month))[0] ?? null
  const topGenreAll = topMap(allGenre, 1)[0] ?? null
  const topDirectorAll = topMap(allDirector, 1)[0] ?? null

  // срез по статусам и журнал удалённых
  const statusTotals = { completed: 0, watching: 0, planned: 0, postponed: 0, dropped: 0 }
  for (const c of cards) statusTotals[c.watchStatus] += 1
  const deletedInPeriod = listDeletedInPeriod(from, to)
  const plannedAddedInPeriod = cards.filter((c) => {
    if (c.watchStatus !== 'planned') return false
    const day = c.createdAt.slice(0, 10)
    return day >= from && day <= to
  }).length

  return {
    period: { from, to },
    prevPeriod: { from: prevFrom, to: prevTo },
    totals: {
      entries: cur.entries.length,
      titles: cur.titleIds.size,
      movies: cur.movies,
      series: cur.series,
      minutes: cur.minutes,
      episodes: cur.episodes,
      rewatches: cur.rewatches,
      avgRating: cur.avgRating,
      ratedCount: cur.ratedCount
    },
    prevTotals: {
      entries: prev.entries.length,
      titles: prev.titleIds.size,
      minutes: prev.minutes,
      avgRating: prev.avgRating
    },
    bucket,
    activity,
    heatmap,
    genres: topMap(genreMap, 10),
    directors: [...directorMap.entries()]
      .map(([name, v]) => ({ name, count: v.count, avgRating: v.rated ? Math.round((v.sum / v.rated) * 10) / 10 : null }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'))
      .slice(0, 8),
    actors: topMap(actorMap, 8),
    decades: [...decadeMap.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru')),
    countries: topMap(countryMap, 8),
    ratings,
    kinds: (['movie', 'series', 'miniseries', 'anime', 'documentary'] as TitleKind[])
      .map((kind) => ({ kind, count: kindMap.get(kind) ?? 0 }))
      .filter((k) => k.count > 0),
    best,
    worst,
    records: {
      longestStreak,
      mostActiveMonth,
      topGenre: topGenreAll,
      topDirector: topDirectorAll
    },
    statusCounts: {
      ...statusTotals,
      deletedTotal: countDeleted(),
      deletedInPeriod: deletedInPeriod.length,
      plannedAddedInPeriod
    },
    deletedInPeriod
  }
}

/** Диапазон по пресету: week / month / year / all. */
export function presetRange(preset: string): { from: string; to: string } {
  const today = todayISO()
  switch (preset) {
    case 'week': {
      const from = addDays(today, -6)
      return { from, to: today }
    }
    case 'month': {
      return { from: startOfMonth(today), to: endOfMonth(today) }
    }
    case 'year': {
      const y = today.slice(0, 4)
      return { from: `${y}-01-01`, to: `${y}-12-31` }
    }
    default: {
      const row = getDb().prepare('SELECT MIN(watched_on) AS m FROM entries').get() as { m: string | null }
      return { from: row?.m ?? today, to: today }
    }
  }
}

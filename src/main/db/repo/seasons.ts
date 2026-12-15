import { randomUUID } from 'node:crypto'
import { getDb } from '../index'
import { getSeasons, getTitle, replaceEpisodesForSeason, setStatus } from './titles'
import type { ExternalSeason, Season, WatchStatus } from '@shared/types'
import { todayISO } from '../../util/date'

function ensureEpisodes(seasonId: string, count: number): void {
  const db = getDb()
  const row = db.prepare('SELECT COUNT(*) AS c FROM episodes WHERE season_id = ?').get(seasonId) as { c: number }
  const insert = db.prepare(
    'INSERT OR IGNORE INTO episodes (id, season_id, episode_number, name, runtime_min, watched, watched_on) VALUES (?,?,?,?,NULL,0,NULL)'
  )
  for (let i = (row?.c ?? 0) + 1; i <= count; i++) insert.run(randomUUID(), seasonId, i, '')
}

/** Создаёт сезоны и пустые эпизоды по данным из сети (или из totalSeasons/totalEpisodes). */
export function ensureSeasons(titleId: string, seasons: ExternalSeason[]): Season[] {
  const db = getDb()
  for (const s of seasons) {
    if (s.seasonNumber < 0) continue
    const existing = db
      .prepare('SELECT id, episode_count FROM seasons WHERE title_id = ? AND season_number = ?')
      .get(titleId, s.seasonNumber) as { id: string; episode_count: number } | undefined
    if (existing) {
      if (s.name && s.episodeCount > existing.episode_count) {
        db.prepare('UPDATE seasons SET name = ?, episode_count = ? WHERE id = ?').run(s.name, s.episodeCount, existing.id)
        ensureEpisodes(existing.id, s.episodeCount)
      }
      continue
    }
    const id = randomUUID()
    db.prepare('INSERT INTO seasons (id, title_id, season_number, name, episode_count) VALUES (?,?,?,?,?)').run(
      id,
      titleId,
      s.seasonNumber,
      s.name || `Сезон ${s.seasonNumber}`,
      s.episodeCount
    )
    ensureEpisodes(id, s.episodeCount)
  }
  return getSeasons(titleId)
}

/** Заполняет названия и длительность эпизодов сезона, сохраняя отметки о просмотре. */
export function applySeasonEpisodes(
  seasonId: string,
  episodes: { episodeNumber: number; name: string; runtimeMin: number | null }[]
): void {
  if (!episodes.length) return
  replaceEpisodesForSeason(seasonId, episodes)
}

export function toggleEpisode(seasonId: string, episodeNumber: number, watched: boolean): Season[] {
  const db = getDb()
  const season = db.prepare('SELECT id, title_id FROM seasons WHERE id = ?').get(seasonId) as
    | { id: string; title_id: string }
    | undefined
  if (!season) throw new Error('Сезон не найден')
  db.prepare('UPDATE episodes SET watched = ?, watched_on = ? WHERE season_id = ? AND episode_number = ?').run(
    watched ? 1 : 0,
    watched ? todayISO() : null,
    seasonId,
    episodeNumber
  )
  recomputeStatusFromEpisodes(season.title_id)
  return getSeasons(season.title_id)
}

export function toggleSeason(seasonId: string, watched: boolean): Season[] {
  const db = getDb()
  const season = db.prepare('SELECT id, title_id FROM seasons WHERE id = ?').get(seasonId) as
    | { id: string; title_id: string }
    | undefined
  if (!season) throw new Error('Сезон не найден')
  db.prepare('UPDATE episodes SET watched = ?, watched_on = ? WHERE season_id = ?').run(
    watched ? 1 : 0,
    watched ? todayISO() : null,
    seasonId
  )
  recomputeStatusFromEpisodes(season.title_id)
  return getSeasons(season.title_id)
}

function recomputeStatusFromEpisodes(titleId: string): void {
  const db = getDb()
  const row = db
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN ep.watched = 1 THEN 1 ELSE 0 END) AS watched
       FROM episodes ep JOIN seasons s ON s.id = ep.season_id WHERE s.title_id = ?`
    )
    .get(titleId) as { total: number; watched: number | null }
  const title = getTitle(titleId)
  if (!title || !row || row.total === 0) return
  const watched = row.watched ?? 0
  const current = title.watchStatus
  let next: WatchStatus | null = null
  if (watched === row.total) next = 'completed'
  else if (watched > 0) {
    if (current === 'planned' || current === 'completed') next = 'watching'
  } else if (current === 'watching') next = 'planned'
  if (next && next !== current) setStatus(titleId, next)
}

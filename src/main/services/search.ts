import type {
  ExternalDetails,
  ExternalSource,
  RefreshResult,
  SearchResponse,
  SearchResult,
  Season,
  TestKeyResult,
  TitleInput
} from '@shared/types'
import { getSettings } from '../db/repo/settings'
import { getDetail, getSeasons, getTitle, updateTitle } from '../db/repo/titles'
import { applySeasonEpisodes, ensureSeasons } from '../db/repo/seasons'
import * as tmdb from './tmdb'
import * as omdb from './omdb'
import { OfflineError } from './tmdb'
import { accentFromPoster, cacheImageFromUrl, deletePosterFile } from './posters'

function isOffline(err: unknown): boolean {
  if (err instanceof OfflineError) return true
  const msg = err instanceof Error ? err.message : String(err)
  return /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timeout|aborted/i.test(msg)
}

export async function searchTitles(query: string): Promise<SearchResponse> {
  const q = query.trim()
  if (q.length < 2) return { ok: true, results: [] }
  const settings = getSettings()
  const hasTmdb = !!settings.tmdbKey
  const hasOmdb = !!settings.omdbKey
  if (!hasTmdb && !hasOmdb) {
    return {
      ok: false,
      results: [],
      error: 'no_key',
      message: 'Добавьте ключ TMDB или OMDb в настройках, чтобы искать в сети'
    }
  }
  const order: ExternalSource[] =
    settings.preferredSource === 'omdb' ? ['omdb', 'tmdb'] : ['tmdb', 'omdb']
  let lastError: unknown = null
  let anyOk = false
  for (const source of order) {
    if (source === 'tmdb' && !hasTmdb) continue
    if (source === 'omdb' && !hasOmdb) continue
    try {
      const results =
        source === 'tmdb'
          ? await tmdb.tmdbSearch(q, settings.tmdbKey)
          : await omdb.omdbSearch(q, settings.omdbKey)
      anyOk = true
      if (results.length) return { ok: true, results }
    } catch (err) {
      lastError = err
    }
  }
  if (anyOk) return { ok: true, results: [] }
  if (lastError && isOffline(lastError)) {
    return {
      ok: false,
      results: [],
      error: 'offline',
      message: 'Нет соединения с сетью — заполните данные вручную'
    }
  }
  return {
    ok: false,
    results: [],
    error: 'api',
    message: lastError instanceof Error ? lastError.message : 'Не удалось получить данные из сети'
  }
}

export async function fetchExternal(result: SearchResult): Promise<ExternalDetails> {
  const settings = getSettings()
  const details =
    result.source === 'tmdb'
      ? await tmdb.tmdbDetails(result.externalId, settings.tmdbKey)
      : await omdb.omdbDetails(
          { imdbId: result.imdbId, title: result.title, year: result.year },
          settings.omdbKey
        )
  const prefix = details.tmdbId ? `tmdb-${details.tmdbId}` : `imdb-${details.imdbId ?? 'x'}`
  const poster = await cacheImageFromUrl(details.posterUrl, prefix)
  const backdrop = await cacheImageFromUrl(details.backdropUrl, `${prefix}-backdrop`)
  return {
    ...details,
    posterPath: poster,
    backdropLocal: backdrop,
    accentColor: accentFromPoster(poster)
  }
}

export function detailsToInput(details: ExternalDetails): TitleInput {
  return {
    tmdbId: details.tmdbId,
    imdbId: details.imdbId,
    kind: details.kind,
    titleOriginal: details.titleOriginal,
    titleLocalized: details.titleLocalized,
    year: details.year,
    runtimeMin: details.runtimeMin,
    countries: details.countries,
    overview: details.overview,
    director: details.director,
    cast: details.cast,
    genres: details.genres,
    posterPath: details.posterPath,
    backdropPath: details.backdropLocal,
    accentColor: details.accentColor,
    tmdbRating: details.tmdbRating,
    imdbRating: details.imdbRating,
    totalSeasons: details.totalSeasons,
    totalEpisodes: details.totalEpisodes
  }
}

export async function refreshTitle(id: string): Promise<RefreshResult> {
  const title = getTitle(id)
  if (!title) throw new Error('Запись не найдена')
  const settings = getSettings()
  const isTv = ['series', 'miniseries', 'anime'].includes(title.kind)
  const canTmdb = !!settings.tmdbKey && title.tmdbId != null
  const canOmdb = !!settings.omdbKey && !!title.imdbId
  if (!canTmdb && !canOmdb) {
    return {
      title: getDetail(id)!,
      posterUpdated: false,
      offline: false,
      message: 'Для обновления нужен API-ключ и ссылка на TMDB или IMDb'
    }
  }
  try {
    const details = canTmdb
      ? await tmdb.tmdbDetails(`${isTv ? 'tv' : 'movie'}:${title.tmdbId}`, settings.tmdbKey)
      : await omdb.omdbDetails({ imdbId: title.imdbId }, settings.omdbKey)
    const prefix = details.tmdbId ? `tmdb-${details.tmdbId}` : `imdb-${details.imdbId ?? 'x'}`
    const newPoster = await cacheImageFromUrl(details.posterUrl, prefix)
    const newBackdrop = await cacheImageFromUrl(details.backdropUrl, `${prefix}-backdrop`)
    let posterPath = title.posterPath
    let accentColor = title.accentColor
    let posterUpdated = false
    if (newPoster && newPoster !== title.posterPath) {
      const old = title.posterPath
      posterPath = newPoster
      accentColor = accentFromPoster(newPoster) ?? accentColor
      posterUpdated = true
      if (old && (old.startsWith('tmdb-') || old.startsWith('imdb-'))) deletePosterFile(old)
    }
    const updated = updateTitle(id, {
      ...detailsToInput(details),
      posterPath,
      accentColor,
      backdropPath: newBackdrop ?? title.backdropPath,
      // пользовательские поля не перетираем
      tags: title.tags,
      mood: title.mood,
      watchStatus: title.watchStatus
    })
    if (details.seasons.length) ensureSeasons(id, details.seasons)
    return { title: updated, posterUpdated, offline: false }
  } catch (err) {
    if (isOffline(err)) {
      return {
        title: getDetail(id)!,
        posterUpdated: false,
        offline: true,
        message: 'Нет соединения — запись оставлена без изменений'
      }
    }
    throw err
  }
}

/** Подтягивает список сезонов и названия эпизодов из TMDB, сохраняя отметки о просмотре. */
export async function syncSeasons(titleId: string): Promise<{ ok: boolean; message?: string; seasons?: Season[] }> {
  const title = getTitle(titleId)
  if (!title) return { ok: false, message: 'Запись не найдена' }
  const settings = getSettings()
  if (!settings.tmdbKey || title.tmdbId == null) {
    return { ok: false, message: 'Нужен ключ TMDB и привязка к TMDB, чтобы загрузить сезоны' }
  }
  try {
    const details = await tmdb.tmdbDetails(`tv:${title.tmdbId}`, settings.tmdbKey)
    if (!details.seasons.length) return { ok: false, message: 'В TMDB нет данных о сезонах' }
    ensureSeasons(titleId, details.seasons)
    const seasons = getSeasons(titleId)
    for (const s of seasons) {
      try {
        const eps = await tmdb.tmdbSeasonEpisodes(title.tmdbId, s.seasonNumber, settings.tmdbKey)
        applySeasonEpisodes(s.id, eps)
      } catch (err) {
        if (isOffline(err)) throw err
        // один сезон не загрузился — остальные всё равно обновим
      }
    }
    return { ok: true, seasons: getSeasons(titleId) }
  } catch (err) {
    if (isOffline(err)) return { ok: false, message: 'Нет соединения — сезоны не обновлены' }
    return { ok: false, message: err instanceof Error ? err.message : 'Не удалось загрузить сезоны' }
  }
}

export async function testKey(source: ExternalSource): Promise<TestKeyResult> {
  const settings = getSettings()
  return source === 'tmdb' ? tmdb.tmdbTest(settings.tmdbKey) : omdb.omdbTest(settings.omdbKey)
}

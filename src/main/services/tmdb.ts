import { net } from 'electron'
import type {
  ExternalDetails,
  ExternalSeason,
  SearchResult,
  TestKeyResult,
  TitleKind
} from '@shared/types'

const API = 'https://api.themoviedb.org/3'
const IMG = 'https://image.tmdb.org/t/p'

export class OfflineError extends Error {}

interface TmdbParams {
  [key: string]: string | number | undefined
}

function isV4Token(key: string): boolean {
  return key.startsWith('eyJ')
}

function buildUrl(path: string, key: string, params: TmdbParams = {}): string {
  const url = new URL(API + path)
  if (!isV4Token(key)) url.searchParams.set('api_key', key)
  url.searchParams.set('language', 'ru-RU')
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v))
  }
  return url.toString()
}

async function tmdbGet<T>(path: string, key: string, params: TmdbParams = {}): Promise<T> {
  if (!key) throw new Error('Ключ TMDB не задан')
  let res: Response
  try {
    res = await net.fetch(buildUrl(path, key, params), {
      headers: {
        Accept: 'application/json',
        ...(isV4Token(key) ? { Authorization: `Bearer ${key}` } : {})
      },
      signal: AbortSignal.timeout(10000)
    })
  } catch {
    throw new OfflineError('Нет соединения с TMDB')
  }
  if (res.status === 401) throw new Error('TMDB отклонил ключ (401)')
  if (!res.ok) throw new Error(`TMDB ответил ошибкой ${res.status}`)
  return (await res.json()) as T
}

function ruCountryName(code: string): string {
  try {
    return new Intl.DisplayNames(['ru'], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

function yearOf(date: string | undefined | null): number | null {
  if (!date) return null
  const y = Number(date.slice(0, 4))
  return Number.isFinite(y) && y > 1880 ? y : null
}

function kindFromGenres(genreIds: number[], originalLanguage: string | undefined, tvType?: string): TitleKind {
  if (genreIds.includes(99)) return 'documentary'
  if (tvType === 'Miniseries') return 'miniseries'
  if (genreIds.includes(16) && originalLanguage === 'ja') return 'anime'
  if (tvType === 'Documentary') return 'documentary'
  return tvType ? 'series' : 'movie'
}

interface TmdbSearchItem {
  id: number
  media_type?: string
  title?: string
  name?: string
  original_title?: string
  original_name?: string
  release_date?: string
  first_air_date?: string
  poster_path?: string | null
  overview?: string
  genre_ids?: number[]
  original_language?: string
}

interface TmdbSearchResponse {
  results?: TmdbSearchItem[]
}

export async function tmdbSearch(query: string, key: string): Promise<SearchResult[]> {
  const data = await tmdbGet<TmdbSearchResponse>('/search/multi', key, {
    query,
    include_adult: 'false',
    page: 1
  })
  const items = (data.results ?? []).filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
  return items.slice(0, 12).map((r) => {
    const isTv = r.media_type === 'tv'
    return {
      source: 'tmdb' as const,
      externalId: `${r.media_type}:${r.id}`,
      tmdbId: r.id,
      imdbId: null,
      title: (isTv ? r.name : r.title) ?? '',
      originalTitle: (isTv ? r.original_name : r.original_title) ?? '',
      year: yearOf(isTv ? r.first_air_date : r.release_date),
      kind: kindFromGenres(r.genre_ids ?? [], r.original_language, isTv ? 'tv' : undefined) as TitleKind,
      posterUrl: r.poster_path ? `${IMG}/w342${r.poster_path}` : null,
      overview: r.overview ?? ''
    }
  })
}

interface TmdbDetailsResponse {
  id: number
  title?: string
  name?: string
  original_title?: string
  original_name?: string
  release_date?: string
  first_air_date?: string
  runtime?: number | null
  episode_run_time?: number[]
  overview?: string
  poster_path?: string | null
  backdrop_path?: string | null
  vote_average?: number
  genres?: { id: number; name: string }[]
  production_countries?: { name: string }[]
  origin_country?: string[]
  created_by?: { name: string }[]
  type?: string
  number_of_seasons?: number
  number_of_episodes?: number
  seasons?: { season_number: number; name: string; episode_count: number }[]
  imdb_id?: string | null
  external_ids?: { imdb_id?: string | null }
  credits?: {
    cast?: { name: string; order?: number }[]
    crew?: { name: string; job?: string }[]
  }
}

export async function tmdbDetails(externalId: string, key: string): Promise<ExternalDetails> {
  const [mediaTypeRaw, idRaw] = externalId.includes(':') ? externalId.split(':') : ['movie', externalId]
  const mediaType = mediaTypeRaw === 'tv' ? 'tv' : 'movie'
  const id = idRaw
  const d = await tmdbGet<TmdbDetailsResponse>(`/${mediaType}/${id}`, key, {
    append_to_response: 'credits,external_ids'
  })
  const isTv = mediaType === 'tv'
  const genreIds = (d.genres ?? []).map((g) => g.id)
  const localized = (isTv ? d.name : d.title) ?? ''
  const original = (isTv ? d.original_name : d.original_title) ?? localized
  const countries = d.production_countries?.length
    ? d.production_countries.map((c) => c.name)
    : (d.origin_country ?? []).map(ruCountryName)
  const directors = isTv
    ? (d.created_by ?? []).map((c) => c.name)
    : (d.credits?.crew ?? []).filter((c) => c.job === 'Director').map((c) => c.name)
  const cast = [...(d.credits?.cast ?? [])]
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
    .slice(0, 10)
    .map((c) => c.name)
  const seasons: ExternalSeason[] = isTv
    ? (d.seasons ?? [])
        .filter((s) => s.season_number > 0)
        .map((s) => ({ seasonNumber: s.season_number, name: s.name, episodeCount: s.episode_count }))
    : []
  const runtime = isTv ? (d.episode_run_time?.[0] ?? 45) : (d.runtime ?? null)
  return {
    source: 'tmdb',
    externalId,
    tmdbId: d.id,
    imdbId: d.external_ids?.imdb_id ?? d.imdb_id ?? null,
    kind: kindFromGenres(genreIds, undefined, isTv ? (d.type ?? 'tv') : undefined),
    titleOriginal: original,
    titleLocalized: localized || original,
    year: yearOf(isTv ? d.first_air_date : d.release_date),
    runtimeMin: runtime && runtime > 0 ? runtime : null,
    countries,
    overview: d.overview ?? '',
    director: [...new Set(directors)].slice(0, 2).join(', '),
    cast,
    genres: (d.genres ?? []).map((g) => g.name),
    posterUrl: d.poster_path ? `${IMG}/w500${d.poster_path}` : null,
    backdropUrl: d.backdrop_path ? `${IMG}/w1280${d.backdrop_path}` : null,
    tmdbRating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null,
    imdbRating: null,
    totalSeasons: isTv ? (d.number_of_seasons ?? seasons.length) : null,
    totalEpisodes: isTv ? (d.number_of_episodes ?? null) : null,
    seasons,
    posterPath: null,
    backdropLocal: null,
    accentColor: null
  }
}

interface TmdbSeasonResponse {
  episodes?: { episode_number: number; name?: string; runtime?: number | null }[]
}

export async function tmdbSeasonEpisodes(
  tvId: number,
  seasonNumber: number,
  key: string
): Promise<{ episodeNumber: number; name: string; runtimeMin: number | null }[]> {
  const data = await tmdbGet<TmdbSeasonResponse>(`/tv/${tvId}/season/${seasonNumber}`, key)
  return (data.episodes ?? []).map((e) => ({
    episodeNumber: e.episode_number,
    name: e.name ?? '',
    runtimeMin: e.runtime ?? null
  }))
}

export async function tmdbTest(key: string): Promise<TestKeyResult> {
  try {
    await tmdbGet('/configuration', key)
    return { ok: true, message: 'TMDB: ключ работает' }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Ошибка TMDB' }
  }
}

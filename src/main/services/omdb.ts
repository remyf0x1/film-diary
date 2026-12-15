import { net } from 'electron'
import type { ExternalDetails, SearchResult, TestKeyResult, TitleKind } from '@shared/types'
import { OfflineError } from './tmdb'

const API = 'https://www.omdbapi.com/'

async function omdbGet<T>(params: Record<string, string | undefined>, key: string): Promise<T> {
  if (!key) throw new Error('Ключ OMDb не задан')
  const url = new URL(API)
  url.searchParams.set('apikey', key)
  url.searchParams.set('r', 'json')
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v)
  let res: Response
  try {
    res = await net.fetch(url.toString(), { signal: AbortSignal.timeout(10000) })
  } catch {
    throw new OfflineError('Нет соединения с OMDb')
  }
  if (res.status === 401) throw new Error('OMDb отклонил ключ (401)')
  if (!res.ok) throw new Error(`OMDb ответил ошибкой ${res.status}`)
  return (await res.json()) as T
}

function parseYear(v: string | undefined): number | null {
  if (!v) return null
  const m = /\d{4}/.exec(v)
  return m ? Number(m[0]) : null
}

function parseRuntime(v: string | undefined): number | null {
  if (!v) return null
  const m = /(\d+)/.exec(v)
  return m ? Number(m[1]) : null
}

function parseFloatOrNull(v: string | undefined): number | null {
  if (!v || v === 'N/A') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function splitList(v: string | undefined): string[] {
  if (!v || v === 'N/A') return []
  return v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function clean(v: string | undefined): string {
  return !v || v === 'N/A' ? '' : v
}

interface OmdbSearchItem {
  Title: string
  Year: string
  imdbID: string
  Type: string
  Poster: string
}

interface OmdbSearchResponse {
  Response: string
  Search?: OmdbSearchItem[]
  Error?: string
}

export async function omdbSearch(query: string, key: string): Promise<SearchResult[]> {
  const data = await omdbGet<OmdbSearchResponse>({ s: query, type: undefined }, key)
  if (data.Response !== 'True' || !data.Search) return []
  return data.Search.slice(0, 12).map((r) => ({
    source: 'omdb' as const,
    externalId: r.imdbID,
    tmdbId: null,
    imdbId: r.imdbID,
    title: r.Title,
    originalTitle: r.Title,
    year: parseYear(r.Year),
    kind: (r.Type === 'series' ? 'series' : 'movie') as TitleKind,
    posterUrl: r.Poster && r.Poster !== 'N/A' ? r.Poster : null,
    overview: ''
  }))
}

interface OmdbDetailsResponse {
  Response: string
  Error?: string
  Title?: string
  Year?: string
  Runtime?: string
  Genre?: string
  Director?: string
  Actors?: string
  Plot?: string
  Country?: string
  Poster?: string
  imdbRating?: string
  imdbID?: string
  Type?: string
  totalSeasons?: string
}

export async function omdbDetails(
  by: { imdbId?: string | null; title?: string; year?: number | null },
  key: string
): Promise<ExternalDetails> {
  const params: Record<string, string | undefined> = { plot: 'full' }
  if (by.imdbId) params.i = by.imdbId
  else {
    params.t = by.title
    params.y = by.year ? String(by.year) : undefined
  }
  const d = await omdbGet<OmdbDetailsResponse>(params, key)
  if (d.Response !== 'True') throw new Error(d.Error || 'OMDb не нашёл запись')
  const genres = splitList(d.Genre)
  const isSeries = d.Type === 'series'
  let kind: TitleKind = isSeries ? 'series' : 'movie'
  if (genres.some((g) => /documentary|документальн/i.test(g))) kind = 'documentary'
  const totalSeasons = isSeries ? parseRuntime(d.totalSeasons) : null
  return {
    source: 'omdb',
    externalId: d.imdbID ?? by.imdbId ?? '',
    tmdbId: null,
    imdbId: d.imdbID ?? null,
    kind,
    titleOriginal: d.Title ?? '',
    titleLocalized: d.Title ?? '',
    year: parseYear(d.Year),
    runtimeMin: parseRuntime(d.Runtime),
    countries: splitList(d.Country),
    overview: clean(d.Plot),
    director: clean(d.Director),
    cast: splitList(d.Actors).slice(0, 10),
    genres,
    posterUrl: d.Poster && d.Poster !== 'N/A' ? d.Poster : null,
    backdropUrl: null,
    tmdbRating: null,
    imdbRating: parseFloatOrNull(d.imdbRating),
    totalSeasons,
    totalEpisodes: null,
    seasons: [],
    posterPath: null,
    backdropLocal: null,
    accentColor: null
  }
}

export async function omdbTest(key: string): Promise<TestKeyResult> {
  try {
    const data = await omdbGet<OmdbSearchResponse>({ s: 'matrix' }, key)
    if (data.Response === 'True') return { ok: true, message: 'OMDb: ключ работает' }
    return { ok: false, message: data.Error || 'OMDb не вернул результатов' }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Ошибка OMDb' }
  }
}

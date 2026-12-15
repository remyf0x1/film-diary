import type { Entry, ListSummary, Season, Episode, Title, TitleCard, TitleKind, WatchStatus } from '@shared/types'

type Row = Record<string, unknown>

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : v == null ? fallback : String(v)
}

function num(v: unknown): number | null {
  if (v == null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function parseArray(v: unknown): string[] {
  if (typeof v !== 'string' || !v) return []
  try {
    const parsed = JSON.parse(v)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function rowToTitle(row: Row): Title {
  return {
    id: str(row.id),
    tmdbId: num(row.tmdb_id),
    imdbId: (row.imdb_id as string | null) ?? null,
    kind: str(row.kind, 'movie') as TitleKind,
    titleOriginal: str(row.title_original),
    titleLocalized: str(row.title_localized),
    year: num(row.year),
    runtimeMin: num(row.runtime_min),
    countries: parseArray(row.countries),
    overview: str(row.overview),
    director: str(row.director),
    cast: parseArray(row.cast_json),
    genres: parseArray(row.genres_json),
    tags: parseArray(row.tags_json),
    mood: str(row.mood),
    posterPath: (row.poster_path as string | null) ?? null,
    backdropPath: (row.backdrop_path as string | null) ?? null,
    accentColor: (row.accent_color as string | null) ?? null,
    tmdbRating: num(row.tmdb_rating),
    imdbRating: num(row.imdb_rating),
    totalSeasons: num(row.total_seasons),
    totalEpisodes: num(row.total_episodes),
    watchStatus: str(row.watch_status, 'planned') as WatchStatus,
    isDemo: Number(row.is_demo) === 1,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  }
}

export function rowToCard(row: Row): TitleCard {
  const title = rowToTitle(row)
  return {
    ...title,
    rating: num(row.c_rating),
    entryCount: num(row.c_entry_count) ?? 0,
    lastWatched: (row.c_last_watched as string | null) ?? null,
    watchedEpisodes: num(row.c_watched_eps) ?? 0,
    trackedEpisodes: num(row.c_tracked_eps) ?? 0
  }
}

export function rowToEntry(row: Row): Entry {
  return {
    id: str(row.id),
    titleId: str(row.title_id),
    watchedOn: str(row.watched_on),
    rating: num(row.rating),
    reviewMd: str(row.review_md),
    isRewatch: Number(row.is_rewatch) === 1,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  }
}

export function rowToEpisode(row: Row): Episode {
  return {
    id: str(row.id),
    seasonId: str(row.season_id),
    episodeNumber: Number(row.episode_number),
    name: str(row.name),
    runtimeMin: num(row.runtime_min),
    watched: Number(row.watched) === 1,
    watchedOn: (row.watched_on as string | null) ?? null
  }
}

export function rowToSeason(row: Row, episodes: Episode[]): Season {
  return {
    id: str(row.id),
    titleId: str(row.title_id),
    seasonNumber: Number(row.season_number),
    name: str(row.name),
    episodeCount: Number(row.episode_count),
    episodes
  }
}

export function rowToList(row: Row, count: number, covers: string[]): ListSummary {
  let filter = null
  if (typeof row.filter_json === 'string' && row.filter_json) {
    try {
      filter = JSON.parse(row.filter_json)
    } catch {
      filter = null
    }
  }
  return {
    id: str(row.id),
    name: str(row.name),
    description: str(row.description),
    color: str(row.color, '#E8A33D'),
    kind: str(row.kind, 'custom') as ListSummary['kind'],
    filter,
    isSystem: Number(row.is_system) === 1,
    position: Number(row.position),
    count,
    covers,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  }
}

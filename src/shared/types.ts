export type TitleKind = 'movie' | 'series' | 'miniseries' | 'anime' | 'documentary'

export const TITLE_KINDS: TitleKind[] = ['movie', 'series', 'miniseries', 'anime', 'documentary']

export type WatchStatus = 'planned' | 'watching' | 'completed' | 'dropped' | 'postponed'

export const WATCH_STATUSES: WatchStatus[] = ['planned', 'watching', 'completed', 'dropped', 'postponed']

export type ListKind = 'custom' | 'watchlist' | 'smart'
export type ThemeMode = 'system' | 'light' | 'dark'
export type ViewMode = 'grid' | 'list' | 'table'
export type ExternalSource = 'tmdb' | 'omdb'

export interface Title {
  id: string
  tmdbId: number | null
  imdbId: string | null
  kind: TitleKind
  titleOriginal: string
  titleLocalized: string
  year: number | null
  runtimeMin: number | null
  countries: string[]
  overview: string
  director: string
  cast: string[]
  genres: string[]
  tags: string[]
  mood: string
  posterPath: string | null
  backdropPath: string | null
  accentColor: string | null
  tmdbRating: number | null
  imdbRating: number | null
  totalSeasons: number | null
  totalEpisodes: number | null
  watchStatus: WatchStatus
  isDemo: boolean
  createdAt: string
  updatedAt: string
}

export interface TitleInput {
  tmdbId?: number | null
  imdbId?: string | null
  kind: TitleKind
  titleOriginal: string
  titleLocalized: string
  year?: number | null
  runtimeMin?: number | null
  countries?: string[]
  overview?: string
  director?: string
  cast?: string[]
  genres?: string[]
  tags?: string[]
  mood?: string
  posterPath?: string | null
  backdropPath?: string | null
  accentColor?: string | null
  tmdbRating?: number | null
  imdbRating?: number | null
  totalSeasons?: number | null
  totalEpisodes?: number | null
  watchStatus?: WatchStatus
}

export interface Entry {
  id: string
  titleId: string
  watchedOn: string
  rating: number | null
  reviewMd: string
  isRewatch: boolean
  createdAt: string
  updatedAt: string
}

export interface EntryInput {
  titleId: string
  watchedOn: string
  rating?: number | null
  reviewMd?: string
  isRewatch?: boolean
}

export interface Episode {
  id: string
  seasonId: string
  episodeNumber: number
  name: string
  runtimeMin: number | null
  watched: boolean
  watchedOn: string | null
}

export interface Season {
  id: string
  titleId: string
  seasonNumber: number
  name: string
  episodeCount: number
  episodes: Episode[]
}

/** Заголовок с вычисляемыми полями: оценка последнего просмотра, число просмотров и т.д. */
export interface TitleCard extends Title {
  rating: number | null
  entryCount: number
  lastWatched: string | null
  watchedEpisodes: number
  trackedEpisodes: number
}

export interface TitleDetail extends TitleCard {
  entries: Entry[]
  seasons: Season[]
  listIds: string[]
}

export interface LibraryFilter {
  q?: string
  kinds?: TitleKind[]
  genre?: string
  decade?: string
  yearFrom?: number
  yearTo?: number
  ratingMin?: number
  ratingMax?: number
  director?: string
  actor?: string
  country?: string
  tag?: string
  listId?: string
  statuses?: WatchStatus[]
  mood?: string
  unwatchedOnly?: boolean
}

export type SortKey = 'recent' | 'rating' | 'title' | 'year' | 'added' | 'runtime' | 'entries'
export type SortDir = 'asc' | 'desc'

export interface SortSpec {
  key: SortKey
  dir: SortDir
}

export interface ListSummary {
  id: string
  name: string
  description: string
  color: string
  kind: ListKind
  filter: LibraryFilter | null
  isSystem: boolean
  position: number
  count: number
  covers: string[]
  createdAt: string
  updatedAt: string
}

export interface ListDetail {
  list: ListSummary
  items: TitleCard[]
}

export interface ListInput {
  name: string
  description?: string
  color?: string
  kind?: ListKind
  filter?: LibraryFilter | null
}

export interface Settings {
  tmdbKey: string
  omdbKey: string
  theme: ThemeMode
  locale: string
  sidebarCollapsed: boolean
  libraryView: ViewMode
  preferredSource: ExternalSource
  /** Автоматически поддерживать Excel-таблицу и TXT-файл в актуальном состоянии */
  autoExportEnabled: boolean
  /** Папка для автофайлов; пустая строка — папка по умолчанию */
  autoExportDir: string
}

export interface AutoExportState {
  enabled: boolean
  dir: string
  xlsxPath: string
  txtPath: string
  lastSyncAt: string | null
  lastError: string | null
  pending: boolean
}

/** Запись об удалённом из дневника фильме — нужна для статистики удалённых. */
export interface DeletedTitle {
  id: string
  titleLocalized: string
  titleOriginal: string
  kind: TitleKind
  year: number | null
  rating: number | null
  statusBefore: WatchStatus | null
  deletedOn: string
  deletedAt: string
}

export interface SearchResult {
  source: ExternalSource
  externalId: string
  tmdbId: number | null
  imdbId: string | null
  title: string
  originalTitle: string
  year: number | null
  kind: TitleKind
  posterUrl: string | null
  overview: string
}

export type SearchErrorCode = 'no_key' | 'offline' | 'api' | 'empty'

export interface SearchResponse {
  ok: boolean
  results: SearchResult[]
  error?: SearchErrorCode
  message?: string
}

export interface ExternalSeason {
  seasonNumber: number
  name: string
  episodeCount: number
}

export interface ExternalDetails {
  source: ExternalSource
  externalId: string
  tmdbId: number | null
  imdbId: string | null
  kind: TitleKind
  titleOriginal: string
  titleLocalized: string
  year: number | null
  runtimeMin: number | null
  countries: string[]
  overview: string
  director: string
  cast: string[]
  genres: string[]
  posterUrl: string | null
  backdropUrl: string | null
  tmdbRating: number | null
  imdbRating: number | null
  totalSeasons: number | null
  totalEpisodes: number | null
  seasons: ExternalSeason[]
  /** Локальный файл постера в кэше (заполняется main после скачивания). */
  posterPath: string | null
  backdropLocal: string | null
  accentColor: string | null
}

export interface RefreshResult {
  title: TitleDetail
  posterUpdated: boolean
  offline: boolean
  message?: string
}

export interface StatsTitleRef {
  id: string
  title: string
  posterPath: string | null
  accentColor: string | null
  rating: number | null
  watchedOn: string
  kind: TitleKind
}

export interface StatsPayload {
  period: { from: string; to: string }
  prevPeriod: { from: string; to: string }
  totals: {
    entries: number
    titles: number
    movies: number
    series: number
    minutes: number
    episodes: number
    rewatches: number
    avgRating: number | null
    ratedCount: number
  }
  prevTotals: {
    entries: number
    titles: number
    minutes: number
    avgRating: number | null
  }
  bucket: 'day' | 'week' | 'month'
  activity: { key: string; label: string; count: number; minutes: number }[]
  heatmap: { date: string; count: number }[]
  genres: { name: string; count: number }[]
  directors: { name: string; count: number; avgRating: number | null }[]
  actors: { name: string; count: number }[]
  decades: { name: string; count: number }[]
  countries: { name: string; count: number }[]
  ratings: { bucket: string; count: number }[]
  kinds: { kind: TitleKind; count: number }[]
  best: StatsTitleRef[]
  worst: StatsTitleRef[]
  records: {
    longestStreak: { days: number; from: string; to: string } | null
    mostActiveMonth: { month: string; count: number } | null
    topGenre: { name: string; count: number } | null
    topDirector: { name: string; count: number } | null
  }
  /** Срез по статусам: сколько записей сейчас в каждом статусе и что менялось за период. */
  statusCounts: {
    completed: number
    watching: number
    planned: number
    postponed: number
    dropped: number
    deletedTotal: number
    deletedInPeriod: number
    plannedAddedInPeriod: number
  }
  deletedInPeriod: DeletedTitle[]
}

export interface BackupInfo {
  file: string
  path: string
  sizeBytes: number
  createdAt: string
}

export interface AppInfo {
  version: string
  electron: string
  dbPath: string
  postersDir: string
  backupsDir: string
}

export interface ImportReport {
  titles: number
  entries: number
  lists: number
  deleted: number
  skipped: number
  /** Что именно импортировали: json | csv | letterboxd-zip | letterboxd-csv */
  format: string
  errors: string[]
}

export interface ExportScope {
  type: 'all' | 'list' | 'filter'
  listId?: string
  filter?: LibraryFilter
  sort?: SortSpec
}

export type ExportFormat = 'txt' | 'md' | 'csv' | 'json' | 'xlsx' | 'letterboxd'

export interface ExportResult {
  path: string
  count: number
}

export interface PosterUploadResult {
  posterPath: string
  accentColor: string | null
}

export interface SeedResult {
  titles: number
  entries: number
}

export interface LibraryFacets {
  genres: string[]
  tags: string[]
  directors: string[]
  moods: string[]
  countries: string[]
  yearMin: number | null
  yearMax: number | null
}

export interface TestKeyResult {
  ok: boolean
  message: string
}

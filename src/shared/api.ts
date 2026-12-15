import type {
  AppInfo,
  AutoExportState,
  BackupInfo,
  Entry,
  EntryInput,
  ExportFormat,
  ExportResult,
  ExportScope,
  ExternalDetails,
  ExternalSource,
  ImportReport,
  LibraryFacets,
  LibraryFilter,
  ListDetail,
  ListInput,
  ListSummary,
  PosterUploadResult,
  RefreshResult,
  SearchResponse,
  SearchResult,
  Season,
  SeedResult,
  Settings,
  SortSpec,
  StatsPayload,
  TestKeyResult,
  TitleCard,
  TitleDetail,
  TitleInput
} from './types'

/** Контракт между renderer и main. Реализуется в preload через contextBridge. */
export interface DiaryApi {
  titles: {
    list(filter: LibraryFilter, sort: SortSpec): Promise<TitleCard[]>
    get(id: string): Promise<TitleDetail | null>
    create(input: TitleInput): Promise<TitleDetail>
    update(id: string, input: Partial<TitleInput>): Promise<TitleDetail>
    remove(id: string): Promise<TitleDetail>
    restore(snapshot: TitleDetail): Promise<void>
    refresh(id: string): Promise<RefreshResult>
    facets(): Promise<LibraryFacets>
    search(query: string): Promise<SearchResponse>
    fetchExternal(result: SearchResult): Promise<ExternalDetails>
    uploadPoster(): Promise<PosterUploadResult | null>
    removePoster(id: string): Promise<void>
  }
  entries: {
    add(input: EntryInput): Promise<Entry>
    update(id: string, patch: Partial<Omit<EntryInput, 'titleId'>>): Promise<Entry>
    remove(id: string): Promise<Entry>
    restore(entry: Entry): Promise<void>
  }
  seasons: {
    list(titleId: string): Promise<Season[]>
    syncFromNetwork(titleId: string): Promise<{ ok: boolean; message?: string; seasons?: Season[] }>
    toggleEpisode(seasonId: string, episodeNumber: number, watched: boolean): Promise<Season[]>
    toggleSeason(seasonId: string, watched: boolean): Promise<Season[]>
    addSeason(titleId: string, episodeCount: number, name?: string): Promise<Season[]>
  }
  lists: {
    all(): Promise<ListSummary[]>
    get(id: string): Promise<ListDetail>
    create(input: ListInput): Promise<ListSummary>
    update(id: string, input: Partial<ListInput>): Promise<ListSummary>
    remove(id: string): Promise<void>
    addItem(listId: string, titleId: string): Promise<void>
    removeItem(listId: string, titleId: string): Promise<void>
    reorder(listId: string, orderedTitleIds: string[]): Promise<void>
    membership(): Promise<Record<string, string[]>>
  }
  settings: {
    get(): Promise<Settings>
    set(patch: Partial<Settings>): Promise<Settings>
    testKey(source: ExternalSource): Promise<TestKeyResult>
  }
  stats: {
    get(from: string, to: string): Promise<StatsPayload>
  }
  backup: {
    list(): Promise<BackupInfo[]>
    create(): Promise<BackupInfo>
    openFolder(): Promise<void>
    restore(file: string): Promise<{ ok: boolean; message?: string }>
  }
  exporter: {
    run(format: ExportFormat, scope: ExportScope): Promise<ExportResult | null>
  }
  importer: {
    run(): Promise<ImportReport | null>
  }
  seed: {
    apply(): Promise<SeedResult>
    remove(): Promise<{ removed: number }>
  }
  autoExport: {
    status(): Promise<AutoExportState>
    syncNow(): Promise<AutoExportState>
    chooseDir(): Promise<AutoExportState | null>
    openDir(): Promise<void>
  }
  app: {
    info(): Promise<AppInfo>
    setTitleBarTheme(theme: 'light' | 'dark'): Promise<void>
    openExternal(url: string): Promise<void>
  }
}

export const IPC = {
  titlesList: 'titles:list',
  titlesGet: 'titles:get',
  titlesCreate: 'titles:create',
  titlesUpdate: 'titles:update',
  titlesRemove: 'titles:remove',
  titlesRestore: 'titles:restore',
  titlesRefresh: 'titles:refresh',
  titlesFacets: 'titles:facets',
  titlesSearch: 'titles:search',
  titlesFetchExternal: 'titles:fetchExternal',
  titlesUploadPoster: 'titles:uploadPoster',
  titlesRemovePoster: 'titles:removePoster',
  entriesAdd: 'entries:add',
  entriesUpdate: 'entries:update',
  entriesRemove: 'entries:remove',
  entriesRestore: 'entries:restore',
  seasonsList: 'seasons:list',
  seasonsSync: 'seasons:sync',
  seasonsToggleEpisode: 'seasons:toggleEpisode',
  seasonsToggleSeason: 'seasons:toggleSeason',
  seasonsAdd: 'seasons:add',
  listsAll: 'lists:all',
  listsGet: 'lists:get',
  listsCreate: 'lists:create',
  listsUpdate: 'lists:update',
  listsRemove: 'lists:remove',
  listsAddItem: 'lists:addItem',
  listsRemoveItem: 'lists:removeItem',
  listsReorder: 'lists:reorder',
  listsMembership: 'lists:membership',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  settingsTestKey: 'settings:testKey',
  statsGet: 'stats:get',
  backupList: 'backup:list',
  backupCreate: 'backup:create',
  backupOpenFolder: 'backup:openFolder',
  backupRestore: 'backup:restore',
  exportRun: 'export:run',
  importRun: 'import:run',
  seedApply: 'seed:apply',
  seedRemove: 'seed:remove',
  autoExportStatus: 'autoExport:status',
  autoExportSyncNow: 'autoExport:syncNow',
  autoExportChooseDir: 'autoExport:chooseDir',
  autoExportOpenDir: 'autoExport:openDir',
  appInfo: 'app:info',
  appSetTitleBarTheme: 'app:setTitleBarTheme',
  appOpenExternal: 'app:openExternal'
} as const

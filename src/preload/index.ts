import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type DiaryApi } from '@shared/api'

const call = <T>(channel: string, ...args: unknown[]): Promise<T> =>
  ipcRenderer.invoke(channel, ...args) as Promise<T>

const api: DiaryApi = {
  titles: {
    list: (filter, sort) => call(IPC.titlesList, filter, sort),
    get: (id) => call(IPC.titlesGet, id),
    create: (input) => call(IPC.titlesCreate, input),
    update: (id, patch) => call(IPC.titlesUpdate, id, patch),
    remove: (id) => call(IPC.titlesRemove, id),
    restore: (snapshot) => call(IPC.titlesRestore, snapshot),
    refresh: (id) => call(IPC.titlesRefresh, id),
    facets: () => call(IPC.titlesFacets),
    search: (query) => call(IPC.titlesSearch, query),
    fetchExternal: (result) => call(IPC.titlesFetchExternal, result),
    uploadPoster: () => call(IPC.titlesUploadPoster),
    removePoster: (id) => call(IPC.titlesRemovePoster, id)
  },
  entries: {
    add: (input) => call(IPC.entriesAdd, input),
    update: (id, patch) => call(IPC.entriesUpdate, id, patch),
    remove: (id) => call(IPC.entriesRemove, id),
    restore: (entry) => call(IPC.entriesRestore, entry)
  },
  seasons: {
    list: (titleId) => call(IPC.seasonsList, titleId),
    syncFromNetwork: (titleId) => call(IPC.seasonsSync, titleId),
    toggleEpisode: (seasonId, episodeNumber, watched) =>
      call(IPC.seasonsToggleEpisode, seasonId, episodeNumber, watched),
    toggleSeason: (seasonId, watched) => call(IPC.seasonsToggleSeason, seasonId, watched),
    addSeason: (titleId, episodeCount, name) => call(IPC.seasonsAdd, titleId, episodeCount, name)
  },
  lists: {
    all: () => call(IPC.listsAll),
    get: (id) => call(IPC.listsGet, id),
    create: (input) => call(IPC.listsCreate, input),
    update: (id, patch) => call(IPC.listsUpdate, id, patch),
    remove: (id) => call(IPC.listsRemove, id),
    addItem: (listId, titleId) => call(IPC.listsAddItem, listId, titleId),
    removeItem: (listId, titleId) => call(IPC.listsRemoveItem, listId, titleId),
    reorder: (listId, orderedTitleIds) => call(IPC.listsReorder, listId, orderedTitleIds),
    membership: () => call(IPC.listsMembership)
  },
  settings: {
    get: () => call(IPC.settingsGet),
    set: (patch) => call(IPC.settingsSet, patch),
    testKey: (source) => call(IPC.settingsTestKey, source)
  },
  stats: {
    get: (from, to) => call(IPC.statsGet, from, to)
  },
  backup: {
    list: () => call(IPC.backupList),
    create: () => call(IPC.backupCreate),
    openFolder: () => call(IPC.backupOpenFolder),
    restore: (file) => call(IPC.backupRestore, file)
  },
  exporter: {
    run: (format, scope) => call(IPC.exportRun, format, scope)
  },
  importer: {
    run: () => call(IPC.importRun)
  },
  seed: {
    apply: () => call(IPC.seedApply),
    remove: () => call(IPC.seedRemove)
  },
  autoExport: {
    status: () => call(IPC.autoExportStatus),
    syncNow: () => call(IPC.autoExportSyncNow),
    chooseDir: () => call(IPC.autoExportChooseDir),
    openDir: () => call(IPC.autoExportOpenDir)
  },
  app: {
    info: () => call(IPC.appInfo),
    setTitleBarTheme: (theme) => call(IPC.appSetTitleBarTheme, theme),
    openExternal: (url) => call(IPC.appOpenExternal, url)
  }
}

contextBridge.exposeInMainWorld('api', api)

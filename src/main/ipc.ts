import { app, dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import { IPC } from '@shared/api'
import type {
  Entry,
  EntryInput,
  ExportFormat,
  ExportScope,
  ExternalSource,
  LibraryFilter,
  ListInput,
  SearchResult,
  Settings,
  SortSpec,
  TitleDetail,
  TitleInput
} from '@shared/types'
import * as titles from './db/repo/titles'
import * as entries from './db/repo/entries'
import * as lists from './db/repo/lists'
import * as seasonsRepo from './db/repo/seasons'
import * as settingsRepo from './db/repo/settings'
import { getStats } from './services/stats'
import { runExport } from './services/exporter'
import { runImport } from './services/importer'
import { applySeed, removeSeed } from './services/seed'
import { fetchExternal, refreshTitle, searchTitles, syncSeasons, testKey } from './services/search'
import { accentFromPoster, copyLocalImage, deletePosterFile, getPostersDir } from './services/posters'
import { createBackup, getBackupsDir, listBackups, openBackupsFolder, restoreBackup } from './services/backup'
import {
  autoExportState,
  chooseAutoExportDir,
  flushAutoExport,
  openAutoExportDir,
  scheduleAutoExport
} from './services/autoExport'
import { getDbPath } from './db'

// Каналы, после которых нужно обновить «живые» Excel/TXT
const AUTO_EXPORT_CHANNELS = new Set<string>([
  IPC.titlesCreate,
  IPC.titlesUpdate,
  IPC.titlesRemove,
  IPC.titlesRestore,
  IPC.titlesRemovePoster,
  IPC.entriesAdd,
  IPC.entriesUpdate,
  IPC.entriesRemove,
  IPC.entriesRestore,
  IPC.seasonsSync,
  IPC.seasonsToggleEpisode,
  IPC.seasonsToggleSeason,
  IPC.seasonsAdd,
  IPC.listsCreate,
  IPC.listsUpdate,
  IPC.listsRemove,
  IPC.listsAddItem,
  IPC.listsRemoveItem,
  IPC.listsReorder,
  IPC.importRun,
  IPC.seedApply,
  IPC.seedRemove,
  IPC.backupRestore,
  IPC.settingsSet
])

function register<T extends unknown[], R>(channel: string, fn: (...args: T) => R | Promise<R>): void {
  ipcMain.handle(channel, async (_event, ...args) => {
    const result = await fn(...(args as T))
    if (AUTO_EXPORT_CHANNELS.has(channel)) scheduleAutoExport()
    return result
  })
}

export function registerIpc(getWindow: () => BrowserWindow | null): void {
  register(IPC.titlesList, (filter: LibraryFilter, sort: SortSpec) => titles.listTitles(filter ?? {}, sort ?? { key: 'recent', dir: 'desc' }))
  register(IPC.titlesGet, (id: string) => titles.getDetail(id))
  register(IPC.titlesCreate, (input: TitleInput) => titles.createTitle(input))
  register(IPC.titlesUpdate, (id: string, patch: Partial<TitleInput>) => titles.updateTitle(id, patch))
  register(IPC.titlesRemove, (id: string) => titles.removeTitle(id))
  register(IPC.titlesRestore, (snapshot: TitleDetail) => titles.restoreTitle(snapshot))
  register(IPC.titlesRefresh, (id: string) => refreshTitle(id))
  register(IPC.titlesFacets, () => titles.facets())
  register(IPC.titlesSearch, (query: string) => searchTitles(query))
  register(IPC.titlesFetchExternal, (result: SearchResult) => fetchExternal(result))

  register(IPC.titlesUploadPoster, async () => {
    const win = getWindow()
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Выберите постер',
      properties: ['openFile'],
      filters: [{ name: 'Изображения', extensions: ['jpg', 'jpeg', 'png', 'webp', 'avif'] }]
    })
    if (res.canceled || !res.filePaths[0]) return null
    const posterPath = copyLocalImage(res.filePaths[0])
    if (!posterPath) return null
    return { posterPath, accentColor: accentFromPoster(posterPath) }
  })

  register(IPC.titlesRemovePoster, (id: string) => {
    const title = titles.getTitle(id)
    if (!title) return
    // локальные постеры удаляем, кэш из сети оставляем — он может понадобиться другой записи
    if (title.posterPath?.startsWith('local-')) deletePosterFile(title.posterPath)
    titles.updateTitle(id, { posterPath: null, backdropPath: null, accentColor: null })
  })

  register(IPC.entriesAdd, (input: EntryInput) => entries.addEntry(input))
  register(IPC.entriesUpdate, (id: string, patch: Partial<Omit<EntryInput, 'titleId'>>) => entries.updateEntry(id, patch))
  register(IPC.entriesRemove, (id: string) => entries.removeEntry(id))
  register(IPC.entriesRestore, (entry: Entry) => entries.restoreEntry(entry))

  register(IPC.seasonsList, (titleId: string) => titles.getSeasons(titleId))
  register(IPC.seasonsSync, (titleId: string) => syncSeasons(titleId))
  register(IPC.seasonsToggleEpisode, (seasonId: string, episodeNumber: number, watched: boolean) =>
    seasonsRepo.toggleEpisode(seasonId, episodeNumber, watched)
  )
  register(IPC.seasonsToggleSeason, (seasonId: string, watched: boolean) =>
    seasonsRepo.toggleSeason(seasonId, watched)
  )
  register(IPC.seasonsAdd, (titleId: string, episodeCount: number, name?: string) => {
    const existing = titles.getSeasons(titleId)
    const nextNumber = existing.reduce((max, s) => Math.max(max, s.seasonNumber), 0) + 1
    return seasonsRepo.ensureSeasons(titleId, [
      { seasonNumber: nextNumber, name: name?.trim() || `Сезон ${nextNumber}`, episodeCount }
    ])
  })

  register(IPC.listsAll, () => lists.allLists())
  register(IPC.listsGet, (id: string) => lists.getList(id))
  register(IPC.listsCreate, (input: ListInput) => lists.createList(input))
  register(IPC.listsUpdate, (id: string, patch: Partial<ListInput>) => lists.updateList(id, patch))
  register(IPC.listsRemove, (id: string) => lists.removeList(id))
  register(IPC.listsAddItem, (listId: string, titleId: string) => lists.addItem(listId, titleId))
  register(IPC.listsRemoveItem, (listId: string, titleId: string) => lists.removeItem(listId, titleId))
  register(IPC.listsReorder, (listId: string, orderedIds: string[]) => lists.reorderList(listId, orderedIds))
  register(IPC.listsMembership, () => lists.membershipMap())

  register(IPC.settingsGet, () => settingsRepo.getSettings())
  register(IPC.settingsSet, (patch: Partial<Settings>) => settingsRepo.setSettings(patch))
  register(IPC.settingsTestKey, (source: ExternalSource) => testKey(source))

  register(IPC.statsGet, (from: string, to: string) => getStats(from, to))

  register(IPC.backupList, () => listBackups())
  register(IPC.backupCreate, () => createBackup())
  register(IPC.backupOpenFolder, () => openBackupsFolder())
  register(IPC.backupRestore, (file: string) => {
    const result = restoreBackup(file)
    if (result.ok) getWindow()?.webContents.reload()
    return result
  })

  register(IPC.exportRun, (format: ExportFormat, scope: ExportScope) => runExport(format, scope))
  register(IPC.importRun, () => runImport())

  register(IPC.seedApply, () => applySeed())
  register(IPC.seedRemove, () => removeSeed())

  register(IPC.autoExportStatus, () => autoExportState())
  register(IPC.autoExportSyncNow, () => flushAutoExport(true))
  register(IPC.autoExportChooseDir, () => chooseAutoExportDir())
  register(IPC.autoExportOpenDir, () => openAutoExportDir())

  register(IPC.appInfo, () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    dbPath: getDbPath(),
    postersDir: getPostersDir(),
    backupsDir: getBackupsDir()
  }))
  register(IPC.appSetTitleBarTheme, (theme: 'light' | 'dark') => {
    const win = getWindow()
    if (!win) return
    if (theme === 'dark') {
      win.setTitleBarOverlay({ color: '#121110', symbolColor: '#F1EDE6', height: 44 })
    } else {
      win.setTitleBarOverlay({ color: '#F6F3EE', symbolColor: '#1C1A18', height: 44 })
    }
  })
  register(IPC.appOpenExternal, async (url: string) => {
    if (/^https?:\/\//i.test(url)) await shell.openExternal(url)
  })
}

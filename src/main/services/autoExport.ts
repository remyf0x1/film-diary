import { mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, dialog, shell } from 'electron'
import type { AutoExportState } from '@shared/types'
import { getSettings, setSettings } from '../db/repo/settings'
import { buildTxt, buildXlsxBuffer, collectBundle } from './exporter'

export const XLSX_NAME = 'Кинодневник.xlsx'
export const TXT_NAME = 'Кинодневник.txt'

let defaultDir = ''
let timer: NodeJS.Timeout | null = null
let running: Promise<void> | null = null
let dirty = false
let lastSyncAt: string | null = null
let lastError: string | null = null

export function initAutoExport(dir: string): void {
  defaultDir = dir
}

export function getAutoExportDir(): string {
  return getSettings().autoExportDir || defaultDir
}

export function autoExportPaths(): { xlsxPath: string; txtPath: string; dir: string } {
  const dir = getAutoExportDir()
  return { dir, xlsxPath: join(dir, XLSX_NAME), txtPath: join(dir, TXT_NAME) }
}

export function autoExportState(pending = false): AutoExportState {
  const settings = getSettings()
  const paths = autoExportPaths()
  return {
    enabled: settings.autoExportEnabled,
    dir: paths.dir,
    xlsxPath: paths.xlsxPath,
    txtPath: paths.txtPath,
    lastSyncAt,
    lastError,
    pending: pending || dirty || timer !== null || running !== null
  }
}

export function isAutoExportPending(): boolean {
  return dirty || timer !== null || running !== null
}

/** Ставит обновление «живых» файлов в очередь (склеивает серию быстрых изменений в одно). */
export function scheduleAutoExport(delay = 350): void {
  if (!getSettings().autoExportEnabled) return
  dirty = true
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    void flushAutoExport()
  }, delay)
}

function describeError(err: unknown): string {
  const code = (err as NodeJS.ErrnoException | undefined)?.code
  if (code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') {
    return 'Файл открыт в другой программе (например, Excel). Закройте его — таблица обновится при следующем изменении.'
  }
  return err instanceof Error ? err.message : String(err)
}

/** Атомарная запись: сначала во временный файл, затем переименование поверх целевого. */
function writeAtomic(target: string, data: Buffer): void {
  const tmp = `${target}.tmp-${process.pid}`
  writeFileSync(tmp, data)
  try {
    renameSync(tmp, target)
  } catch (err) {
    try {
      unlinkSync(tmp)
    } catch {
      // временный файл мог не создаться
    }
    throw err
  }
}

/** Пересобирает Excel и TXT. force=true обновляет файлы даже при выключенном автообновлении. */
export async function flushAutoExport(force = false): Promise<AutoExportState> {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (running) {
    await running
    if (!dirty) return autoExportState()
  }
  const settings = getSettings()
  if (!settings.autoExportEnabled && !force) {
    dirty = false
    return autoExportState()
  }
  dirty = false
  running = (async () => {
    try {
      const paths = autoExportPaths()
      mkdirSync(paths.dir, { recursive: true })
      const bundle = collectBundle({ type: 'all' })
      const txt = buildTxt(bundle)
      const xlsx = await buildXlsxBuffer(bundle)
      writeAtomic(paths.txtPath, Buffer.from(txt, 'utf8'))
      writeAtomic(paths.xlsxPath, xlsx)
      lastSyncAt = new Date().toISOString()
      lastError = null
    } catch (err) {
      lastError = describeError(err)
    } finally {
      running = null
    }
    if (dirty) scheduleAutoExport(60)
  })()
  await running
  return autoExportState()
}

/** Выбор папки для «живых» файлов; сразу сохраняет настройку и обновляет файлы. */
export async function chooseAutoExportDir(): Promise<AutoExportState | null> {
  const res = await dialog.showOpenDialog({
    title: 'Папка для Excel-таблицы и TXT-файла',
    defaultPath: getAutoExportDir(),
    properties: ['openDirectory', 'createDirectory']
  })
  if (res.canceled || !res.filePaths[0]) return null
  setSettings({ autoExportDir: res.filePaths[0], autoExportEnabled: true })
  return flushAutoExport(true)
}

export async function openAutoExportDir(): Promise<void> {
  const dir = getAutoExportDir()
  mkdirSync(dir, { recursive: true })
  await shell.openPath(dir)
}

export function appDocumentsDefaultDir(): string {
  return join(app.getPath('documents'), 'Кинодневник')
}

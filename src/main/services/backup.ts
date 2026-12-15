import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { shell } from 'electron'
import type { BackupInfo } from '@shared/types'
import { checkpoint, closeDatabase, getDbPath, openDatabase } from '../db'

const KEEP = 5
const PREFIX = 'diary-'

let backupsDir = ''

export function initBackups(dir: string): void {
  backupsDir = dir
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
}

export function getBackupsDir(): string {
  return backupsDir
}

function stamp(): string {
  const d = new Date()
  const p = (n: number, l = 2) => String(n).padStart(l, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`
}

function toInfo(file: string): BackupInfo {
  const full = join(backupsDir, file)
  const st = statSync(full)
  return { file, path: full, sizeBytes: st.size, createdAt: st.mtime.toISOString() }
}

function backupFiles(): string[] {
  if (!existsSync(backupsDir)) return []
  return readdirSync(backupsDir)
    .filter((f) => f.startsWith(PREFIX) && f.endsWith('.db'))
    .sort()
    .reverse()
}

function prune(): void {
  for (const old of backupFiles().slice(KEEP)) {
    try {
      rmSync(join(backupsDir, old), { force: true })
    } catch {
      // не критично, попробуем в следующий раз
    }
  }
}

/** Копия файла БД в backups/; хранит последние KEEP штук. */
export function createBackup(): BackupInfo {
  const src = getDbPath()
  if (!src || !existsSync(src)) throw new Error('Файл базы данных не найден')
  if (!existsSync(backupsDir)) mkdirSync(backupsDir, { recursive: true })
  checkpoint()
  const file = `${PREFIX}${stamp()}.db`
  copyFileSync(src, join(backupsDir, file))
  prune()
  return toInfo(file)
}

export function listBackups(): BackupInfo[] {
  return backupFiles().map(toInfo)
}

export function openBackupsFolder(): void {
  void shell.openPath(backupsDir)
}

export function restoreBackup(file: string): { ok: boolean; message?: string } {
  const safe = file.replace(/[\\/]/g, '')
  const full = join(backupsDir, safe)
  if (!existsSync(full)) return { ok: false, message: 'Файл резервной копии не найден' }
  const dbPath = getDbPath()
  try {
    closeDatabase()
    for (const suffix of ['', '-wal', '-shm']) {
      const p = `${dbPath}${suffix}`
      if (existsSync(p)) rmSync(p, { force: true })
    }
    copyFileSync(full, dbPath)
    openDatabase(dbPath)
    return { ok: true }
  } catch (err) {
    // пробуем вернуться к исходной базе, если восстановление сорвалось
    try {
      openDatabase(dbPath)
    } catch {
      // ignore
    }
    return { ok: false, message: err instanceof Error ? err.message : 'Не удалось восстановить базу' }
  }
}

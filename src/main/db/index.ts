import { DatabaseSync } from 'node:sqlite'
import { migrations } from './migrations'

let db: DatabaseSync | null = null
let currentPath = ''

export function openDatabase(dbPath: string): DatabaseSync {
  currentPath = dbPath
  db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec('PRAGMA synchronous = NORMAL')
  runMigrations(db)
  return db
}

export function getDb(): DatabaseSync {
  if (!db) throw new Error('База данных не открыта')
  return db
}

export function getDbPath(): string {
  return currentPath
}

export function closeDatabase(): void {
  if (!db) return
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  } catch {
    // чекпоинт не критичен при закрытии
  }
  db.close()
  db = null
}

export function checkpoint(): void {
  if (!db) return
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  } catch {
    // ignore
  }
}

function runMigrations(database: DatabaseSync): void {
  database.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`)
  const applied = new Set(
    (database.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map(
      (r) => r.version
    )
  )
  for (const m of migrations) {
    if (applied.has(m.version)) continue
    database.exec('BEGIN')
    try {
      database.exec(m.sql)
      database
        .prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')
        .run(m.version, m.name, new Date().toISOString())
      database.exec('COMMIT')
    } catch (err) {
      database.exec('ROLLBACK')
      throw new Error(`Миграция ${m.version} (${m.name}) не применена: ${String(err)}`)
    }
  }
}

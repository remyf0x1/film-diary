import { useQueryClient } from '@tanstack/react-query'
import {
  Check,
  CircleAlert,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FolderOpen,
  HardDriveDownload,
  KeyRound,
  Palette,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload
} from 'lucide-react'
import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
import type { AutoExportState, ExternalSource, ImportReport, ThemeMode } from '@shared/types'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Button, Field, Input, Kbd, PageHeader, Segmented, Select, Skeleton, Switch } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { ExportDialog } from './ExportDialog'
import { api, useAppInfo, useAutoExportStatus, useBackups, useSettings } from '@/lib/queries'
import { useTheme } from '@/lib/theme'
import { errorMessage, useRefreshAll } from '@/lib/hooks'
import { formatDateRu } from '@/lib/format'

export function SettingsPage() {
  const settings = useSettings()
  const info = useAppInfo()
  const backups = useBackups()
  const refresh = useRefreshAll()
  const qc = useQueryClient()
  const { toast } = useToast()
  const { mode, setMode } = useTheme()

  // ── API-ключи ────────────────────────────────────────────────
  const [tmdbKey, setTmdbKey] = useState('')
  const [omdbKey, setOmdbKey] = useState('')
  const [keysDirty, setKeysDirty] = useState(false)
  const [savingKeys, setSavingKeys] = useState(false)
  const [testing, setTesting] = useState<ExternalSource | null>(null)
  const [testResult, setTestResult] = useState<{ source: ExternalSource; ok: boolean; message: string } | null>(null)

  useEffect(() => {
    if (!settings.data) return
    setTmdbKey(settings.data.tmdbKey)
    setOmdbKey(settings.data.omdbKey)
    setKeysDirty(false)
  }, [settings.data])

  const saveKeys = async (): Promise<boolean> => {
    setSavingKeys(true)
    try {
      const next = await api.settings.set({ tmdbKey: tmdbKey.trim(), omdbKey: omdbKey.trim() })
      qc.setQueryData(['settings'], next)
      setKeysDirty(false)
      return true
    } catch (err) {
      toast({ title: 'Не удалось сохранить ключи', description: errorMessage(err), variant: 'error' })
      return false
    } finally {
      setSavingKeys(false)
    }
  }

  const onSaveKeys = async () => {
    if (await saveKeys()) toast({ title: 'Ключи сохранены', variant: 'success' })
  }

  const onTest = async (source: ExternalSource) => {
    setTesting(source)
    setTestResult(null)
    try {
      if (keysDirty && !(await saveKeys())) return
      const res = await api.settings.testKey(source)
      setTestResult({ source, ok: res.ok, message: res.message })
    } catch (err) {
      setTestResult({ source, ok: false, message: errorMessage(err) })
    } finally {
      setTesting(null)
    }
  }

  const setPreferred = async (source: ExternalSource) => {
    const next = await api.settings.set({ preferredSource: source })
    qc.setQueryData(['settings'], next)
  }

  // ── Живые таблицы Excel/TXT ──────────────────────────────────
  const autoExport = useAutoExportStatus()
  const [autoBusy, setAutoBusy] = useState(false)

  const applyAutoState = (state: AutoExportState) => qc.setQueryData(['autoExport'], state)

  const toggleAutoExport = async (next: boolean) => {
    setAutoBusy(true)
    try {
      const s = await api.settings.set({ autoExportEnabled: next })
      qc.setQueryData(['settings'], s)
      const state = next ? await api.autoExport.syncNow() : await api.autoExport.status()
      applyAutoState(state)
      toast({ title: next ? 'Автообновление включено' : 'Автообновление выключено', variant: 'success' })
    } catch (err) {
      toast({ title: 'Не удалось изменить настройку', description: errorMessage(err), variant: 'error' })
    } finally {
      setAutoBusy(false)
    }
  }

  const syncAutoExport = async () => {
    setAutoBusy(true)
    try {
      const state = await api.autoExport.syncNow()
      applyAutoState(state)
      if (state.lastError) toast({ title: 'Файлы не обновлены', description: state.lastError, variant: 'error' })
      else toast({ title: 'Excel и TXT обновлены', description: state.dir, variant: 'success' })
    } catch (err) {
      toast({ title: 'Не удалось обновить файлы', description: errorMessage(err), variant: 'error' })
    } finally {
      setAutoBusy(false)
    }
  }

  const chooseAutoDir = async () => {
    setAutoBusy(true)
    try {
      const state = await api.autoExport.chooseDir()
      if (state) {
        applyAutoState(state)
        const s = await api.settings.get()
        qc.setQueryData(['settings'], s)
        toast({ title: 'Папка изменена', description: state.dir, variant: 'success' })
      }
    } catch (err) {
      toast({ title: 'Не удалось выбрать папку', description: errorMessage(err), variant: 'error' })
    } finally {
      setAutoBusy(false)
    }
  }

  // ── Бэкапы ───────────────────────────────────────────────────
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const createBackup = async () => {
    setBusy(true)
    try {
      const b = await api.backup.create()
      toast({ title: 'Резервная копия создана', description: b.file, variant: 'success' })
      void backups.refetch()
    } catch (err) {
      toast({ title: 'Не удалось создать копию', description: errorMessage(err), variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const restoreBackup = async () => {
    if (!restoreTarget) return
    setBusy(true)
    try {
      const res = await api.backup.restore(restoreTarget)
      if (res.ok) {
        toast({ title: 'База восстановлена', description: 'Приложение перезагружается…', variant: 'success' })
        setRestoreTarget(null)
      } else {
        toast({ title: 'Не удалось восстановить', description: res.message, variant: 'error' })
      }
    } catch (err) {
      toast({ title: 'Не удалось восстановить', description: errorMessage(err), variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  // ── Экспорт / импорт ─────────────────────────────────────────
  const [exportOpen, setExportOpen] = useState(false)
  const [importing, setImporting] = useState(false)
  const [report, setReport] = useState<ImportReport | null>(null)

  const runImport = async () => {
    setImporting(true)
    try {
      const res = await api.importer.run()
      if (res) {
        setReport(res)
        refresh()
      }
    } catch (err) {
      toast({ title: 'Ошибка импорта', description: errorMessage(err), variant: 'error' })
    } finally {
      setImporting(false)
    }
  }

  // ── Демо-данные ──────────────────────────────────────────────
  const [seeding, setSeeding] = useState(false)
  const [seedRemoveOpen, setSeedRemoveOpen] = useState(false)

  const applySeed = async () => {
    setSeeding(true)
    try {
      const res = await api.seed.apply()
      toast({ title: 'Демо-записи добавлены', description: `Записей: ${res.titles}, просмотров: ${res.entries}`, variant: 'success' })
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось добавить демо-записи', description: errorMessage(err), variant: 'error' })
    } finally {
      setSeeding(false)
    }
  }

  const removeSeed = async () => {
    setBusy(true)
    try {
      const res = await api.seed.remove()
      toast({ title: 'Демо-записи удалены', description: `Удалено записей: ${res.removed}` })
      setSeedRemoveOpen(false)
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось удалить демо-записи', description: errorMessage(err), variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const copyDbPath = async () => {
    if (!info.data) return
    await navigator.clipboard.writeText(info.data.dbPath)
    toast({ title: 'Путь скопирован' })
  }

  if (settings.isLoading) {
    return (
      <div className="pb-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-3 h-4 w-80" />
        <div className="mt-10 space-y-8">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="grid gap-6 md:grid-cols-[240px_1fr]">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-28 w-full rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="pb-6">
      <PageHeader overline="Приложение" title="Настройки" subtitle="Ключи API, оформление и данные. Всё хранится локально на этом компьютере." />

      <div className="max-w-[980px]">
        {/* Источники данных */}
        <Section
          icon={KeyRound}
          title="Источники данных"
          text="Ключи хранятся только в локальной базе. TMDB — основной источник с русскими названиями и постерами, OMDb — запасной. Без ключей приложение полностью работает офлайн, а карточки заполняются вручную."
        >
          <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Ключ TMDB API (v3) или токен чтения (v4)" hint="themoviedb.org → Настройки → API">
                <Input
                  value={tmdbKey}
                  onChange={(e) => {
                    setTmdbKey(e.target.value)
                    setKeysDirty(true)
                  }}
                  placeholder="Вставьте ключ"
                  spellCheck={false}
                  autoComplete="off"
                  className="font-mono text-[12.5px]"
                />
              </Field>
              <Field label="Ключ OMDb API" hint="omdbapi.com/apikey.aspx — бесплатно по email">
                <Input
                  value={omdbKey}
                  onChange={(e) => {
                    setOmdbKey(e.target.value)
                    setKeysDirty(true)
                  }}
                  placeholder="Вставьте ключ"
                  spellCheck={false}
                  autoComplete="off"
                  className="font-mono text-[12.5px]"
                />
              </Field>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" onClick={() => void onSaveKeys()} disabled={!keysDirty || savingKeys}>
                {savingKeys ? 'Сохраняем…' : 'Сохранить ключи'}
              </Button>
              <Button variant="secondary" onClick={() => void onTest('tmdb')} disabled={testing !== null || !tmdbKey.trim()}>
                {testing === 'tmdb' ? 'Проверяем…' : 'Проверить TMDB'}
              </Button>
              <Button variant="secondary" onClick={() => void onTest('omdb')} disabled={testing !== null || !omdbKey.trim()}>
                {testing === 'omdb' ? 'Проверяем…' : 'Проверить OMDb'}
              </Button>
              {keysDirty && <span className="text-[12px] text-warn">есть несохранённые изменения</span>}
            </div>
            {testResult && (
              <div
                className={
                  testResult.ok
                    ? 'flex items-center gap-2 rounded-md bg-success/10 px-3 py-2 text-[12.5px] text-success'
                    : 'flex items-center gap-2 rounded-md bg-danger/10 px-3 py-2 text-[12.5px] text-danger'
                }
              >
                {testResult.ok ? <Check className="h-3.5 w-3.5 shrink-0" /> : <CircleAlert className="h-3.5 w-3.5 shrink-0" />}
                <span className="min-w-0 break-words">{testResult.message}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-4 border-t border-line pt-4">
              <label className="flex items-center gap-2.5 text-[13px] text-muted">
                Основной источник поиска
                <Select
                  value={settings.data?.preferredSource ?? 'tmdb'}
                  onChange={(e) => void setPreferred(e.target.value as ExternalSource)}
                  className="h-8 w-[150px] text-[12.5px]"
                >
                  <option value="tmdb">TMDB</option>
                  <option value="omdb">OMDb</option>
                </Select>
              </label>
              <button
                type="button"
                onClick={() => void api.app.openExternal('https://www.themoviedb.org/settings/api')}
                className="text-[12.5px] font-medium text-accent hover:underline"
              >
                Получить ключ TMDB →
              </button>
              <button
                type="button"
                onClick={() => void api.app.openExternal('https://www.omdbapi.com/apikey.aspx')}
                className="text-[12.5px] font-medium text-accent hover:underline"
              >
                Получить ключ OMDb →
              </button>
            </div>
          </div>
        </Section>

        {/* Живые таблицы Excel и TXT */}
        <Section
          icon={FileSpreadsheet}
          title="Живые таблицы Excel и TXT"
          text="Excel-книга и текстовый файл обновляются сами при каждом изменении: добавили фильм, поставили оценку, отметили серию, удалили запись — файлы уже актуальны. Учёт идёт одновременно в приложении и в привычной таблице."
        >
          <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium">Автообновление файлов</div>
                <div className="mt-0.5 text-[12.5px] text-muted">
                  {autoExport.data?.enabled
                    ? 'Включено: изменения попадают в файлы через полсекунды после сохранения'
                    : 'Выключено: файлы обновляются только по кнопке «Обновить сейчас»'}
                </div>
              </div>
              <Switch
                checked={autoExport.data?.enabled ?? true}
                onChange={(v) => void toggleAutoExport(v)}
                label="Автообновление Excel и TXT"
              />
            </div>

            <div className="rounded-md border border-line bg-surface2/40 px-3.5 py-3">
              <div className="overline-label mb-1">Папка с файлами</div>
              <div className="break-all text-[12.5px] leading-relaxed text-fg selectable">{autoExport.data?.dir ?? '…'}</div>
              <div className="mt-2 text-[12px] leading-relaxed text-muted">
                <span className="font-medium text-fg">Кинодневник.xlsx</span> — листы «Фильмы», «Просмотры», «Хочу посмотреть», «Списки», «Статистика», «Удалённые».{' '}
                <span className="font-medium text-fg">Кинодневник.txt</span> — тот же учёт текстом, разделы по статусам.
              </div>
            </div>

            {autoExport.data?.lastError ? (
              <div className="flex items-start gap-2 rounded-md bg-danger/10 px-3 py-2 text-[12.5px] leading-snug text-danger">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{autoExport.data.lastError}</span>
              </div>
            ) : autoExport.data?.lastSyncAt ? (
              <div className="flex items-center gap-2 text-[12.5px] text-muted">
                <Check className="h-3.5 w-3.5 text-success" />
                Обновлено{' '}
                {new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(
                  new Date(autoExport.data.lastSyncAt)
                )}
                {autoExport.data.pending ? ' · есть изменения, обновляем…' : ' · файлы соответствуют дневнику'}
              </div>
            ) : (
              <div className="text-[12.5px] text-faint">Файлы ещё не создавались — нажмите «Обновить сейчас».</div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <Button variant="primary" size="sm" onClick={() => void syncAutoExport()} disabled={autoBusy}>
                <RefreshCw className={autoBusy ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
                Обновить сейчас
              </Button>
              <Button variant="secondary" size="sm" onClick={() => void chooseAutoDir()} disabled={autoBusy}>
                <FolderOpen className="h-3.5 w-3.5" />
                Сменить папку
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void api.autoExport.openDir()}>
                <FolderOpen className="h-3.5 w-3.5" />
                Открыть папку
              </Button>
            </div>
          </div>
        </Section>

        {/* Оформление */}
        <Section icon={Palette} title="Оформление" text="Тёмная и светлая темы. По умолчанию приложение следует теме системы — переключатель также доступен в боковой панели.">
          <div className="rounded-lg border border-line bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[13.5px] font-medium">Тема интерфейса</div>
                <div className="mt-0.5 text-[12.5px] text-muted">
                  {mode === 'system' ? 'Сейчас используется системная настройка' : mode === 'dark' ? 'Всегда тёмная' : 'Всегда светлая'}
                </div>
              </div>
              <Segmented
                value={mode}
                onChange={(v) => setMode(v as ThemeMode)}
                options={[
                  { value: 'system', label: 'Система' },
                  { value: 'light', label: 'Светлая' },
                  { value: 'dark', label: 'Тёмная' }
                ]}
              />
            </div>
          </div>
        </Section>

        {/* Данные */}
        <Section
          icon={Database}
          title="Данные"
          text="Экспорт всей базы или выбранной части, импорт из бэкапа и резервные копии. Копия базы создаётся при каждом закрытии приложения, хранятся последние пять."
        >
          <div className="space-y-4">
            <div className="rounded-lg border border-line bg-surface p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[13.5px] font-medium">Экспорт и импорт</div>
                  <div className="mt-0.5 text-[12.5px] text-muted">TXT, Markdown, CSV, JSON, Excel и ZIP для Letterboxd. Импорт — из JSON-бэкапа, CSV или экспорта Letterboxd (ZIP).</div>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" onClick={() => setExportOpen(true)}>
                    <Download className="h-3.5 w-3.5" />
                    Экспортировать…
                  </Button>
                  <Button variant="secondary" onClick={() => void runImport()} disabled={importing}>
                    <Upload className="h-3.5 w-3.5" />
                    {importing ? 'Импортируем…' : 'Импортировать…'}
                  </Button>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-line bg-surface p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[13.5px] font-medium">Резервные копии</div>
                  <div className="mt-0.5 text-[12.5px] text-muted">Папка backups рядом с базой данных</div>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void createBackup()} disabled={busy}>
                    <HardDriveDownload className="h-3.5 w-3.5" />
                    Создать копию
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void api.backup.openFolder()}>
                    <FolderOpen className="h-3.5 w-3.5" />
                    Открыть папку
                  </Button>
                </div>
              </div>
              {backups.data && backups.data.length > 0 ? (
                <div className="divide-y divide-line overflow-hidden rounded-md border border-line">
                  {backups.data.map((b) => (
                    <div key={b.file} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-fg tnum">
                          {formatDateRu(b.createdAt.slice(0, 10))},{' '}
                          {new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date(b.createdAt))}
                        </div>
                        <div className="truncate text-[11.5px] text-faint tnum">
                          {b.file} · {Math.max(1, Math.round(b.sizeBytes / 1024))} КБ
                        </div>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => setRestoreTarget(b.file)}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Восстановить
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-line px-4 py-5 text-center text-[12.5px] text-muted">
                  Резервных копий пока нет — первая появится при закрытии приложения.
                </div>
              )}
            </div>
          </div>
        </Section>

        {/* Демо-данные */}
        <Section
          icon={Sparkles}
          title="Демонстрационные данные"
          text="16 записей с оценками, рецензиями, сезонами и списками — чтобы проверить интерфейс и статистику. Их можно удалить одной кнопкой в любой момент: ваши собственные записи останутся."
        >
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface p-5">
            <Button variant="secondary" onClick={() => void applySeed()} disabled={seeding}>
              <Sparkles className="h-3.5 w-3.5" />
              {seeding ? 'Загружаем…' : 'Загрузить демо-записи'}
            </Button>
            <Button variant="dangerGhost" onClick={() => setSeedRemoveOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" />
              Удалить демо-записи
            </Button>
          </div>
        </Section>

        {/* О приложении */}
        <Section icon={Database} title="О приложении" text="Кинодневник — локальное десктоп-приложение. Данные не покидают компьютер; интернет нужен только для поиска по TMDB/OMDb.">
          <div className="rounded-lg border border-line bg-surface p-5">
            <dl className="space-y-2.5 text-[13px]">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-faint">Версия</dt>
                <dd className="text-fg tnum">{info.data ? `${info.data.version} · Electron ${info.data.electron}` : '…'}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="shrink-0 text-faint">Файл базы</dt>
                <dd className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-[12px] text-fg selectable">{info.data?.dbPath ?? '…'}</span>
                  <button type="button" onClick={() => void copyDbPath()} className="rounded p-1 text-faint hover:bg-surface2 hover:text-fg" title="Скопировать путь">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-faint">Горячие клавиши</dt>
                <dd className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1.5 text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Kbd>Ctrl</Kbd>
                    <Kbd>K</Kbd> поиск и команды
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Kbd>Ctrl</Kbd>
                    <Kbd>N</Kbd> новая запись
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Kbd>Esc</Kbd> закрыть
                  </span>
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex items-center gap-3 border-t border-line pt-4 text-[12.5px] text-muted">
              <RefreshCw className="h-3.5 w-3.5 text-faint" />
              Резервная копия создаётся автоматически при закрытии приложения.
            </div>
          </div>
        </Section>
      </div>

      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} />

      <ConfirmDialog
        open={!!restoreTarget}
        onClose={() => setRestoreTarget(null)}
        onConfirm={() => void restoreBackup()}
        title="Восстановить базу из резервной копии?"
        text="Текущие данные будут заменены содержимым копии, после чего приложение перезагрузится. Перед восстановлением текущее состояние тоже сохраняется в копию при выходе."
        confirmLabel="Восстановить"
        danger
        busy={busy}
      />

      <ConfirmDialog
        open={seedRemoveOpen}
        onClose={() => setSeedRemoveOpen(false)}
        onConfirm={() => void removeSeed()}
        title="Удалить демонстрационные записи?"
        text="Будут удалены только записи, добавленные кнопкой «Загрузить демо-записи», и созданные вместе с ними списки. Ваши записи не пострадают."
        confirmLabel="Удалить демо-записи"
        busy={busy}
      />

      <Dialog
        open={!!report}
        onClose={() => setReport(null)}
        title="Импорт завершён"
        width="max-w-[520px]"
        footer={
          <Button variant="primary" onClick={() => setReport(null)}>
            Готово
          </Button>
        }
      >
        {report && (
          <div className="space-y-4">
            <div className="text-[12px] text-faint">
              Формат:{' '}
              <span className="text-muted">
                {report.format === 'letterboxd-zip'
                  ? 'экспорт Letterboxd (ZIP)'
                  : report.format === 'letterboxd-csv'
                    ? 'CSV Letterboxd'
                    : report.format === 'json'
                      ? 'JSON-бэкап'
                      : 'CSV'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <ReportCell label="Записей" value={report.titles} />
              <ReportCell label="Просмотров" value={report.entries} />
              <ReportCell label="Списков" value={report.lists} />
              <ReportCell label="Удалённых" value={report.deleted} />
              <ReportCell label="Пропущено" value={report.skipped} />
            </div>
            {report.errors.length > 0 && (
              <div>
                <div className="mb-1.5 text-[12.5px] font-medium text-fg">Замечания</div>
                <ul className="max-h-[180px] space-y-1 overflow-y-auto rounded-md border border-line bg-surface2/40 p-3 text-[12px] leading-snug text-muted scroll-thin">
                  {report.errors.map((e, i) => (
                    <li key={i}>· {e}</li>
                  ))}
                </ul>
              </div>
            )}
            {report.errors.length === 0 && (
              <p className="text-[13px] text-muted">Импорт прошёл без замечаний. Дубликаты (по TMDB/IMDb ID или названию и году) пропущены.</p>
            )}
          </div>
        )}
      </Dialog>
    </div>
  )
}

function Section({
  icon: Icon,
  title,
  text,
  children
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  text: string
  children: ReactNode
}) {
  return (
    <section className="grid gap-4 border-b border-line py-8 first:pt-2 last:border-0 md:grid-cols-[240px_1fr] md:gap-10">
      <div>
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-faint" />
          <h2 className="font-display text-[18px] font-semibold leading-tight">{title}</h2>
        </div>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{text}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

function ReportCell({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-line bg-surface2/40 px-3 py-2.5 text-center">
      <div className="font-display text-[22px] font-semibold leading-none text-fg tnum">{value}</div>
      <div className="mt-1.5 text-[11.5px] text-faint">{label}</div>
    </div>
  )
}

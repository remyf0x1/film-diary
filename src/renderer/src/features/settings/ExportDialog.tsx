import { FileDown } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ExportFormat, ExportScope, LibraryFilter, SortSpec } from '@shared/types'
import { Dialog } from '@/components/ui/dialog'
import { Button, Select } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { api, useLists } from '@/lib/queries'
import { cn } from '@/lib/format'
import { errorMessage } from '@/lib/hooks'

const FORMATS: { value: ExportFormat; title: string; hint: string }[] = [
  { value: 'md', title: 'Markdown', hint: 'Красиво оформленный документ: таблица, разделы, оценки звёздами' },
  { value: 'xlsx', title: 'Excel', hint: 'Листы «Фильмы», «Просмотры», «Списки», «Статистика» с форматированием' },
  { value: 'json', title: 'JSON', hint: 'Полный бэкап: записи, просмотры, сезоны и списки — для импорта' },
  { value: 'csv', title: 'CSV', hint: 'Таблица для других программ, по строке на просмотр' },
  { value: 'txt', title: 'Текст', hint: 'Простой читаемый список с рецензиями' },
  { value: 'letterboxd', title: 'Letterboxd (ZIP)', hint: 'watched.csv, diary.csv, ratings.csv, reviews.csv, watchlist.csv и lists/ — для импорта в Letterboxd' }
]

export function ExportDialog({
  open,
  onClose,
  filter,
  sort
}: {
  open: boolean
  onClose: () => void
  filter?: LibraryFilter
  sort?: SortSpec
}) {
  const { toast } = useToast()
  const lists = useLists()
  const [format, setFormat] = useState<ExportFormat>('md')
  const [scope, setScope] = useState<'all' | 'list' | 'filter'>(filter ? 'filter' : 'all')
  const [listId, setListId] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setScope(filter ? 'filter' : 'all')
    setListId(lists.data?.[0]?.id ?? '')
  }, [open, filter, lists.data])

  const run = async () => {
    let payload: ExportScope
    if (scope === 'list') {
      if (!listId) return
      payload = { type: 'list', listId }
    } else if (scope === 'filter') {
      payload = { type: 'filter', filter: filter ?? {}, sort }
    } else {
      payload = { type: 'all' }
    }
    setBusy(true)
    try {
      const res = await api.exporter.run(format, payload)
      if (res) {
        toast({ title: `Экспортировано записей: ${res.count}`, description: res.path, variant: 'success', duration: 8000 })
        onClose()
      }
    } catch (err) {
      toast({ title: 'Не удалось экспортировать', description: errorMessage(err), variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Экспорт"
      description="Выберите, что и в каком формате сохранить. Файл можно положить в любую папку."
      width="max-w-[600px]"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={() => void run()} disabled={busy || (scope === 'list' && !listId)}>
            <FileDown className="h-4 w-4" />
            {busy ? 'Сохраняем…' : 'Экспортировать'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <div className="mb-2 text-[12.5px] font-medium">Что экспортировать</div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={cn(
                'h-8 rounded-md border px-3 text-[13px] font-medium transition-colors',
                scope === 'all' ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-fg'
              )}
            >
              Всю библиотеку
            </button>
            <button
              type="button"
              onClick={() => setScope('list')}
              className={cn(
                'h-8 rounded-md border px-3 text-[13px] font-medium transition-colors',
                scope === 'list' ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-fg'
              )}
            >
              Выбранный список
            </button>
            {filter && (
              <button
                type="button"
                onClick={() => setScope('filter')}
                className={cn(
                  'h-8 rounded-md border px-3 text-[13px] font-medium transition-colors',
                  scope === 'filter' ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-fg'
                )}
              >
                Текущую выборку библиотеки
              </button>
            )}
          </div>
          {scope === 'list' && (
            <Select value={listId} onChange={(e) => setListId(e.target.value)} className="mt-3">
              {(lists.data ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.count})
                </option>
              ))}
            </Select>
          )}
          {scope === 'filter' && (
            <p className="mt-2 text-[12px] text-faint">Будут экспортированы записи, подходящие под активные фильтры и сортировку библиотеки.</p>
          )}
        </div>

        <div>
          <div className="mb-2 text-[12.5px] font-medium">Формат</div>
          <div className="max-h-[42vh] space-y-1.5 overflow-y-auto pr-1 scroll-thin">
            {FORMATS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setFormat(f.value)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                  format === f.value ? 'border-accent bg-accent-soft/60' : 'border-line hover:border-line-strong hover:bg-surface2/50'
                )}
              >
                <span
                  className={cn(
                    'mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border',
                    format === f.value ? 'border-accent' : 'border-line-strong'
                  )}
                >
                  {format === f.value && <span className="h-2 w-2 rounded-full bg-accent" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-medium text-fg">{f.title}</span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-muted">{f.hint}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  )
}

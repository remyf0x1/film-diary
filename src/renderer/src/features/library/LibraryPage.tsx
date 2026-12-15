import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  LayoutGrid,
  Plus,
  Rows3,
  Search,
  SlidersHorizontal,
  Table2
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { LibraryFilter, SortKey, SortSpec, TitleCard as TitleCardType, TitleKind, ViewMode, WatchStatus } from '@shared/types'
import { KIND_LABELS, STATUS_LABELS } from '@shared/labels'
import { TitleCard, TitleCardSkeleton } from '@/components/film/TitleCard'
import { Poster } from '@/components/film/Poster'
import { RatingInline } from '@/components/ui/rating'
import { Button, Chip, EmptyState, Input, Segmented, Select, Switch } from '@/components/ui/primitives'
import { useUI } from '@/app/UIContext'
import { ExportDialog } from '@/features/settings/ExportDialog'
import { api, useFacets, useLists, useSettings, useTitles } from '@/lib/queries'
import { cn, displayTitle, formatRuntime, kindLabel, ratingText, relativeDay, pluralRu } from '@/lib/format'

const SORT_LABELS: Record<SortKey, string> = {
  recent: 'По дате просмотра',
  added: 'По дате добавления',
  rating: 'По оценке',
  title: 'По названию',
  year: 'По году выпуска',
  runtime: 'По длительности',
  entries: 'По числу просмотров'
}

const DECADES = ['2020-е', '2010-е', '2000-е', '1990-е', '1980-е', '1970-е', '1960-е', '1950-е']

export function LibraryPage() {
  const ui = useUI()
  const [params, setParams] = useSearchParams()
  const facets = useFacets()
  const lists = useLists()
  const settings = useSettings()
  const qc = useQueryClient()
  const [exportOpen, setExportOpen] = useState(false)

  const view: ViewMode = settings.data?.libraryView ?? 'grid'
  const setView = (next: ViewMode) => {
    void api.settings.set({ libraryView: next }).then((s) => qc.setQueryData(['settings'], s))
  }

  const filter = useMemo<LibraryFilter>(() => {
    const f: LibraryFilter = {}
    const get = (k: string) => params.get(k) ?? undefined
    if (get('q')) f.q = get('q')
    if (get('kind')) f.kinds = get('kind')!.split(',').filter(Boolean) as TitleKind[]
    if (get('genre')) f.genre = get('genre')
    if (get('decade')) f.decade = get('decade')
    if (get('yearFrom')) f.yearFrom = Number(get('yearFrom'))
    if (get('yearTo')) f.yearTo = Number(get('yearTo'))
    if (get('ratingMin')) f.ratingMin = Number(get('ratingMin'))
    if (get('ratingMax')) f.ratingMax = Number(get('ratingMax'))
    if (get('director')) f.director = get('director')
    if (get('actor')) f.actor = get('actor')
    if (get('country')) f.country = get('country')
    if (get('tag')) f.tag = get('tag')
    if (get('list')) f.listId = get('list')
    if (get('status')) f.statuses = get('status')!.split(',').filter(Boolean) as WatchStatus[]
    if (get('mood')) f.mood = get('mood')
    if (get('unwatched') === '1') f.unwatchedOnly = true
    return f
  }, [params])

  const sort: SortSpec = useMemo(() => {
    const key = (params.get('sort') as SortKey) || 'added'
    const dir = params.get('dir') === 'asc' ? 'asc' : 'desc'
    return { key, dir }
  }, [params])

  const titles = useTitles(filter, sort)

  const update = (patch: Record<string, string | undefined>) => {
    // функциональная форма: не теряем изменения, если debounce поиска сработал после смены другого фильтра
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(patch)) {
          if (v == null || v === '') next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true }
    )
  }

  const [searchText, setSearchText] = useState(params.get('q') ?? '')
  useEffect(() => {
    setSearchText(params.get('q') ?? '')
  }, [params.get('q')])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if ((params.get('q') ?? '') !== searchText) update({ q: searchText || undefined })
    }, 280)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText])

  const activeFilters = countFilters(filter)
  const clearAll = () => {
    const next = new URLSearchParams()
    if (params.get('sort')) next.set('sort', params.get('sort')!)
    if (params.get('dir')) next.set('dir', params.get('dir')!)
    setParams(next, { replace: true })
    setSearchText('')
  }

  const cards = titles.data ?? []
  const loading = titles.isLoading
  const setSort = (key: SortKey) => {
    if (sort.key === key) update({ sort: key, dir: sort.dir === 'desc' ? 'asc' : 'desc' })
    else update({ sort: key, dir: key === 'title' ? 'asc' : 'desc' })
  }

  return (
    <div className="pb-6">
      <div className="mb-6 flex items-end justify-between gap-6">
        <div>
          <div className="overline-label mb-1.5">Архив</div>
          <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">Библиотека</h1>
          <p className="mt-1.5 text-[13.5px] text-muted tnum">
            {loading ? 'Загружаем…' : `${cards.length} ${pluralRu(cards.length, 'запись', 'записи', 'записей')}${activeFilters ? ' по выбранным фильтрам' : ''}`}
          </p>
        </div>
        <div className="flex items-center gap-2 pb-1">
          <Button variant="secondary" size="sm" className="h-9" onClick={() => setExportOpen(true)} title="Экспортировать текущую выборку">
            <Download className="h-3.5 w-3.5" />
            Экспорт
          </Button>
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'grid', label: <LayoutGrid className="h-3.5 w-3.5" />, title: 'Сетка постеров' },
              { value: 'list', label: <Rows3 className="h-3.5 w-3.5" />, title: 'Список' },
              { value: 'table', label: <Table2 className="h-3.5 w-3.5" />, title: 'Таблица' }
            ]}
          />
        </div>
      </div>

      {/* Панель поиска и фильтров */}
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <div className="relative w-[280px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <Input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Название, режиссёр, актёр, жанр…"
            className="pl-8.5"
          />
        </div>
        <FilterPanel filter={filter} update={update} activeCount={activeFilters} onClear={clearAll} />
        <div className="ml-auto flex items-center gap-2">
          <SortControl sort={sort} onChange={setSort} />
        </div>
      </div>

      {/* Быстрые фильтры по типу */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <Chip active={!filter.kinds?.length} onClick={() => update({ kind: undefined })}>
          Все типы
        </Chip>
        {(Object.keys(KIND_LABELS) as TitleKind[]).map((k) => {
          const active = filter.kinds?.includes(k) ?? false
          return (
            <Chip
              key={k}
              active={active}
              onClick={() => {
                const cur = filter.kinds ?? []
                const next = active ? cur.filter((x) => x !== k) : [...cur, k]
                update({ kind: next.join(',') || undefined })
              }}
            >
              {KIND_LABELS[k]}
            </Chip>
          )
        })}
      </div>

      {/* Активные фильтры */}
      {activeFilters > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-1.5">
          {describeFilters(filter, lists.data ?? []).map((item) => (
            <Chip key={item.key} onRemove={() => update({ [item.key]: undefined })}>
              {item.label}
            </Chip>
          ))}
          <button type="button" onClick={clearAll} className="ml-1 text-[12px] font-medium text-muted hover:text-accent">
            Сбросить всё
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-3 gap-x-5 gap-y-7 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
          {Array.from({ length: 12 }).map((_, i) => (
            <TitleCardSkeleton key={i} />
          ))}
        </div>
      ) : cards.length === 0 ? (
        activeFilters > 0 || filter.q ? (
          <EmptyState
            icon={Search}
            title="Ничего не найдено"
            text="Попробуйте изменить запрос или сбросить часть фильтров — в библиотеке точно есть что-то подходящее."
            action={
              <Button variant="secondary" onClick={clearAll}>
                Сбросить фильтры
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Plus}
            title="Здесь пока ничего нет"
            text="Нажмите «Новая запись» или Ctrl+N — поиск по TMDB заполнит карточку за секунду, а постер сохранится локально."
            action={
              <Button variant="primary" onClick={ui.openNewTitle}>
                <Plus className="h-4 w-4" />
                Новая запись
              </Button>
            }
          />
        )
      ) : view === 'grid' ? (
        <div className="grid grid-cols-3 gap-x-5 gap-y-7 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
          {cards.map((c) => (
            <TitleCard key={c.id} card={c} draggable />
          ))}
        </div>
      ) : view === 'list' ? (
        <ListView cards={cards} />
      ) : (
        <TableView cards={cards} sort={sort} onSort={setSort} />
      )}

      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} filter={filter} sort={sort} />
    </div>
  )
}

function countFilters(f: LibraryFilter): number {
  let n = 0
  if (f.genre) n++
  if (f.decade) n++
  if (f.yearFrom != null) n++
  if (f.yearTo != null) n++
  if (f.ratingMin != null) n++
  if (f.ratingMax != null) n++
  if (f.director) n++
  if (f.actor) n++
  if (f.country) n++
  if (f.tag) n++
  if (f.listId) n++
  if (f.statuses?.length) n++
  if (f.mood) n++
  if (f.unwatchedOnly) n++
  if (f.kinds?.length) n++
  return n
}

function describeFilters(f: LibraryFilter, lists: { id: string; name: string }[]): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = []
  if (f.kinds?.length) out.push({ key: 'kind', label: `Тип: ${f.kinds.map((k) => KIND_LABELS[k]).join(', ')}` })
  if (f.genre) out.push({ key: 'genre', label: `Жанр: ${f.genre}` })
  if (f.decade) out.push({ key: 'decade', label: `Десятилетие: ${f.decade}` })
  if (f.yearFrom != null) out.push({ key: 'yearFrom', label: `Год от ${f.yearFrom}` })
  if (f.yearTo != null) out.push({ key: 'yearTo', label: `Год до ${f.yearTo}` })
  if (f.ratingMin != null) out.push({ key: 'ratingMin', label: `Оценка ≥ ${f.ratingMin}` })
  if (f.ratingMax != null) out.push({ key: 'ratingMax', label: `Оценка ≤ ${f.ratingMax}` })
  if (f.director) out.push({ key: 'director', label: `Режиссёр: ${f.director}` })
  if (f.actor) out.push({ key: 'actor', label: `Актёр: ${f.actor}` })
  if (f.country) out.push({ key: 'country', label: `Страна: ${f.country}` })
  if (f.tag) out.push({ key: 'tag', label: `Тег: ${f.tag}` })
  if (f.listId) out.push({ key: 'list', label: `Список: ${lists.find((l) => l.id === f.listId)?.name ?? f.listId}` })
  if (f.statuses?.length) out.push({ key: 'status', label: `Статус: ${f.statuses.map((s) => STATUS_LABELS[s]).join(', ')}` })
  if (f.mood) out.push({ key: 'mood', label: `Настроение: ${f.mood}` })
  if (f.unwatchedOnly) out.push({ key: 'unwatched', label: 'Только непросмотренные' })
  return out
}

function SortControl({ sort, onChange }: { sort: SortSpec; onChange: (key: SortKey) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <Select value={sort.key} onChange={(e) => onChange(e.target.value as SortKey)} className="w-[190px]" aria-label="Сортировка">
        {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
          <option key={k} value={k}>
            {SORT_LABELS[k]}
          </option>
        ))}
      </Select>
      <Button
        variant="secondary"
        size="icon"
        title={sort.dir === 'desc' ? 'По убыванию' : 'По возрастанию'}
        onClick={() => onChange(sort.key)}
      >
        {sort.dir === 'desc' ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
      </Button>
    </div>
  )
}

function FilterPanel({
  filter,
  update,
  activeCount,
  onClear
}: {
  filter: LibraryFilter
  update: (patch: Record<string, string | undefined>) => void
  activeCount: number
  onClear: () => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const facets = useFacets()
  const lists = useLists()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex h-9 items-center gap-2 rounded-md border px-3 text-[13.5px] font-medium transition-colors duration-150',
          open || activeCount > 0
            ? 'border-accent/60 bg-accent-soft text-accent'
            : 'border-line bg-surface text-fg hover:border-line-strong hover:bg-surface2'
        )}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        Фильтры
        {activeCount > 0 && (
          <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold text-accent-fg tnum">
            {activeCount}
          </span>
        )}
      </button>
      {open && (
        <div className="anim-pop absolute left-0 top-full z-40 mt-2 w-[560px] rounded-xl p-4 pop">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-muted">Жанр</span>
              <Select value={filter.genre ?? ''} onChange={(e) => update({ genre: e.target.value || undefined })}>
                <option value="">Любой</option>
                {(facets.data?.genres ?? []).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-muted">Режиссёр</span>
              <Select value={filter.director ?? ''} onChange={(e) => update({ director: e.target.value || undefined })}>
                <option value="">Любой</option>
                {(facets.data?.directors ?? []).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-muted">Страна</span>
              <Select value={filter.country ?? ''} onChange={(e) => update({ country: e.target.value || undefined })}>
                <option value="">Любая</option>
                {(facets.data?.countries ?? []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-muted">Десятилетие</span>
              <Select value={filter.decade ?? ''} onChange={(e) => update({ decade: e.target.value || undefined })}>
                <option value="">Любое</option>
                {DECADES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-muted">Год от</span>
                <Input
                  inputMode="numeric"
                  value={filter.yearFrom ?? ''}
                  onChange={(e) => update({ yearFrom: e.target.value.replace(/\D/g, '').slice(0, 4) || undefined })}
                  placeholder={facets.data?.yearMin ? String(facets.data.yearMin) : '—'}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-muted">Год до</span>
                <Input
                  inputMode="numeric"
                  value={filter.yearTo ?? ''}
                  onChange={(e) => update({ yearTo: e.target.value.replace(/\D/g, '').slice(0, 4) || undefined })}
                  placeholder={facets.data?.yearMax ? String(facets.data.yearMax) : '—'}
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-muted">Оценка от</span>
                <Select value={filter.ratingMin ?? ''} onChange={(e) => update({ ratingMin: e.target.value || undefined })}>
                  <option value="">Любая</option>
                  {[9, 8, 7, 6, 5, 4, 3, 2, 1].map((v) => (
                    <option key={v} value={v}>
                      ≥ {v}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-muted">Оценка до</span>
                <Select value={filter.ratingMax ?? ''} onChange={(e) => update({ ratingMax: e.target.value || undefined })}>
                  <option value="">Без ограничения</option>
                  {[10, 9, 8, 7, 6, 5, 4, 3, 2].map((v) => (
                    <option key={v} value={v}>
                      ≤ {v}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-muted">Тег</span>
              <Select value={filter.tag ?? ''} onChange={(e) => update({ tag: e.target.value || undefined })}>
                <option value="">Любой</option>
                {(facets.data?.tags ?? []).map((tg) => (
                  <option key={tg} value={tg}>
                    {tg}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-muted">Список</span>
              <Select value={filter.listId ?? ''} onChange={(e) => update({ list: e.target.value || undefined })}>
                <option value="">Любой</option>
                {(lists.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </label>
          </div>

          <div className="mt-4">
            <div className="mb-1.5 text-[12px] font-medium text-muted">Статус</div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(STATUS_LABELS) as WatchStatus[]).map((s) => {
                const active = filter.statuses?.includes(s) ?? false
                return (
                  <Chip
                    key={s}
                    active={active}
                    onClick={() => {
                      const cur = filter.statuses ?? []
                      const next = active ? cur.filter((x) => x !== s) : [...cur, s]
                      update({ status: next.join(',') || undefined })
                    }}
                  >
                    {STATUS_LABELS[s]}
                  </Chip>
                )
              })}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-line pt-3.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-muted">
              <Switch checked={!!filter.unwatchedOnly} onChange={(v) => update({ unwatched: v ? '1' : undefined })} />
              Только непросмотренные
            </label>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={onClear}>
                Сбросить
              </Button>
              <Button variant="primary" size="sm" onClick={() => setOpen(false)}>
                Готово
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ListView({ cards }: { cards: TitleCardType[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      {cards.map((c, i) => (
        <Link
          key={c.id}
          to={`/title/${c.id}`}
          className={cn(
            'group flex items-center gap-4 px-4 py-2.5 transition-colors hover:bg-surface2/50',
            i > 0 && 'border-t border-line'
          )}
        >
          <div className="w-9 shrink-0">
            <Poster title={c} posterPath={c.posterPath} accentColor={c.accentColor} compact />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-medium text-fg group-hover:text-accent">{displayTitle(c)}</div>
            <div className="mt-0.5 truncate text-[12px] text-muted tnum">
              {[c.year, kindLabel(c.kind), c.director, c.runtimeMin ? formatRuntime(c.runtimeMin) : null].filter(Boolean).join(' · ')}
            </div>
          </div>
          <div className="hidden shrink-0 text-right text-[12px] text-muted md:block">
            {c.lastWatched ? (
              <>
                <div className="tnum">{relativeDay(c.lastWatched)}</div>
                <div className="text-[11px] text-faint">
                  {c.entryCount} {pluralRu(c.entryCount, 'просмотр', 'просмотра', 'просмотров')}
                </div>
              </>
            ) : (
              <span className="text-faint">не смотрели</span>
            )}
          </div>
          <div className="flex w-12 shrink-0 items-center justify-end gap-1 text-[13px] font-semibold text-fg tnum">
            {c.rating != null ? (
              <>
                <span className="text-accent">★</span>
                {ratingText(c.rating)}
              </>
            ) : (
              <span className="text-faint">—</span>
            )}
          </div>
        </Link>
      ))}
    </div>
  )
}

function TableView({
  cards,
  sort,
  onSort
}: {
  cards: TitleCardType[]
  sort: SortSpec
  onSort: (key: SortKey) => void
}) {
  const cols: { key: SortKey; label: string; className?: string }[] = [
    { key: 'title', label: 'Название' },
    { key: 'year', label: 'Год', className: 'w-[72px]' },
    { key: 'rating', label: 'Оценка', className: 'w-[86px]' },
    { key: 'recent', label: 'Просмотрено', className: 'w-[130px]' },
    { key: 'entries', label: 'Раз', className: 'w-[56px]' },
    { key: 'runtime', label: 'Длительность', className: 'w-[110px]' }
  ]
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <table className="w-full table-fixed border-collapse text-left">
        <thead>
          <tr className="border-b border-line bg-surface2/50">
            {cols.map((c) => (
              <th key={c.key} className={cn('px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint', c.className)}>
                <button
                  type="button"
                  onClick={() => onSort(c.key)}
                  className={cn('inline-flex items-center gap-1 transition-colors hover:text-fg', sort.key === c.key && 'text-fg')}
                >
                  {c.label}
                  {sort.key === c.key ? (
                    sort.dir === 'desc' ? (
                      <ArrowDown className="h-3 w-3" />
                    ) : (
                      <ArrowUp className="h-3 w-3" />
                    )
                  ) : (
                    <ArrowUpDown className="h-3 w-3 opacity-40" />
                  )}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cards.map((c) => (
            <tr key={c.id} className="group border-b border-line last:border-0 hover:bg-surface2/40">
              <td className="px-4 py-2.5">
                <Link to={`/title/${c.id}`} className="flex items-center gap-3">
                  <div className="w-7 shrink-0">
                    <Poster title={c} posterPath={c.posterPath} accentColor={c.accentColor} compact />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-medium text-fg group-hover:text-accent">{displayTitle(c)}</div>
                    <div className="truncate text-[11.5px] text-faint">
                      {kindLabel(c.kind)}
                      {c.director ? ` · ${c.director}` : ''}
                    </div>
                  </div>
                </Link>
              </td>
              <td className="px-4 py-2.5 text-[13px] text-muted tnum">{c.year ?? '—'}</td>
              <td className="px-4 py-2.5">
                {c.rating != null ? (
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-fg tnum">
                    <RatingInline value={c.rating} />
                    {ratingText(c.rating)}
                  </span>
                ) : (
                  <span className="text-[13px] text-faint">—</span>
                )}
              </td>
              <td className="px-4 py-2.5 text-[12.5px] text-muted tnum">{c.lastWatched ? relativeDay(c.lastWatched) : '—'}</td>
              <td className="px-4 py-2.5 text-[13px] text-muted tnum">{c.entryCount || '—'}</td>
              <td className="px-4 py-2.5 text-[12.5px] text-muted tnum">{c.runtimeMin ? formatRuntime(c.runtimeMin) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

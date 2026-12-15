import { CalendarRange, ChartColumn } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, EmptyState, Input, PageHeader, Segmented, Skeleton } from '@/components/ui/primitives'
import {
  ActivityChart,
  BarList,
  DecadeBars,
  EmptyHint,
  Heatmap,
  Panel,
  RatingHistogram,
  StatCard,
  TitleRefRow
} from './components'
import { useStats } from '@/lib/queries'
import { addDays, cn, formatDateRu, formatDurationLong, pluralRu, todayISO } from '@/lib/format'

type Preset = 'week' | 'month' | 'year' | 'all' | 'custom'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function rangeFor(preset: Preset, today: string): { from: string; to: string } {
  if (preset === 'week') return { from: addDays(today, -6), to: today }
  if (preset === 'month') {
    const [y, m] = today.split('-').map(Number)
    const last = new Date(y, m, 0).getDate()
    return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}` }
  }
  if (preset === 'year') {
    const y = today.slice(0, 4)
    return { from: `${y}-01-01`, to: `${y}-12-31` }
  }
  if (preset === 'all') return { from: '1970-01-01', to: today }
  return { from: addDays(today, -29), to: today }
}

const PRESET_LABELS: Record<Preset, string> = {
  week: 'Неделя',
  month: 'Месяц',
  year: 'Год',
  all: 'Всё время',
  custom: 'Диапазон'
}

export function StatsPage() {
  const navigate = useNavigate()
  const today = todayISO()
  const [preset, setPreset] = useState<Preset>('month')
  const [customFrom, setCustomFrom] = useState(addDays(today, -29))
  const [customTo, setCustomTo] = useState(today)

  const range = useMemo(() => {
    if (preset === 'custom') {
      return customFrom <= customTo ? { from: customFrom, to: customTo } : { from: customTo, to: customFrom }
    }
    return rangeFor(preset, today)
  }, [preset, customFrom, customTo, today])

  const stats = useStats(range.from, range.to)
  const data = stats.data
  const showDelta = preset !== 'all' && preset !== 'custom'

  const toLibrary = (params: Record<string, string>) => {
    const sp = new URLSearchParams(params)
    navigate(`/library?${sp.toString()}`)
  }

  return (
    <div className="pb-6">
      <PageHeader
        overline="Аналитика"
        title="Статистика"
        subtitle="Цифры, которые складываются из ваших вечеров. Нажмите на жанр, режиссёра или актёра — откроется отфильтрованная библиотека."
      />

      {/* Выбор периода */}
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <Segmented
          value={preset}
          onChange={setPreset}
          options={(Object.keys(PRESET_LABELS) as Preset[]).map((p) => ({ value: p, label: PRESET_LABELS[p] }))}
        />
        {preset === 'custom' && (
          <div className="flex items-center gap-2">
            <Input type="date" value={customFrom} max={today} onChange={(e) => setCustomFrom(e.target.value)} className="h-8 w-[140px] text-[12.5px]" />
            <span className="text-[12px] text-faint">—</span>
            <Input type="date" value={customTo} max={today} onChange={(e) => setCustomTo(e.target.value)} className="h-8 w-[140px] text-[12.5px]" />
          </div>
        )}
        <span className="ml-auto text-[12.5px] text-faint tnum">
          {formatDateRu(range.from)} — {formatDateRu(range.to)}
        </span>
      </div>

      {stats.isLoading || !data ? (
        <StatsSkeleton />
      ) : data.totals.entries === 0 && preset !== 'all' ? (
        <EmptyState
          icon={ChartColumn}
          title="За этот период ничего нет"
          text="Выберите другой период или отметьте просмотр — статистика появится сразу."
          action={
            <Button variant="secondary" onClick={() => setPreset('all')}>
              <CalendarRange className="h-4 w-4" />
              Показать за всё время
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          {/* KPI */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard
              label="Просмотров"
              value={data.totals.entries}
              delta={showDelta ? { current: data.totals.entries, previous: data.prevTotals.entries } : null}
              sub={
                showDelta
                  ? data.prevTotals.entries > 0
                    ? `в прошлом периоде — ${data.prevTotals.entries}`
                    : 'прошлый период пуст'
                  : `${data.totals.rewatches} ${pluralRu(data.totals.rewatches, 'пересмотр', 'пересмотра', 'пересмотров')}`
              }
            />
            <StatCard
              label="Время просмотра"
              value={formatDurationLong(data.totals.minutes)}
              delta={showDelta ? { current: data.totals.minutes, previous: data.prevTotals.minutes } : null}
              sub={data.totals.minutes >= 60 ? `${Math.round((data.totals.minutes / 60) * 10) / 10} ч` : 'меньше часа'}
            />
            <StatCard
              label="Средняя оценка"
              value={data.totals.avgRating != null ? data.totals.avgRating.toFixed(2).replace(/0$/, '').replace(/\.$/, '') : '—'}
              delta={
                showDelta && data.totals.avgRating != null && data.prevTotals.avgRating != null
                  ? { current: data.totals.avgRating, previous: data.prevTotals.avgRating, mode: 'points', suffix: '' }
                  : null
              }
              sub={`${data.totals.ratedCount} ${pluralRu(data.totals.ratedCount, 'оценка', 'оценки', 'оценок')}`}
            />
            <StatCard
              label="Уникальных записей"
              value={data.totals.titles}
              sub={`${data.totals.movies} ${pluralRu(data.totals.movies, 'фильм', 'фильма', 'фильмов')} · ${data.totals.series} ${pluralRu(data.totals.series, 'сериал', 'сериала', 'сериалов')}${data.totals.episodes > 0 ? ` · ${data.totals.episodes} эп.` : ''}`}
            />
          </div>

          {/* Статусы записей: просмотрено / смотрю / хочу посмотреть / удалено */}
          <Panel
            title="Статусы записей"
            subtitle="Сколько записей сейчас в каждом статусе и что изменилось за выбранный период"
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <StatusTile label="Просмотрено" value={data.statusCounts.completed} sub="сейчас в библиотеке" />
              <StatusTile label="Смотрю" value={data.statusCounts.watching} sub="сейчас в библиотеке" />
              <StatusTile label="Хочу посмотреть" value={data.statusCounts.planned} sub={`+${data.statusCounts.plannedAddedInPeriod} за период`} />
              <StatusTile label="Отложено" value={data.statusCounts.postponed} sub="сейчас в библиотеке" />
              <StatusTile label="Брошено" value={data.statusCounts.dropped} sub="сейчас в библиотеке" />
              <StatusTile
                label="Удалено"
                value={data.statusCounts.deletedTotal}
                sub={`${data.statusCounts.deletedInPeriod} за период`}
                tone="danger"
              />
            </div>
            {data.deletedInPeriod.length > 0 && (
              <div className="mt-4 border-t border-line pt-3.5">
                <div className="overline-label mb-2">Удалено за период</div>
                <div className="flex flex-wrap gap-1.5">
                  {data.deletedInPeriod.slice(0, 10).map((d) => (
                    <span
                      key={d.id}
                      className="inline-flex h-6 items-center gap-1.5 rounded-full border border-line px-2.5 text-[12px] text-muted"
                      title={`${d.titleLocalized}${d.year ? ` (${d.year})` : ''} · удалено ${formatDateRu(d.deletedOn)}${d.rating != null ? ` · оценка была ${d.rating}` : ''}`}
                    >
                      <span className="text-faint">✕</span>
                      {d.titleLocalized}
                      {d.year ? ` (${d.year})` : ''}
                    </span>
                  ))}
                  {data.deletedInPeriod.length > 10 && (
                    <span className="inline-flex h-6 items-center px-1 text-[12px] text-faint">
                      и ещё {data.deletedInPeriod.length - 10}
                    </span>
                  )}
                </div>
              </div>
            )}
          </Panel>

          <ActivityChart data={data.activity} bucket={data.bucket} />

          <Heatmap days={data.heatmap} />

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Жанры" subtitle="По просмотрам за период — нажмите, чтобы отфильтровать">
              <BarList items={data.genres} onPick={(name) => toLibrary({ genre: name })} />
            </Panel>
            <Panel title="Распределение оценок" subtitle="Сколько раз вы ставили каждую оценку">
              <RatingHistogram data={data.ratings} />
            </Panel>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Режиссёры" subtitle="Топ за период · средняя оценка">
              <BarList
                items={data.directors.map((d) => ({ name: d.name, count: d.count, sub: d.avgRating != null ? `ср. ${d.avgRating}` : null }))}
                color="var(--success)"
                onPick={(name) => toLibrary({ director: name })}
              />
            </Panel>
            <Panel title="Актёры" subtitle="Чаще всего встречались в просмотренном">
              <BarList
                items={data.actors}
                color="color-mix(in oklab, var(--accent) 55%, var(--surface-2))"
                onPick={(name) => toLibrary({ actor: name })}
              />
            </Panel>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Десятилетия" subtitle="Когда были сняты просмотренные фильмы">
              <DecadeBars data={data.decades} onPick={(name) => toLibrary({ decade: name })} />
            </Panel>
            <Panel title="Страны" subtitle="Производство — нажмите, чтобы отфильтровать">
              <BarList items={data.countries} onPick={(name) => toLibrary({ country: name })} />
            </Panel>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Лучшее за период" subtitle="По вашим оценкам">
              {data.best.length ? (
                <div className="space-y-1">
                  {data.best.map((b) => (
                    <TitleRefRow key={`${b.id}-${b.watchedOn}`} item={b} />
                  ))}
                </div>
              ) : (
                <EmptyHint>За этот период оценок не было</EmptyHint>
              )}
            </Panel>
            <Panel title="Худшее за период" subtitle="Тоже полезно знать">
              {data.worst.length ? (
                <div className="space-y-1">
                  {data.worst.map((b) => (
                    <TitleRefRow key={`${b.id}-${b.watchedOn}`} item={b} />
                  ))}
                </div>
              ) : (
                <EmptyHint>За этот период оценок не было</EmptyHint>
              )}
            </Panel>
          </div>

          <Panel title="Рекорды" subtitle="За всё время ведения дневника">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <RecordTile
                label="Серия дней подряд"
                value={data.records.longestStreak ? `${data.records.longestStreak.days} ${pluralRu(data.records.longestStreak.days, 'день', 'дня', 'дней')}` : '—'}
                sub={
                  data.records.longestStreak
                    ? `${formatDateRu(data.records.longestStreak.from)} — ${formatDateRu(data.records.longestStreak.to)}`
                    : 'пока нет'
                }
              />
              <RecordTile
                label="Самый активный месяц"
                value={
                  data.records.mostActiveMonth
                    ? new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' })
                        .format(new Date(`${data.records.mostActiveMonth.month}-01T00:00:00`))
                        .replace(' г.', '')
                    : '—'
                }
                sub={data.records.mostActiveMonth ? `${data.records.mostActiveMonth.count} ${pluralRu(data.records.mostActiveMonth.count, 'просмотр', 'просмотра', 'просмотров')}` : 'пока нет'}
              />
              <RecordTile
                label="Любимый жанр"
                value={data.records.topGenre?.name ?? '—'}
                sub={data.records.topGenre ? `${data.records.topGenre.count} ${pluralRu(data.records.topGenre.count, 'просмотр', 'просмотра', 'просмотров')}` : 'пока нет'}
              />
              <RecordTile
                label="Любимый режиссёр"
                value={data.records.topDirector?.name ?? '—'}
                sub={data.records.topDirector ? `${data.records.topDirector.count} ${pluralRu(data.records.topDirector.count, 'просмотр', 'просмотра', 'просмотров')}` : 'пока нет'}
              />
            </div>
          </Panel>
        </div>
      )}
    </div>
  )
}

function StatusTile({
  label,
  value,
  sub,
  tone
}: {
  label: string
  value: number
  sub: string
  tone?: 'danger'
}) {
  return (
    <div className="rounded-lg border border-line bg-surface2/40 px-3.5 py-3">
      <div className="text-[11.5px] text-muted">{label}</div>
      <div className={cn('mt-1 font-display text-[24px] font-semibold leading-none tnum', tone === 'danger' && value > 0 ? 'text-danger' : 'text-fg')}>
        {value}
      </div>
      <div className="mt-1.5 text-[11.5px] text-faint">{sub}</div>
    </div>
  )
}

function RecordTile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface2/40 px-4 py-3.5">
      <div className="overline-label">{label}</div>
      <div className="mt-1.5 font-display text-[20px] font-semibold leading-tight text-fg">{value}</div>
      <div className="mt-1 text-[12px] text-faint tnum">{sub}</div>
    </div>
  )
}

function StatsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-lg border border-line bg-surface p-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-7 w-20" />
            <Skeleton className="mt-3 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-line bg-surface p-5">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="mt-4 h-[200px] w-full rounded-md" />
      </div>
      <div className="rounded-lg border border-line bg-surface p-5">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="mt-4 h-[110px] w-full rounded-md" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="rounded-lg border border-line bg-surface p-5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="mt-4 h-[180px] w-full rounded-md" />
          </div>
        ))}
      </div>
    </div>
  )
}

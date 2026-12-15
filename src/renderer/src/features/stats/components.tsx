import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import type { StatsTitleRef } from '@shared/types'
import { Link } from 'react-router-dom'
import { Poster } from '@/components/film/Poster'
import { cn, formatDateRu, pluralRu, ratingText } from '@/lib/format'

export function StatCard({
  label,
  value,
  sub,
  delta
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  delta?: { current: number; previous: number; suffix?: string; mode?: 'percent' | 'points' } | null
}) {
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="mt-1.5 font-display text-[28px] font-medium leading-none tracking-[-0.015em] text-fg tnum">{value}</div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-faint">
        {delta && <DeltaBadge {...delta} />}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  )
}

function DeltaBadge({
  current,
  previous,
  suffix = '',
  mode = 'percent'
}: {
  current: number
  previous: number
  suffix?: string
  mode?: 'percent' | 'points'
}) {
  if (previous === 0 && current === 0) return <span className="text-faint">без изменений</span>
  if (previous === 0) return <span className="font-medium text-success">новое за период</span>
  const diff = current - previous
  const pct = Math.round((diff / previous) * 100)
  const positive = mode === 'points' ? diff > 0.05 : diff > 0
  const negative = mode === 'points' ? diff < -0.05 : diff < 0
  if (!positive && !negative) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-muted">
        <Minus className="h-3 w-3" />
        столько же
      </span>
    )
  }
  const text = mode === 'points' ? `${Math.abs(diff).toFixed(1)}${suffix}` : `${Math.abs(pct)}%`
  return (
    <span className={cn('inline-flex items-center gap-0.5 font-semibold', positive ? 'text-success' : 'text-danger')}>
      {positive ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
      {positive ? '+' : '−'}
      {text}
    </span>
  )
}

const tooltipStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--line)',
  borderRadius: 8,
  fontSize: 12,
  color: 'var(--fg)',
  boxShadow: 'var(--shadow-pop)',
  padding: '8px 10px'
} as const

export function ActivityChart({
  data,
  bucket
}: {
  data: { key: string; label: string; count: number; minutes: number }[]
  bucket: 'day' | 'week' | 'month'
}) {
  const hasData = data.some((d) => d.count > 0)
  const bucketWord = bucket === 'day' ? 'по дням' : bucket === 'week' ? 'по неделям' : 'по месяцам'
  return (
    <div className="rounded-lg border border-line bg-surface p-5">
      <div className="mb-4 flex items-baseline justify-between">
        <div>
          <h2 className="font-display text-[19px] font-semibold leading-tight">Активность</h2>
          <p className="mt-0.5 text-[12px] text-faint">Просмотры {bucketWord}</p>
        </div>
      </div>
      <div className="relative h-[220px]">
        {!hasData && (
          <div className="absolute inset-0 z-10 flex items-center justify-center text-[13px] text-muted">
            В этом периоде просмотров нет
          </div>
        )}
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: -18, bottom: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="0" />
            <XAxis
              dataKey="label"
              tick={{ fill: 'var(--faint)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--line)' }}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={18}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: 'var(--faint)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={46}
            />
            <Tooltip
              cursor={{ fill: 'var(--surface-2)', opacity: 0.6 }}
              contentStyle={tooltipStyle}
              labelStyle={{ color: 'var(--muted)', marginBottom: 2 }}
              formatter={(value: unknown) => [`${value} ${pluralRu(Number(value), 'просмотр', 'просмотра', 'просмотров')}`, '']}
              separator=""
            />
            <Bar dataKey="count" fill="var(--accent)" radius={[3, 3, 0, 0]} maxBarSize={26} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export function Heatmap({ days }: { days: { date: string; count: number }[] }) {
  const weeks: ({ date: string; count: number } | null)[][] = []
  let current: ({ date: string; count: number } | null)[] = []
  if (days.length) {
    const first = new Date(`${days[0].date}T00:00:00`)
    const dow = (first.getDay() + 6) % 7
    for (let i = 0; i < dow; i++) current.push(null)
    for (const d of days) {
      current.push(d)
      if (current.length === 7) {
        weeks.push(current)
        current = []
      }
    }
    if (current.length) {
      while (current.length < 7) current.push(null)
      weeks.push(current)
    }
  }
  const monthNames = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
  const labels: (string | null)[] = weeks.map((w, i) => {
    const firstDay = w.find((d) => d)
    if (!firstDay) return null
    const m = new Date(`${firstDay.date}T00:00:00`).getMonth()
    const prev = i > 0 ? weeks[i - 1].find((d) => d) : null
    const prevM = prev ? new Date(`${prev.date}T00:00:00`).getMonth() : -1
    return m !== prevM ? monthNames[m] : null
  })

  const cellColor = (count: number) => {
    if (count <= 0) return 'var(--surface-2)'
    if (count === 1) return 'color-mix(in oklab, var(--accent) 30%, var(--surface-2))'
    if (count === 2) return 'color-mix(in oklab, var(--accent) 52%, var(--surface-2))'
    if (count === 3) return 'color-mix(in oklab, var(--accent) 74%, var(--surface-2))'
    return 'var(--accent)'
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-display text-[19px] font-semibold leading-tight">Календарь просмотров</h2>
          <p className="mt-0.5 text-[12px] text-faint">Последние 12 месяцев</p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-faint">
          меньше
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span key={lvl} className="h-[10px] w-[10px] rounded-[2px]" style={{ background: cellColor(lvl) }} />
          ))}
          больше
        </div>
      </div>
      <div className="overflow-x-auto pb-1 scroll-thin">
        <div className="inline-flex gap-[3px]">
          <div className="mr-1 flex flex-col gap-[3px] pt-[15px] text-[10px] leading-none text-faint">
            {['', 'Пн', '', 'Ср', '', 'Пт', ''].map((d, i) => (
              <span key={i} className="flex h-[11px] items-center">
                {d}
              </span>
            ))}
          </div>
          <div>
            <div className="flex gap-[3px] pb-1">
              {labels.map((label, i) => (
                <span key={i} className="h-[12px] w-[11px] whitespace-nowrap text-[10px] leading-none text-faint">
                  {label}
                </span>
              ))}
            </div>
            <div className="flex gap-[3px]">
              {weeks.map((week, wi) => (
                <div key={wi} className="flex flex-col gap-[3px]">
                  {week.map((day, di) => (
                    <div
                      key={di}
                      title={day ? `${formatDateRu(day.date)} — ${day.count} ${pluralRu(day.count, 'просмотр', 'просмотра', 'просмотров')}` : ''}
                      className="h-[11px] w-[11px] rounded-[2px] transition-transform duration-100 hover:scale-125"
                      style={{ background: day ? cellColor(day.count) : 'transparent' }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function Panel({
  title,
  subtitle,
  children,
  action,
  className
}: {
  title: string
  subtitle?: string
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('rounded-lg border border-line bg-surface p-5', className)}>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <div>
          <h2 className="font-display text-[19px] font-semibold leading-tight">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[12px] text-faint">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

/** Горизонтальные полосы с количеством; клик открывает отфильтрованную библиотеку. */
export function BarList({
  items,
  color = 'var(--accent)',
  onPick
}: {
  items: { name: string; count: number; sub?: string | null }[]
  color?: string
  onPick?: (name: string) => void
}) {
  const max = Math.max(1, ...items.map((i) => i.count))
  if (!items.length) return <p className="text-[13px] text-muted">Пока нет данных</p>
  return (
    <div className="space-y-2.5">
      {items.map((item) => (
        <button
          key={item.name}
          type="button"
          onClick={() => onPick?.(item.name)}
          className={cn('group block w-full text-left', onPick && 'cursor-pointer')}
          title={onPick ? `Показать в библиотеке: ${item.name}` : undefined}
        >
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate text-fg transition-colors group-hover:text-accent">{item.name}</span>
            <span className="shrink-0 text-[12px] text-muted tnum">
              {item.sub ? `${item.sub} · ` : ''}
              {item.count}
            </span>
          </div>
          <div className="mt-1 h-[5px] overflow-hidden rounded-full bg-surface2">
            <div
              className="h-full rounded-full transition-[width] duration-300 group-hover:brightness-110"
              style={{ width: `${Math.max(4, Math.round((item.count / max) * 100))}%`, background: color }}
            />
          </div>
        </button>
      ))}
    </div>
  )
}

export function RatingHistogram({ data }: { data: { bucket: string; count: number }[] }) {
  const has = data.some((d) => d.count > 0)
  return (
    <div className="relative h-[210px]">
      {!has && <div className="absolute inset-0 z-10 flex items-center justify-center text-[13px] text-muted">Оценок за период нет</div>}
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis
            dataKey="bucket"
            tick={{ fill: 'var(--faint)', fontSize: 10.5 }}
            axisLine={{ stroke: 'var(--line)' }}
            tickLine={false}
            interval={3}
          />
          <YAxis allowDecimals={false} tick={{ fill: 'var(--faint)', fontSize: 11 }} axisLine={false} tickLine={false} width={46} />
          <Tooltip
            cursor={{ fill: 'var(--surface-2)', opacity: 0.6 }}
            contentStyle={tooltipStyle}
            labelStyle={{ color: 'var(--muted)', marginBottom: 2 }}
            labelFormatter={(l) => `Оценка ${l}`}
            formatter={(value: unknown) => [`${value} ${pluralRu(Number(value), 'просмотр', 'просмотра', 'просмотров')}`, '']}
            separator=""
          />
          <Bar dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={18}>
            {data.map((d) => (
              <Cell key={d.bucket} fill={Number(d.bucket) >= 8 ? 'var(--accent)' : 'color-mix(in oklab, var(--accent) 55%, var(--surface-2))'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function DecadeBars({ data, onPick }: { data: { name: string; count: number }[]; onPick?: (name: string) => void }) {
  const has = data.some((d) => d.count > 0)
  return (
    <div className="relative h-[210px]">
      {!has && <div className="absolute inset-0 z-10 flex items-center justify-center text-[13px] text-muted">Нет данных за период</div>}
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis
            dataKey="name"
            tick={{ fill: 'var(--faint)', fontSize: 11 }}
            axisLine={{ stroke: 'var(--line)' }}
            tickLine={false}
            interval={0}
            tickFormatter={(v: string) => v.replace('-е', '')}
          />
          <YAxis allowDecimals={false} tick={{ fill: 'var(--faint)', fontSize: 11 }} axisLine={false} tickLine={false} width={46} />
          <Tooltip
            cursor={{ fill: 'var(--surface-2)', opacity: 0.6 }}
            contentStyle={tooltipStyle}
            labelStyle={{ color: 'var(--muted)', marginBottom: 2 }}
            formatter={(value: unknown) => [`${value} ${pluralRu(Number(value), 'просмотр', 'просмотра', 'просмотров')}`, '']}
            separator=""
          />
          <Bar
            dataKey="count"
            fill="var(--accent)"
            radius={[3, 3, 0, 0]}
            maxBarSize={30}
            cursor={onPick ? 'pointer' : undefined}
            onClick={(entry: unknown) => {
              const name = (entry as { name?: string })?.name
              if (name && onPick) onPick(name)
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function TitleRefRow({ item }: { item: StatsTitleRef }) {
  return (
    <Link to={`/title/${item.id}`} className="group flex items-center gap-3 rounded-md px-1.5 py-1.5 transition-colors hover:bg-surface2/60">
      <div className="w-8 shrink-0">
        <Poster
          title={{ titleLocalized: item.title, titleOriginal: item.title }}
          posterPath={item.posterPath}
          accentColor={item.accentColor}
          compact
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium text-fg group-hover:text-accent">{item.title}</div>
        <div className="text-[11.5px] text-faint tnum">{formatDateRu(item.watchedOn)}</div>
      </div>
      <div className="shrink-0 text-right font-display text-[16px] font-semibold text-fg tnum">{ratingText(item.rating)}</div>
    </Link>
  )
}

export function EmptyHint({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-[13px] text-muted">{children}</p>
}

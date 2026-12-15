import { ArrowRight, Bookmark, Clapperboard, Plus, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { TitleCard as TitleCardType } from '@shared/types'
import { TitleCard, TitleCardSkeleton } from '@/components/film/TitleCard'
import { Poster } from '@/components/film/Poster'
import { Button, EmptyState, SectionTitle } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { useUI } from '@/app/UIContext'
import { LogWatchDialog } from '@/features/title/LogWatchDialog'
import { api, useList, useStats, useTitles } from '@/lib/queries'
import { useRefreshAll } from '@/lib/hooks'
import {
  addDays,
  cn,
  displayTitle,
  formatDurationLong,
  formatRuntime,
  kindLabel,
  longDate,
  pluralRu,
  relativeDay,
  todayISO
} from '@/lib/format'

export function HomePage() {
  const navigate = useNavigate()
  const ui = useUI()
  const refresh = useRefreshAll()
  const { toast } = useToast()
  const today = todayISO()
  const titles = useTitles({}, { key: 'recent', dir: 'desc' })
  const stats = useStats(addDays(today, -29), today)
  const watchlist = useList('watchlist')
  const [watchTarget, setWatchTarget] = useState<TitleCardType | null>(null)
  const [seeding, setSeeding] = useState(false)

  const cards = titles.data ?? []
  const loading = titles.isLoading
  const recent = cards.filter((c) => c.entryCount > 0).slice(0, 6)
  const watching = cards.filter((c) => c.watchStatus === 'watching' && c.trackedEpisodes > 0)
  const queue = (watchlist.data?.items ?? []).slice(0, 5)
  const totals = stats.data?.totals
  const prev = stats.data?.prevTotals

  const loadDemo = async () => {
    setSeeding(true)
    try {
      const res = await api.seed.apply()
      toast({ title: 'Демо-записи добавлены', description: `Записей: ${res.titles}, просмотров: ${res.entries}`, variant: 'success' })
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось загрузить демо-данные', description: String(err), variant: 'error' })
    } finally {
      setSeeding(false)
    }
  }

  if (!loading && cards.length === 0) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center">
        <div className="overline-label mb-3">{longDate(today)}</div>
        <EmptyState
          icon={Clapperboard}
          title="Дневник пока пуст"
          text="Добавьте фильм или сериал, который вы посмотрели, — поиск по TMDB заполнит карточку за секунду. Или загрузите демонстрационные записи, чтобы осмотреться."
          action={
            <div className="flex items-center gap-2">
              <Button variant="primary" onClick={ui.openNewTitle}>
                <Plus className="h-4 w-4" />
                Добавить первую запись
              </Button>
              <Button variant="secondary" onClick={() => void loadDemo()} disabled={seeding}>
                <Sparkles className="h-4 w-4" />
                {seeding ? 'Загружаем…' : 'Загрузить демо-записи'}
              </Button>
            </div>
          }
        />
      </div>
    )
  }

  return (
    <div className="pb-4">
      <div className="mb-7">
        <div className="overline-label mb-1.5">{longDate(today)}</div>
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em] text-fg">Обзор</h1>
        <p className="mt-1.5 text-[13.5px] text-muted">
          {cards.length} {pluralRu(cards.length, 'запись', 'записи', 'записей')} в библиотеке
          {recent[0]?.lastWatched ? ` · последний просмотр ${relativeDay(recent[0].lastWatched)}` : ''}
        </p>
      </div>

      {/* Короткая статистика */}
      <div className="mb-9 grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-4">
        <StatCell
          label="Просмотров за 30 дней"
          value={loading || !totals ? null : totals.entries}
          sub={
            totals && prev && prev.entries > 0
              ? `${totals.entries >= prev.entries ? '+' : ''}${Math.round(((totals.entries - prev.entries) / prev.entries) * 100)}% к прошлым 30 дням`
              : 'за последний месяц'
          }
        />
        <StatCell
          label="Время за 30 дней"
          value={loading || !totals ? null : formatDurationLong(totals.minutes)}
          sub={totals && totals.minutes > 0 ? `${Math.round(totals.minutes / 60)} ч всего` : 'пока пусто'}
        />
        <StatCell
          label="Средняя оценка"
          value={loading || !totals ? null : totals.avgRating != null ? totals.avgRating.toFixed(1) : '—'}
          sub={totals && totals.ratedCount > 0 ? `по ${totals.ratedCount} ${pluralRu(totals.ratedCount, 'оценке', 'оценкам', 'оценкам')}` : 'нет оценок'}
        />
        <StatCell
          label="В библиотеке"
          value={loading ? null : cards.length}
          sub={`${cards.filter((c) => c.entryCount === 0).length} ещё не смотрели`}
        />
      </div>

      {/* Недавно просмотрено */}
      <section className="mb-10">
        <SectionTitle
          action={
            <Link
              to="/library"
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-muted transition-colors hover:text-accent"
            >
              Вся библиотека <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          Недавно просмотрено
        </SectionTitle>
        {loading ? (
          <div className="grid grid-cols-3 gap-x-5 gap-y-7 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <TitleCardSkeleton key={i} />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line px-6 py-8 text-center">
            <p className="text-[13.5px] text-muted">Просмотров пока нет — отметьте первый фильм, и он появится здесь.</p>
            <Button className="mt-3" variant="secondary" size="sm" onClick={ui.openNewTitle}>
              <Plus className="h-3.5 w-3.5" />
              Новая запись
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-x-5 gap-y-7 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {recent.map((c) => (
              <TitleCard key={c.id} card={c} />
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr]">
        {/* Продолжить просмотр */}
        <section>
          <SectionTitle>Продолжить просмотр</SectionTitle>
          {watching.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-5 py-6 text-[13px] leading-relaxed text-muted">
              Нет сериалов со статусом «Смотрю». Откройте сериал и отметьте серии в разделе «Сезоны» — прогресс появится здесь.
            </p>
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
              {watching.slice(0, 4).map((c) => {
                const pct = c.trackedEpisodes ? Math.round((c.watchedEpisodes / c.trackedEpisodes) * 100) : 0
                return (
                  <Link key={c.id} to={`/title/${c.id}`} className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-surface2/50">
                    <div className="w-9 shrink-0">
                      <Poster title={c} posterPath={c.posterPath} accentColor={c.accentColor} compact />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-medium text-fg group-hover:text-accent">{displayTitle(c)}</div>
                      <div className="mt-1.5 flex items-center gap-3">
                        <div className="h-1 w-full max-w-[180px] overflow-hidden rounded-full bg-surface2">
                          <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="shrink-0 text-[12px] text-muted tnum">
                          {c.watchedEpisodes} из {c.trackedEpisodes} эп.
                        </span>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
                  </Link>
                )
              })}
            </div>
          )}
        </section>

        {/* Хочу посмотреть */}
        <section>
          <SectionTitle
            action={
              <Link
                to="/watchlist"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-muted transition-colors hover:text-accent"
              >
                Вся очередь <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            Хочу посмотреть
          </SectionTitle>
          {queue.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-5 py-6 text-[13px] leading-relaxed text-muted">
              Очередь пуста. Добавляйте сюда фильмы, до которых ещё не дошли руки — из библиотеки их можно перетащить на список в боковой панели.
            </p>
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
              {queue.map((c) => (
                <div key={c.id} className="flex items-center gap-3.5 px-4 py-2.5">
                  <Link to={`/title/${c.id}`} className="w-8 shrink-0">
                    <Poster title={c} posterPath={c.posterPath} accentColor={c.accentColor} compact />
                  </Link>
                  <Link to={`/title/${c.id}`} className="group min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-medium text-fg group-hover:text-accent">{displayTitle(c)}</div>
                    <div className="mt-0.5 text-[12px] text-muted tnum">
                      {[c.year, kindLabel(c.kind), c.runtimeMin ? formatRuntime(c.runtimeMin) : null].filter(Boolean).join(' · ')}
                    </div>
                  </Link>
                  <Button size="sm" variant="secondary" onClick={() => setWatchTarget(c)} className="shrink-0">
                    Смотрел
                  </Button>
                </div>
              ))}
            </div>
          )}
          {queue.length === 0 && (
            <button
              type="button"
              onClick={() => navigate('/library')}
              className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted transition-colors hover:text-accent"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Открыть библиотеку
            </button>
          )}
        </section>
      </div>

      {watchTarget && (
        <LogWatchDialog
          open={!!watchTarget}
          onClose={() => setWatchTarget(null)}
          titleId={watchTarget.id}
          titleName={displayTitle(watchTarget)}
        />
      )}
    </div>
  )
}

function StatCell({ label, value, sub }: { label: string; value: string | number | null; sub?: string }) {
  return (
    <div className="border-line px-5 py-4 [&:not(:first-child)]:border-l max-sm:[&:nth-child(3)]:border-l-0 max-sm:[&:nth-child(n + 3)]:border-t max-sm:[&:nth-child(odd)]:border-l-0">
      <div className="text-[12px] text-muted">{label}</div>
      <div className={cn('mt-1 font-display text-[25px] font-medium leading-none tracking-[-0.01em] tnum', value == null ? 'text-transparent' : 'text-fg')}>
        {value == null ? <span className="inline-block h-[22px] w-16 rounded skeleton align-middle" /> : value}
      </div>
      {sub && <div className="mt-1.5 text-[11.5px] text-faint">{sub}</div>}
    </div>
  )
}

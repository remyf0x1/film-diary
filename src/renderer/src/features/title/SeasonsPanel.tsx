import { Check, ChevronRight, CircleCheck, CircleDashed, Plus, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Season, TitleDetail } from '@shared/types'
import { Button, Input } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { api, useSettings } from '@/lib/queries'
import { errorMessage, useRefreshAll } from '@/lib/hooks'
import { cn, pluralRu } from '@/lib/format'

export function SeasonsPanel({ title }: { title: TitleDetail }) {
  const refresh = useRefreshAll()
  const { toast } = useToast()
  const settings = useSettings()
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [newEpisodes, setNewEpisodes] = useState('10')

  const seasons = title.seasons
  const total = useMemo(() => seasons.reduce((s, x) => s + x.episodes.length, 0), [seasons])
  const watched = useMemo(() => seasons.reduce((s, x) => s + x.episodes.filter((e) => e.watched).length, 0), [seasons])

  // по умолчанию раскрываем первый недосмотренный сезон
  useEffect(() => {
    if (!seasons.length || expanded.size) return
    const firstIncomplete = seasons.find((s) => s.episodes.some((e) => !e.watched)) ?? seasons[0]
    if (firstIncomplete) setExpanded(new Set([firstIncomplete.id]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seasons.length])

  const canSync = !!settings.data?.tmdbKey && title.tmdbId != null

  const sync = async () => {
    setSyncing(true)
    try {
      const res = await api.seasons.syncFromNetwork(title.id)
      if (res.ok) {
        toast({ title: 'Сезоны и серии обновлены из TMDB', variant: 'success' })
        refresh()
      } else {
        toast({ title: 'Не удалось загрузить серии', description: res.message, variant: 'error' })
      }
    } catch (err) {
      toast({ title: 'Не удалось загрузить серии', description: errorMessage(err), variant: 'error' })
    } finally {
      setSyncing(false)
    }
  }

  const toggleSeason = async (season: Season, watchedAll: boolean) => {
    setBusy(season.id)
    try {
      await api.seasons.toggleSeason(season.id, watchedAll)
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось обновить сезон', description: errorMessage(err), variant: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const toggleEpisode = async (seasonId: string, episodeNumber: number, next: boolean) => {
    setBusy(seasonId)
    try {
      await api.seasons.toggleEpisode(seasonId, episodeNumber, next)
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось отметить серию', description: errorMessage(err), variant: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const addSeason = async () => {
    const count = parseInt(newEpisodes, 10)
    if (!Number.isFinite(count) || count < 1 || count > 200) return
    try {
      await api.seasons.addSeason(title.id, count)
      toast({ title: `Сезон на ${count} ${pluralRu(count, 'серию', 'серии', 'серий')} добавлен`, variant: 'success' })
      setAdding(false)
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось добавить сезон', description: errorMessage(err), variant: 'error' })
    }
  }

  return (
    <section>
      <div className="mb-3.5 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-[20px] font-semibold leading-tight">Сезоны и серии</h2>
          {total > 0 && (
            <div className="mt-1.5 flex items-center gap-3">
              <div className="h-1 w-[140px] overflow-hidden rounded-full bg-surface2">
                <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${Math.round((watched / total) * 100)}%` }} />
              </div>
              <span className="text-[12.5px] text-muted tnum">
                {watched} из {total} {pluralRu(total, 'эпизода', 'эпизодов', 'эпизодов')}
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {canSync && (
            <Button variant="secondary" size="sm" onClick={() => void sync()} disabled={syncing}>
              <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} />
              {syncing ? 'Загружаем…' : total > 0 ? 'Обновить из TMDB' : 'Загрузить серии из TMDB'}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => setAdding((v) => !v)}>
            <Plus className="h-3.5 w-3.5" />
            Сезон
          </Button>
        </div>
      </div>

      {adding && (
        <div className="anim-fade mb-3 flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3">
          <span className="text-[13px] text-muted">Сколько серий в новом сезоне?</span>
          <Input
            value={newEpisodes}
            onChange={(e) => setNewEpisodes(e.target.value.replace(/\D/g, '').slice(0, 3))}
            inputMode="numeric"
            className="h-8 w-20 text-center"
            autoFocus
            onKeyDown={(e) => e.key === 'Enter' && void addSeason()}
          />
          <Button variant="primary" size="sm" onClick={() => void addSeason()}>
            Добавить
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>
            Отмена
          </Button>
        </div>
      )}

      {seasons.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line px-5 py-6 text-[13px] leading-relaxed text-muted">
          {canSync
            ? 'Сезоны ещё не загружены. Нажмите «Загрузить серии из TMDB» — появятся названия серий и длительность, а отметки сохранятся.'
            : 'Сезоны ещё не добавлены. Нажмите «Сезон», укажите число серий — или добавьте ключ TMDB в настройках и загрузите серии с названиями.'}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          {seasons.map((season, idx) => {
            const open = expanded.has(season.id)
            const sWatched = season.episodes.filter((e) => e.watched).length
            const sTotal = season.episodes.length
            const allWatched = sTotal > 0 && sWatched === sTotal
            return (
              <div key={season.id} className={cn(idx > 0 && 'border-t border-line')}>
                <div className="flex items-center gap-3 px-4 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded((prev) => {
                        const next = new Set(prev)
                        if (next.has(season.id)) next.delete(season.id)
                        else next.add(season.id)
                        return next
                      })
                    }
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    aria-expanded={open}
                  >
                    <ChevronRight className={cn('h-4 w-4 shrink-0 text-faint transition-transform duration-150', open && 'rotate-90')} />
                    <span className="truncate text-[14px] font-medium text-fg">{season.name}</span>
                    <span className="shrink-0 text-[12px] text-faint tnum">
                      {sWatched}/{sTotal}
                    </span>
                    <div className="ml-1 hidden h-1 w-24 overflow-hidden rounded-full bg-surface2 sm:block">
                      <div
                        className={cn('h-full rounded-full transition-[width] duration-300', allWatched ? 'bg-success' : 'bg-accent')}
                        style={{ width: `${sTotal ? Math.round((sWatched / sTotal) * 100) : 0}%` }}
                      />
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={busy === season.id || sTotal === 0}
                    onClick={() => void toggleSeason(season, !allWatched)}
                    title={allWatched ? 'Снять отметки со всего сезона' : 'Отметить весь сезон просмотренным'}
                    className={cn(
                      'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium transition-colors disabled:opacity-50',
                      allWatched ? 'text-success hover:bg-success/10' : 'text-muted hover:bg-surface2 hover:text-fg'
                    )}
                  >
                    {allWatched ? <CircleCheck className="h-4 w-4" /> : <CircleDashed className="h-4 w-4" />}
                    {allWatched ? 'Сезон просмотрен' : 'Весь сезон'}
                  </button>
                </div>
                {open && (
                  <div className="anim-fade border-t border-line/70 bg-surface2/25 px-4 pb-4 pt-3.5">
                    {sTotal === 0 ? (
                      <p className="text-[12.5px] text-muted">В этом сезоне пока нет серий.</p>
                    ) : (
                      <>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(40px,1fr))] gap-1.5">
                          {season.episodes.map((ep) => (
                            <button
                              key={ep.id}
                              type="button"
                              disabled={busy === season.id}
                              onClick={() => void toggleEpisode(season.id, ep.episodeNumber, !ep.watched)}
                              title={
                                ep.name
                                  ? `${ep.episodeNumber}. ${ep.name}${ep.runtimeMin ? ` · ${ep.runtimeMin} мин` : ''}`
                                  : `Серия ${ep.episodeNumber}`
                              }
                              className={cn(
                                'group relative flex h-9 items-center justify-center rounded-md border text-[12.5px] font-medium tnum transition-colors duration-150',
                                ep.watched
                                  ? 'border-accent bg-accent text-accent-fg hover:brightness-110'
                                  : 'border-line bg-surface text-muted hover:border-accent hover:text-fg'
                              )}
                            >
                              {ep.episodeNumber}
                              {ep.watched && <Check className="absolute right-0.5 top-0.5 h-2.5 w-2.5" strokeWidth={3} />}
                            </button>
                          ))}
                        </div>
                        <p className="mt-3 text-[11.5px] text-faint">
                          Клик по номеру — отметить серию. Зелёная галочка на сезоне — отметить весь сезон целиком.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

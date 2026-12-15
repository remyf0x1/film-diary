import {
  ArrowLeft,
  Check,
  ExternalLink,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Trash2
} from 'lucide-react'
import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Link, useNavigate, useParams } from 'react-router-dom'
import remarkGfm from 'remark-gfm'
import type { Entry, TitleDetail, WatchStatus } from '@shared/types'
import { KIND_LABELS, STATUS_LABELS } from '@shared/labels'
import { Poster } from '@/components/film/Poster'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Menu, MenuItem, MenuLabel } from '@/components/ui/menu'
import { Badge, Button, Chip, EmptyState, Select, Skeleton } from '@/components/ui/primitives'
import { RatingStars } from '@/components/ui/rating'
import { useToast } from '@/components/ui/toast'
import { useUI } from '@/app/UIContext'
import { LogWatchDialog } from './LogWatchDialog'
import { SeasonsPanel } from './SeasonsPanel'
import { api, useLists, useTitle } from '@/lib/queries'
import { errorMessage, useRefreshAll } from '@/lib/hooks'
import {
  cn,
  displayTitle,
  formatDateRu,
  formatRuntime,
  kindLabel,
  posterUrl,
  ratingText,
  relativeDay
} from '@/lib/format'

const SERIES_KINDS = ['series', 'miniseries', 'anime']

export function TitlePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const ui = useUI()
  const refresh = useRefreshAll()
  const { toast } = useToast()
  const title = useTitle(id)
  const lists = useLists()

  const [watchDialog, setWatchDialog] = useState<{ entry: Entry | null } | null>(null)
  const [deleteEntry, setDeleteEntry] = useState<Entry | null>(null)
  const [deleteTitle, setDeleteTitle] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [busy, setBusy] = useState(false)

  if (title.isLoading) return <TitleSkeleton />
  if (!title.data) {
    return (
      <EmptyState
        icon={Eye}
        title="Запись не найдена"
        text="Возможно, она была удалена. Вернитесь в библиотеку, чтобы выбрать другую."
        action={
          <Button variant="secondary" onClick={() => navigate('/library')}>
            <ArrowLeft className="h-4 w-4" />
            В библиотеку
          </Button>
        }
      />
    )
  }

  const t: TitleDetail = title.data
  const accent = t.accentColor
  const isSeries = SERIES_KINDS.includes(t.kind)
  const bgImage = posterUrl(t.posterPath)

  const changeStatus = async (status: WatchStatus) => {
    try {
      await api.titles.update(t.id, { watchStatus: status })
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось изменить статус', description: errorMessage(err), variant: 'error' })
    }
  }

  const doRefresh = async () => {
    setRefreshing(true)
    try {
      const res = await api.titles.refresh(t.id)
      if (res.offline) {
        toast({ title: 'Офлайн-режим', description: res.message ?? 'Нет соединения — данные не обновлены', variant: 'error' })
      } else if (res.message) {
        toast({ title: 'Обновление недоступно', description: res.message })
      } else {
        toast({ title: 'Данные обновлены из сети', description: res.posterUpdated ? 'Постер тоже обновлён' : undefined, variant: 'success' })
      }
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось обновить данные', description: errorMessage(err), variant: 'error' })
    } finally {
      setRefreshing(false)
    }
  }

  const removeTitle = async () => {
    setBusy(true)
    try {
      const snapshot = await api.titles.remove(t.id)
      setDeleteTitle(false)
      navigate('/library', { replace: true })
      toast({
        title: 'Запись удалена',
        description: displayTitle(t),
        action: {
          label: 'Отменить',
          onClick: () => {
            void api.titles.restore(snapshot).then(() => {
              refresh()
              toast({ title: 'Запись восстановлена', variant: 'success' })
            })
          }
        },
        duration: 9000
      })
    } catch (err) {
      toast({ title: 'Не удалось удалить запись', description: errorMessage(err), variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const removeEntry = async () => {
    if (!deleteEntry) return
    const target = deleteEntry
    setDeleteEntry(null)
    try {
      const snapshot = await api.entries.remove(target.id)
      refresh()
      toast({
        title: 'Просмотр удалён',
        action: {
          label: 'Отменить',
          onClick: () => {
            void api.entries.restore(snapshot).then(() => {
              refresh()
              toast({ title: 'Просмотр восстановлен', variant: 'success' })
            })
          }
        },
        duration: 8000
      })
    } catch (err) {
      toast({ title: 'Не удалось удалить просмотр', description: errorMessage(err), variant: 'error' })
    }
  }

  const toggleList = async (listId: string, name: string, has: boolean) => {
    try {
      if (has) {
        await api.lists.removeItem(listId, t.id)
        toast({ title: `Убрано из «${name}»` })
      } else {
        await api.lists.addItem(listId, t.id)
        toast({ title: `Добавлено в «${name}»`, variant: 'success' })
      }
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось изменить список', description: errorMessage(err), variant: 'error' })
    }
  }

  const customLists = (lists.data ?? []).filter((l) => l.kind !== 'smart')
  const memberOf = t.listIds

  return (
    <div className="-mt-1 pb-6">
      {/* ── Шапка с постером и фоном под его цвета ───────────── */}
      <div className="relative -mx-8 px-8 pb-7 pt-3">
        <div
          className="pointer-events-none absolute inset-0 -z-0"
          style={{
            background: accent
              ? `linear-gradient(180deg, color-mix(in oklab, ${accent} 30%, var(--bg)) 0%, color-mix(in oklab, ${accent} 8%, var(--bg)) 58%, var(--bg) 100%)`
              : 'linear-gradient(180deg, var(--surface-2) 0%, var(--bg) 100%)'
          }}
        />
        {bgImage && (
          <img
            src={bgImage}
            alt=""
            aria-hidden
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-[0.22] blur-3xl"
            style={{ maskImage: 'linear-gradient(180deg, black 0%, transparent 88%)', WebkitMaskImage: 'linear-gradient(180deg, black 0%, transparent 88%)' }}
          />
        )}

        <div className="relative">
          <Link
            to="/library"
            className="mb-5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted transition-colors hover:text-fg"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Библиотека
          </Link>

          <div className="flex flex-col gap-7 sm:flex-row sm:gap-8">
            <div className="w-[190px] shrink-0 sm:w-[216px]">
              <Poster
                title={t}
                posterPath={t.posterPath}
                accentColor={t.accentColor}
                className="shadow-[0_24px_48px_-20px_rgba(0,0,0,0.55)] ring-1 ring-black/10 dark:ring-white/10"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="overline-label mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted">
                <span>{kindLabel(t.kind)}</span>
                {t.year && <span className="text-faint">·</span>}
                {t.year && <span className="tnum">{t.year}</span>}
                {t.runtimeMin && <span className="text-faint">·</span>}
                {t.runtimeMin && <span className="tnum">{isSeries ? `${formatRuntime(t.runtimeMin)} / эп.` : formatRuntime(t.runtimeMin)}</span>}
                {t.countries.length > 0 && <span className="text-faint">·</span>}
                {t.countries.length > 0 && <span>{t.countries.join(', ')}</span>}
              </div>

              <h1 className="font-display text-[32px] font-medium leading-[1.1] tracking-[-0.015em] text-fg sm:text-[36px]">
                {displayTitle(t)}
              </h1>
              {t.titleOriginal && t.titleOriginal !== t.titleLocalized && (
                <div className="mt-1.5 font-display text-[16px] italic text-muted">{t.titleOriginal}</div>
              )}

              {t.director && (
                <div className="mt-3 text-[13.5px] text-muted">
                  <span className="text-faint">{isSeries ? 'Создатель: ' : 'Режиссёр: '}</span>
                  <Link
                    to={`/library?director=${encodeURIComponent(t.director)}`}
                    className="font-medium text-fg transition-colors hover:text-accent"
                  >
                    {t.director}
                  </Link>
                </div>
              )}

              {t.genres.length > 0 && (
                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {t.genres.map((g) => (
                    <Link key={g} to={`/library?genre=${encodeURIComponent(g)}`}>
                      <Chip className="hover:border-accent hover:text-accent">{g}</Chip>
                    </Link>
                  ))}
                </div>
              )}

              {/* Оценка и рейтинги */}
              <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-4">
                <div>
                  <div className="overline-label mb-1.5">Моя оценка</div>
                  {t.rating != null ? (
                    <div className="flex items-center gap-3">
                      <RatingStars value={t.rating} readOnly size="lg" />
                      <div className="flex items-baseline gap-0.5">
                        <span className="font-display text-[26px] font-semibold leading-none text-fg tnum">{ratingText(t.rating)}</span>
                        <span className="text-[12px] text-faint">/10</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[14px] text-faint">ещё нет оценки</div>
                  )}
                </div>
                {(t.tmdbRating != null || t.imdbRating != null) && (
                  <div>
                    <div className="overline-label mb-1.5">Рейтинги</div>
                    <div className="flex items-center gap-4 text-[13.5px] text-muted tnum">
                      {t.tmdbRating != null && (
                        <span>
                          TMDB <span className="font-semibold text-fg">{t.tmdbRating}</span>
                        </span>
                      )}
                      {t.imdbRating != null && (
                        <span>
                          IMDb <span className="font-semibold text-fg">{t.imdbRating}</span>
                        </span>
                      )}
                      {t.imdbId && (
                        <button
                          type="button"
                          onClick={() => void api.app.openExternal(`https://www.imdb.com/title/${t.imdbId}/`)}
                          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline"
                        >
                          IMDb <ExternalLink className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Действия */}
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <Button variant="primary" onClick={() => setWatchDialog({ entry: null })}>
                  <Eye className="h-4 w-4" />
                  {t.entryCount > 0 ? 'Отметить пересмотр' : 'Отметить просмотр'}
                </Button>
                <Menu
                  align="left"
                  width="w-[230px]"
                  trigger={({ toggle }) => (
                    <Button variant="secondary" onClick={toggle}>
                      <Plus className="h-4 w-4" />
                      В список
                    </Button>
                  )}
                >
                  {(close) => (
                    <>
                      <MenuLabel>Мои списки</MenuLabel>
                      {customLists.map((l) => {
                        const has = memberOf.includes(l.id)
                        return (
                          <MenuItem
                            key={l.id}
                            icon={
                              has ? (
                                <Check className="h-3.5 w-3.5 text-accent" />
                              ) : (
                                <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
                              )
                            }
                            onClick={() => {
                              void toggleList(l.id, l.name, has)
                              close()
                            }}
                          >
                            {l.name}
                          </MenuItem>
                        )
                      })}
                    </>
                  )}
                </Menu>
                <Select
                  value={t.watchStatus}
                  onChange={(e) => void changeStatus(e.target.value as WatchStatus)}
                  className="w-[164px]"
                  aria-label="Статус"
                >
                  {(Object.keys(STATUS_LABELS) as WatchStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </Select>
                <div className="ml-auto flex items-center gap-1">
                  <Button variant="ghost" size="icon" title="Редактировать запись" onClick={() => ui.openEditTitle(t)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" title="Обновить данные из сети" onClick={() => void doRefresh()} disabled={refreshing}>
                    <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                  </Button>
                  <Button variant="dangerGhost" size="icon" title="Удалить запись" onClick={() => setDeleteTitle(true)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Содержимое ───────────────────────────────────────── */}
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-10">
          {t.overview && (
            <section>
              <h2 className="mb-3 font-display text-[20px] font-semibold leading-tight">Описание</h2>
              <p className="max-w-[680px] text-[14.5px] leading-[1.7] text-muted selectable">{t.overview}</p>
            </section>
          )}

          {isSeries && <SeasonsPanel title={t} />}

          <section>
            <div className="mb-3.5 flex items-end justify-between gap-4">
              <h2 className="font-display text-[20px] font-semibold leading-tight">
                Мои просмотры
                {t.entryCount > 0 && <span className="ml-2 text-[14px] font-normal text-faint tnum">{t.entryCount}</span>}
              </h2>
              {t.entryCount > 0 && (
                <Button variant="secondary" size="sm" onClick={() => setWatchDialog({ entry: null })}>
                  <Plus className="h-3.5 w-3.5" />
                  Пересмотр
                </Button>
              )}
            </div>
            {t.entries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-line px-5 py-7 text-center">
                <p className="text-[13.5px] leading-relaxed text-muted">
                  Вы ещё не отмечали просмотр. Нажмите «Отметить просмотр» — поставьте оценку и напишите пару слов, чтобы запись появилась в дневнике и статистике.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {t.entries.map((e) => (
                  <EntryCard
                    key={e.id}
                    entry={e}
                    onEdit={() => setWatchDialog({ entry: e })}
                    onDelete={() => setDeleteEntry(e)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Боковая колонка */}
        <aside className="space-y-8">
          <section>
            <h3 className="overline-label mb-2.5">В списках</h3>
            {memberOf.length === 0 ? (
              <p className="text-[13px] leading-relaxed text-muted">
                Записи нет ни в одном списке. Добавьте её кнопкой «В список» или перетащите постер на список в боковой панели.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {memberOf.map((lid) => {
                  const l = lists.data?.find((x) => x.id === lid)
                  if (!l) return null
                  return (
                    <Link key={lid} to={l.kind === 'watchlist' ? '/watchlist' : `/lists/${l.id}`}>
                      <Chip>
                        <span className="mr-1 inline-block h-[7px] w-[7px] rounded-full" style={{ background: l.color }} />
                        {l.name}
                      </Chip>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>

          {t.cast.length > 0 && (
            <section>
              <h3 className="overline-label mb-2.5">В ролях</h3>
              <ul className="space-y-1.5">
                {t.cast.map((a) => (
                  <li key={a}>
                    <Link
                      to={`/library?actor=${encodeURIComponent(a)}`}
                      className="text-[13.5px] text-muted transition-colors hover:text-accent"
                    >
                      {a}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(t.tags.length > 0 || t.mood) && (
            <section>
              <h3 className="overline-label mb-2.5">Заметки</h3>
              <div className="flex flex-wrap gap-1.5">
                {t.mood && <Badge variant="accent">{t.mood}</Badge>}
                {t.tags.map((tag) => (
                  <Link key={tag} to={`/library?tag=${encodeURIComponent(tag)}`}>
                    <Chip>#{tag}</Chip>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section>
            <h3 className="overline-label mb-2.5">Детали</h3>
            <dl className="space-y-2 text-[13px]">
              <Fact label="Тип" value={KIND_LABELS[t.kind]} />
              <Fact label="Год" value={t.year ? String(t.year) : '—'} />
              <Fact label="Длительность" value={t.runtimeMin ? formatRuntime(t.runtimeMin) + (isSeries ? ' / эп.' : '') : '—'} />
              <Fact label="Страны" value={t.countries.join(', ') || '—'} />
              {isSeries && t.totalSeasons != null && (
                <Fact label="Сезонов" value={String(t.totalSeasons)} />
              )}
              <Fact label="Добавлено" value={formatDateRu(t.createdAt.slice(0, 10))} />
              {t.tmdbId != null && <Fact label="TMDB" value={`#${t.tmdbId}`} />}
            </dl>
          </section>
        </aside>
      </div>

      {watchDialog && (
        <LogWatchDialog
          open={!!watchDialog}
          onClose={() => setWatchDialog(null)}
          titleId={t.id}
          titleName={displayTitle(t)}
          entry={watchDialog.entry}
          defaultRewatch={t.entryCount > 0}
        />
      )}

      <ConfirmDialog
        open={!!deleteEntry}
        onClose={() => setDeleteEntry(null)}
        onConfirm={() => void removeEntry()}
        title="Удалить этот просмотр?"
        text={
          deleteEntry
            ? `${formatDateRu(deleteEntry.watchedOn)}${deleteEntry.rating != null ? ` · оценка ${deleteEntry.rating}` : ''}. Действие можно отменить сразу после удаления.`
            : undefined
        }
        confirmLabel="Удалить просмотр"
      />

      <ConfirmDialog
        open={deleteTitle}
        onClose={() => setDeleteTitle(false)}
        onConfirm={() => void removeTitle()}
        title={`Удалить «${displayTitle(t)}» из дневника?`}
        text="Все просмотры, рецензии и отметки серий этой записи будут удалены. Сразу после удаления действие можно отменить."
        confirmLabel="Удалить запись"
        busy={busy}
      />
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-faint">{label}</dt>
      <dd className="text-right text-fg tnum selectable">{value}</dd>
    </div>
  )
}

function EntryCard({ entry, onEdit, onDelete }: { entry: Entry; onEdit: () => void; onDelete: () => void }) {
  return (
    <article className="group relative rounded-lg border border-line bg-surface p-5 transition-colors duration-150 hover:border-line-strong">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-display text-[16px] font-semibold leading-none text-fg">{formatDateRu(entry.watchedOn)}</span>
            <span className="text-[12px] text-faint">{relativeDay(entry.watchedOn)}</span>
            {entry.isRewatch && <Badge variant="outline">пересмотр</Badge>}
          </div>
          {entry.rating != null && (
            <div className="mt-2.5 flex items-center gap-2.5">
              <RatingStars value={entry.rating} readOnly size="sm" />
              <span className="font-display text-[15px] font-semibold leading-none text-fg tnum">{ratingText(entry.rating)}</span>
              <span className="text-[11.5px] text-faint">/10</span>
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover:opacity-100">
          <Button variant="ghost" size="iconSm" title="Редактировать просмотр" onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="iconSm" title="Удалить просмотр" onClick={onDelete} className="hover:text-danger">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      {entry.reviewMd.trim() ? (
        <div className="prose-review mt-3.5 border-t border-line pt-3.5">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{entry.reviewMd}</ReactMarkdown>
        </div>
      ) : (
        <div className="mt-3 text-[12.5px] italic text-faint">Без рецензии</div>
      )}
    </article>
  )
}

function TitleSkeleton() {
  return (
    <div className="-mt-1">
      <div className="-mx-8 px-8 pb-7 pt-3">
        <Skeleton className="mb-5 h-4 w-24" />
        <div className="flex gap-8">
          <Skeleton className="aspect-[2/3] w-[216px] shrink-0 rounded-lg" />
          <div className="flex-1 space-y-3.5">
            <Skeleton className="h-3 w-48" />
            <Skeleton className="h-9 w-3/5" />
            <Skeleton className="h-4 w-2/5" />
            <div className="flex gap-2 pt-2">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-16 rounded-full" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
            <Skeleton className="h-10 w-56" />
            <div className="flex gap-2 pt-1">
              <Skeleton className="h-9 w-44 rounded-md" />
              <Skeleton className="h-9 w-32 rounded-md" />
            </div>
          </div>
        </div>
      </div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="mt-6 h-28 w-full rounded-lg" />
        </div>
        <div className="space-y-2.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
    </div>
  )
}

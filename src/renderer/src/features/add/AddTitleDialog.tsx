import { ImagePlus, Info, Loader2, Search, Settings2, Trash2, Upload } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ExternalDetails, SearchResponse, SearchResult, TitleDetail, TitleInput, TitleKind, WatchStatus } from '@shared/types'
import { KIND_LABELS, STATUS_LABELS } from '@shared/labels'
import { Dialog } from '@/components/ui/dialog'
import { Button, Field, Input, Segmented, Select, Textarea } from '@/components/ui/primitives'
import { RatingStars } from '@/components/ui/rating'
import { Poster } from '@/components/film/Poster'
import { useToast } from '@/components/ui/toast'
import { api, useSettings } from '@/lib/queries'
import { errorMessage, useDebouncedValue, useRefreshAll } from '@/lib/hooks'
import { parseListInput, todayISO } from '@/lib/format'

export type TitleFormRequest =
  | { mode: 'new'; prefill?: SearchResult }
  | { mode: 'edit'; title: TitleDetail }

interface FormState {
  kind: TitleKind
  titleLocalized: string
  titleOriginal: string
  year: string
  runtime: string
  director: string
  genres: string
  countries: string
  cast: string
  tags: string
  mood: string
  overview: string
  posterPath: string | null
  backdropPath: string | null
  accentColor: string | null
  tmdbId: number | null
  imdbId: string | null
  tmdbRating: number | null
  imdbRating: number | null
  totalSeasons: number | null
  totalEpisodes: number | null
  watchStatus: WatchStatus
}

const EMPTY: FormState = {
  kind: 'movie',
  titleLocalized: '',
  titleOriginal: '',
  year: '',
  runtime: '',
  director: '',
  genres: '',
  countries: '',
  cast: '',
  tags: '',
  mood: '',
  overview: '',
  posterPath: null,
  backdropPath: null,
  accentColor: null,
  tmdbId: null,
  imdbId: null,
  tmdbRating: null,
  imdbRating: null,
  totalSeasons: null,
  totalEpisodes: null,
  watchStatus: 'completed'
}

function fromDetails(d: ExternalDetails, prev: FormState): FormState {
  return {
    ...prev,
    kind: d.kind,
    titleLocalized: d.titleLocalized || d.titleOriginal,
    titleOriginal: d.titleOriginal,
    year: d.year ? String(d.year) : '',
    runtime: d.runtimeMin ? String(d.runtimeMin) : '',
    director: d.director,
    genres: d.genres.join(', '),
    countries: d.countries.join(', '),
    cast: d.cast.join(', '),
    overview: d.overview,
    posterPath: d.posterPath ?? prev.posterPath,
    backdropPath: d.backdropLocal ?? prev.backdropPath,
    accentColor: d.accentColor ?? prev.accentColor,
    tmdbId: d.tmdbId,
    imdbId: d.imdbId,
    tmdbRating: d.tmdbRating,
    imdbRating: d.imdbRating,
    totalSeasons: d.totalSeasons,
    totalEpisodes: d.totalEpisodes
  }
}

export function AddTitleDialog({
  request,
  onClose
}: {
  request: TitleFormRequest | null
  onClose: () => void
}) {
  const open = !!request
  const settings = useSettings()
  const refresh = useRefreshAll()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [tab, setTab] = useState<'search' | 'manual'>('manual')
  const [form, setForm] = useState<FormState>(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [fetching, setFetching] = useState(false)

  // поиск по сети
  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query.trim(), 450)
  const [search, setSearch] = useState<SearchResponse | null>(null)
  const [searching, setSearching] = useState(false)
  const searchSeq = useRef(0)

  // первый просмотр (только при создании)
  const [logWatch, setLogWatch] = useState(true)
  const [watchedOn, setWatchedOn] = useState(todayISO())
  const [rating, setRating] = useState<number | null>(null)
  const [reviewMd, setReviewMd] = useState('')

  const hasKeys = !!(settings.data?.tmdbKey || settings.data?.omdbKey)

  const reset = useCallback(() => {
    setError(null)
    setQuery('')
    setSearch(null)
    setRating(null)
    setReviewMd('')
    setWatchedOn(todayISO())
    setLogWatch(true)
    if (request?.mode === 'edit') {
      const t = request.title
      setForm({
        kind: t.kind,
        titleLocalized: t.titleLocalized,
        titleOriginal: t.titleOriginal,
        year: t.year ? String(t.year) : '',
        runtime: t.runtimeMin ? String(t.runtimeMin) : '',
        director: t.director,
        genres: t.genres.join(', '),
        countries: t.countries.join(', '),
        cast: t.cast.join(', '),
        tags: t.tags.join(', '),
        mood: t.mood,
        overview: t.overview,
        posterPath: t.posterPath,
        backdropPath: t.backdropPath,
        accentColor: t.accentColor,
        tmdbId: t.tmdbId,
        imdbId: t.imdbId,
        tmdbRating: t.tmdbRating,
        imdbRating: t.imdbRating,
        totalSeasons: t.totalSeasons,
        totalEpisodes: t.totalEpisodes,
        watchStatus: t.watchStatus
      })
      setTab('manual')
    } else {
      setForm(EMPTY)
      setTab(hasKeys ? 'search' : 'manual')
    }
  }, [request, hasKeys])

  useEffect(() => {
    if (open) reset()
  }, [open, reset])

  // при открытии из палитры с готовым результатом поиска — сразу тянем детали
  useEffect(() => {
    if (!open || request?.mode !== 'new' || !request.prefill) return
    let cancelled = false
    setFetching(true)
    setTab('manual')
    api.titles
      .fetchExternal(request.prefill)
      .then((details) => {
        if (cancelled) return
        setForm((prev) => fromDetails(details, prev))
        setTab('manual')
      })
      .catch((err) => {
        if (cancelled) return
        setError(`Не удалось получить данные: ${errorMessage(err)}. Заполните поля вручную.`)
        setTab('manual')
      })
      .finally(() => !cancelled && setFetching(false))
    return () => {
      cancelled = true
    }
  }, [open, request])

  // живой поиск
  useEffect(() => {
    if (!open || tab !== 'search') return
    if (debounced.length < 2) {
      setSearch(null)
      setSearching(false)
      return
    }
    const seq = ++searchSeq.current
    setSearching(true)
    api.titles
      .search(debounced)
      .then((res) => {
        if (seq !== searchSeq.current) return
        setSearch(res)
      })
      .catch((err) => {
        if (seq !== searchSeq.current) return
        setSearch({ ok: false, results: [], error: 'api', message: errorMessage(err) })
      })
      .finally(() => {
        if (seq === searchSeq.current) setSearching(false)
      })
  }, [debounced, tab, open])

  const pickResult = async (result: SearchResult) => {
    setFetching(true)
    setError(null)
    try {
      const details = await api.titles.fetchExternal(result)
      setForm((prev) => fromDetails(details, prev))
      setTab('manual')
      toast({ title: 'Данные подтянуты из сети', description: 'Проверьте поля и сохраните запись', variant: 'success' })
    } catch (err) {
      setError(`Не удалось получить данные: ${errorMessage(err)}. Можно заполнить карточку вручную.`)
      setTab('manual')
    } finally {
      setFetching(false)
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((prev) => ({ ...prev, [key]: value }))

  const uploadPoster = async () => {
    const res = await api.titles.uploadPoster()
    if (!res) return
    setForm((prev) => ({ ...prev, posterPath: res.posterPath, accentColor: res.accentColor ?? prev.accentColor }))
  }

  // Постер убираем только в форме: в базу изменение попадёт при сохранении,
  // поэтому «Отмена» не удалит обложку.
  const clearPoster = () => {
    setForm((prev) => ({ ...prev, posterPath: null, backdropPath: null, accentColor: null }))
  }

  const save = async () => {
    if (!form.titleLocalized.trim() && !form.titleOriginal.trim()) {
      setError('Укажите хотя бы одно название')
      return
    }
    setSaving(true)
    setError(null)
    const year = parseInt(form.year, 10)
    const runtime = parseInt(form.runtime, 10)
    const input: TitleInput = {
      tmdbId: form.tmdbId,
      imdbId: form.imdbId,
      kind: form.kind,
      titleLocalized: form.titleLocalized.trim() || form.titleOriginal.trim(),
      titleOriginal: form.titleOriginal.trim() || form.titleLocalized.trim(),
      year: Number.isFinite(year) ? year : null,
      runtimeMin: Number.isFinite(runtime) && runtime > 0 ? runtime : null,
      countries: parseListInput(form.countries),
      overview: form.overview.trim(),
      director: form.director.trim(),
      cast: parseListInput(form.cast),
      genres: parseListInput(form.genres),
      tags: parseListInput(form.tags),
      mood: form.mood.trim(),
      posterPath: form.posterPath,
      backdropPath: form.backdropPath,
      accentColor: form.accentColor,
      tmdbRating: form.tmdbRating,
      imdbRating: form.imdbRating,
      totalSeasons: form.totalSeasons,
      totalEpisodes: form.totalEpisodes,
      watchStatus: form.watchStatus
    }
    try {
      if (request?.mode === 'edit') {
        await api.titles.update(request.title.id, input)
        toast({ title: 'Запись сохранена', variant: 'success' })
      } else {
        const created = await api.titles.create(input)
        if (form.watchStatus !== 'planned' && logWatch && watchedOn) {
          await api.entries.add({ titleId: created.id, watchedOn, rating, reviewMd: reviewMd.trim(), isRewatch: false })
          toast({ title: 'Фильм добавлен в «Просмотрено»', variant: 'success' })
        } else {
          toast({ title: 'Запись сохранена', variant: 'success' })
        }
      }
      refresh()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const title = request?.mode === 'edit' ? 'Редактировать запись' : 'Новая запись'

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      width="max-w-[860px]"
      description={
        request?.mode === 'new'
          ? 'Найдите фильм в TMDB, чтобы заполнить карточку автоматически, или внесите данные вручную.'
          : undefined
      }
      bodyClassName="px-6 pb-6"
      footer={
        <>
          {error && <div className="mr-auto text-[12.5px] text-danger">{error}</div>}
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={save} disabled={saving || fetching}>
            {saving ? 'Сохраняем…' : request?.mode === 'edit' ? 'Сохранить изменения' : 'Сохранить запись'}
          </Button>
        </>
      }
    >
      {request?.mode === 'new' && (
        <div className="mb-5 flex items-center justify-between gap-4">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'search', label: 'Найти в сети' },
              { value: 'manual', label: 'Заполнить вручную' }
            ]}
          />
          {tab === 'search' && (
            <span className="text-[12px] text-faint">TMDB · OMDb — постеры кэшируются локально</span>
          )}
        </div>
      )}

      {request?.mode === 'new' && tab === 'search' && (
        <div className="anim-fade">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Начните вводить название — например, «Дюна» или «Breaking Bad»"
              className="h-10 pl-9 text-[14px]"
            />
            {searching && (
              <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-faint" />
            )}
          </div>

          {!hasKeys && (
            <Notice
              icon={<Settings2 className="h-4 w-4" />}
              text="Поиск в сети недоступен: добавьте ключ TMDB или OMDb в настройках. А пока можно заполнить всё вручную."
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    onClose()
                    navigate('/settings')
                  }}
                >
                  Открыть настройки
                </Button>
              }
            />
          )}

          {hasKeys && search && !search.ok && (
            <Notice
              icon={<Info className="h-4 w-4" />}
              text={search.message ?? 'Поиск временно недоступен'}
              action={
                <Button size="sm" onClick={() => setTab('manual')}>
                  Заполнить вручную
                </Button>
              }
            />
          )}

          {hasKeys && !searching && query.trim().length >= 2 && search?.ok && search.results.length === 0 && (
            <div className="mt-4 rounded-lg border border-dashed border-line px-4 py-6 text-center text-[13px] text-muted">
              Ничего не нашлось по запросу «{query.trim()}». Попробуйте оригинальное название или заполните карточку вручную.
            </div>
          )}

          {searching && !search && (
            <div className="mt-3 space-y-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3.5 px-1 py-2">
                  <div className="skeleton h-[66px] w-11 rounded" />
                  <div className="flex-1">
                    <div className="skeleton h-3.5 w-2/5" />
                    <div className="skeleton mt-2 h-3 w-1/4" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {search?.ok && search.results.length > 0 && (
            <div className="mt-2 max-h-[46vh] overflow-y-auto pr-1 scroll-thin">
              {search.results.map((r) => (
                <button
                  key={`${r.source}:${r.externalId}`}
                  type="button"
                  disabled={fetching}
                  onClick={() => void pickResult(r)}
                  className="group flex w-full items-center gap-3.5 rounded-lg px-2 py-2 text-left transition-colors duration-100 hover:bg-surface2 disabled:opacity-60"
                >
                  <div className="h-[66px] w-11 shrink-0 overflow-hidden rounded bg-surface2 ring-1 ring-black/10 dark:ring-white/10">
                    {r.posterUrl ? (
                      <img src={r.posterUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-faint">
                        <ImagePlus className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-medium text-fg group-hover:text-accent">{r.title}</div>
                    {r.originalTitle && r.originalTitle !== r.title && (
                      <div className="truncate text-[12.5px] text-muted">{r.originalTitle}</div>
                    )}
                    <div className="mt-0.5 text-[12px] text-faint tnum">
                      {r.year ?? '—'} · {KIND_LABELS[r.kind]} · {r.source === 'tmdb' ? 'TMDB' : 'OMDb'}
                    </div>
                  </div>
                  <span className="shrink-0 text-[12px] font-medium text-accent opacity-0 transition-opacity group-hover:opacity-100">
                    Заполнить →
                  </span>
                </button>
              ))}
            </div>
          )}

          {!query && hasKeys && (
            <div className="mt-5 grid grid-cols-3 gap-3 text-[12.5px] leading-relaxed text-muted">
              <div className="rounded-lg border border-line bg-surface2/40 p-3">
                <div className="mb-1 font-medium text-fg">1. Введите название</div>
                Поиск по TMDB с русскими названиями; OMDb подстрахует, если TMDB недоступен.
              </div>
              <div className="rounded-lg border border-line bg-surface2/40 p-3">
                <div className="mb-1 font-medium text-fg">2. Выберите результат</div>
                Год, режиссёр, жанры, длительность, описание и постер подтянутся автоматически.
              </div>
              <div className="rounded-lg border border-line bg-surface2/40 p-3">
                <div className="mb-1 font-medium text-fg">3. Проверьте и сохраните</div>
                Постер сохранится на диск — приложение продолжит работать без интернета.
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'manual' && (
        <div className="anim-fade">
          {fetching ? (
            <div className="grid grid-cols-[148px_1fr] gap-6">
              <div className="skeleton aspect-[2/3] w-full rounded-md" />
              <div className="space-y-3">
                <div className="skeleton h-9 w-full" />
                <div className="skeleton h-9 w-full" />
                <div className="grid grid-cols-3 gap-3">
                  <div className="skeleton h-9" />
                  <div className="skeleton h-9" />
                  <div className="skeleton h-9" />
                </div>
                <div className="skeleton h-24 w-full" />
              </div>
            </div>
          ) : (
            <div className="max-h-[62vh] overflow-y-auto pr-1.5 scroll-thin">
              <div className="grid grid-cols-[148px_1fr] gap-x-6 gap-y-4">
                {/* Постер */}
                <div>
                  <Poster
                    title={{ titleLocalized: form.titleLocalized, titleOriginal: form.titleOriginal }}
                    posterPath={form.posterPath}
                    accentColor={form.accentColor}
                  />
                  <div className="mt-2.5 flex flex-col gap-1.5">
                    <Button size="sm" onClick={() => void uploadPoster()} className="w-full">
                      <Upload className="h-3.5 w-3.5" />
                      {form.posterPath ? 'Заменить постер' : 'Загрузить с диска'}
                    </Button>
                    {form.posterPath && (
                      <Button size="sm" variant="ghost" onClick={clearPoster} className="w-full">
                        <Trash2 className="h-3.5 w-3.5" />
                        Убрать
                      </Button>
                    )}
                  </div>
                  {(form.tmdbRating || form.imdbRating) && (
                    <div className="mt-3 space-y-1 text-[12px] text-muted tnum">
                      {form.tmdbRating != null && (
                        <div className="flex justify-between">
                          <span>TMDB</span>
                          <span className="font-medium text-fg">{form.tmdbRating}</span>
                        </div>
                      )}
                      {form.imdbRating != null && (
                        <div className="flex justify-between">
                          <span>IMDb</span>
                          <span className="font-medium text-fg">{form.imdbRating}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Поля */}
                <div className="min-w-0 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Название" error={error === 'Укажите хотя бы одно название' ? 'Обязательное поле' : undefined}>
                      <Input
                        data-autofocus
                        value={form.titleLocalized}
                        onChange={(e) => set('titleLocalized', e.target.value)}
                        placeholder="Так, как вы его называете"
                      />
                    </Field>
                    <Field label="Оригинальное название">
                      <Input
                        value={form.titleOriginal}
                        onChange={(e) => set('titleOriginal', e.target.value)}
                        placeholder="Оригинальное название"
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-[1.3fr_0.8fr_0.9fr_1.2fr] gap-3">
                    <Field label="Тип">
                      <Select value={form.kind} onChange={(e) => set('kind', e.target.value as TitleKind)}>
                        {(Object.keys(KIND_LABELS) as TitleKind[]).map((k) => (
                          <option key={k} value={k}>
                            {KIND_LABELS[k]}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Год">
                      <Input
                        inputMode="numeric"
                        value={form.year}
                        onChange={(e) => set('year', e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                        placeholder="2024"
                      />
                    </Field>
                    <Field label="Мин.">
                      <Input
                        inputMode="numeric"
                        value={form.runtime}
                        onChange={(e) => set('runtime', e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                        placeholder="120"
                      />
                    </Field>
                    <Field label="Статус">
                      <Select value={form.watchStatus} onChange={(e) => set('watchStatus', e.target.value as WatchStatus)}>
                        {(Object.keys(STATUS_LABELS) as WatchStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABELS[s]}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Режиссёр">
                      <Input value={form.director} onChange={(e) => set('director', e.target.value)} placeholder="Имя Фамилия" />
                    </Field>
                    <Field label="Жанры" hint="Через запятую">
                      <Input value={form.genres} onChange={(e) => set('genres', e.target.value)} placeholder="Драма, Триллер" />
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Страны" hint="Через запятую">
                      <Input value={form.countries} onChange={(e) => set('countries', e.target.value)} placeholder="США, Франция" />
                    </Field>
                    <Field label="Актёры" hint="Через запятую">
                      <Input value={form.cast} onChange={(e) => set('cast', e.target.value)} placeholder="Имя Фамилия, …" />
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Теги" hint="Через запятую">
                      <Input value={form.tags} onChange={(e) => set('tags', e.target.value)} placeholder="любимое, пересмотреть" />
                    </Field>
                    <Field label="Настроение" hint="Одно слово или фраза">
                      <Input value={form.mood} onChange={(e) => set('mood', e.target.value)} placeholder="уютное" />
                    </Field>
                  </div>

                  <Field label="Описание">
                    <Textarea
                      rows={3}
                      value={form.overview}
                      onChange={(e) => set('overview', e.target.value)}
                      placeholder="Синопсис или ваше описание"
                    />
                  </Field>

                  {request?.mode === 'new' && form.watchStatus !== 'planned' && (
                    <div className="rounded-lg border border-line bg-surface2/40 p-4">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[13px] font-medium text-fg">Первый просмотр</div>
                          <div className="text-[12px] text-muted">Оценка и рецензия появятся в дневнике</div>
                        </div>
                        <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-muted">
                          <input
                            type="checkbox"
                            checked={logWatch}
                            onChange={(e) => setLogWatch(e.target.checked)}
                            className="h-3.5 w-3.5 accent-[var(--accent)]"
                          />
                          отметить просмотр
                        </label>
                      </div>
                      {logWatch && (
                        <div className="grid grid-cols-[170px_1fr] gap-4">
                          <div className="space-y-3">
                            <Field label="Дата просмотра">
                              <Input type="date" value={watchedOn} max={todayISO()} onChange={(e) => setWatchedOn(e.target.value)} />
                            </Field>
                            <div>
                              <div className="mb-1.5 text-[12.5px] font-medium">Оценка</div>
                              <RatingStars value={rating} onChange={setRating} size="sm" />
                            </div>
                          </div>
                          <Field label="Рецензия" hint="Поддерживается Markdown">
                            <Textarea
                              rows={4}
                              value={reviewMd}
                              onChange={(e) => setReviewMd(e.target.value)}
                              placeholder="Несколько слов о фильме…"
                            />
                          </Field>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Dialog>
  )
}

function Notice({ icon, text, action }: { icon: React.ReactNode; text: string; action?: React.ReactNode }) {
  return (
    <div className="mt-4 flex items-center gap-3 rounded-lg border border-line bg-surface2/50 px-3.5 py-3 text-[13px] text-muted">
      <span className="text-faint">{icon}</span>
      <span className="flex-1 leading-snug">{text}</span>
      {action}
    </div>
  )
}

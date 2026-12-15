import { useEffect, useState } from 'react'
import type { LibraryFilter, ListInput, ListSummary, TitleKind } from '@shared/types'
import { KIND_LABELS } from '@shared/labels'
import { Dialog } from '@/components/ui/dialog'
import { Button, Chip, Field, Input, Segmented, Select, Textarea } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { api, useFacets } from '@/lib/queries'
import { errorMessage, useRefreshAll } from '@/lib/hooks'

const COLORS = ['#E8A33D', '#D9644A', '#5B8DEF', '#4FA37A', '#B07CC6', '#C9A227', '#4E8FA3', '#A3404E']

const DECADES = ['2020-е', '2010-е', '2000-е', '1990-е', '1980-е', '1970-е', '1960-е']

export function ListDialog({
  open,
  onClose,
  list
}: {
  open: boolean
  onClose: () => void
  list?: ListSummary | null
}) {
  const { toast } = useToast()
  const refresh = useRefreshAll()
  const facets = useFacets()
  const editing = !!list

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [kind, setKind] = useState<'custom' | 'smart'>('custom')
  const [ratingMin, setRatingMin] = useState<string>('')
  const [genre, setGenre] = useState('')
  const [decade, setDecade] = useState('')
  const [kinds, setKinds] = useState<TitleKind[]>([])
  const [yearFrom, setYearFrom] = useState('')
  const [yearTo, setYearTo] = useState('')
  const [tag, setTag] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (list) {
      setName(list.name)
      setDescription(list.description)
      setColor(list.color)
      setKind(list.kind === 'smart' ? 'smart' : 'custom')
      const f = list.filter ?? {}
      setRatingMin(f.ratingMin != null ? String(f.ratingMin) : '')
      setGenre(f.genre ?? '')
      setDecade(f.decade ?? '')
      setKinds(f.kinds ?? [])
      setYearFrom(f.yearFrom != null ? String(f.yearFrom) : '')
      setYearTo(f.yearTo != null ? String(f.yearTo) : '')
      setTag(f.tag ?? '')
    } else {
      setName('')
      setDescription('')
      setColor(COLORS[Math.floor(Math.random() * COLORS.length)])
      setKind('custom')
      setRatingMin('')
      setGenre('')
      setDecade('')
      setKinds([])
      setYearFrom('')
      setYearTo('')
      setTag('')
    }
  }, [open, list])

  const buildFilter = (): LibraryFilter => {
    const f: LibraryFilter = {}
    if (ratingMin) f.ratingMin = Number(ratingMin)
    if (genre) f.genre = genre
    if (decade) f.decade = decade
    if (kinds.length) f.kinds = kinds
    if (yearFrom) f.yearFrom = Number(yearFrom)
    if (yearTo) f.yearTo = Number(yearTo)
    if (tag) f.tag = tag
    return f
  }

  const save = async () => {
    if (!name.trim()) {
      setError('Введите название списка')
      return
    }
    setSaving(true)
    setError(null)
    const payload: ListInput = {
      name: name.trim(),
      description: description.trim(),
      color,
      kind: editing ? undefined : kind,
      filter: kind === 'smart' ? buildFilter() : null
    }
    try {
      if (editing && list) {
        await api.lists.update(list.id, payload)
        toast({ title: 'Список обновлён', variant: 'success' })
      } else {
        await api.lists.create(payload)
        toast({ title: 'Список создан', variant: 'success' })
      }
      refresh()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const toggleKind = (k: TitleKind) => setKinds((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]))

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? 'Редактировать список' : 'Новый список'}
      width="max-w-[540px]"
      footer={
        <>
          {error && <div className="mr-auto text-[12.5px] text-danger">{error}</div>}
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving}>
            {editing ? 'Сохранить' : 'Создать список'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Название">
          <Input
            data-autofocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, «Для вечера с друзьями»"
          />
        </Field>
        <Field label="Описание" optional>
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Пара слов о подборке" />
        </Field>
        <div>
          <div className="mb-2 text-[12.5px] font-medium">Цвет</div>
          <div className="flex flex-wrap items-center gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="relative h-6 w-6 rounded-full transition-transform hover:scale-110"
                style={{ background: c }}
                aria-label={`Цвет ${c}`}
              >
                {color === c && <span className="absolute inset-[-3px] rounded-full ring-2 ring-fg/60" />}
              </button>
            ))}
            <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-muted">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-6 w-7 cursor-pointer rounded border border-line bg-transparent p-0" />
              свой
            </label>
          </div>
        </div>

        {!editing && (
          <div>
            <div className="mb-2 text-[12.5px] font-medium">Тип списка</div>
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { value: 'custom', label: 'Обычный — наполняю вручную' },
                { value: 'smart', label: 'Умный — по фильтрам' }
              ]}
            />
          </div>
        )}

        {kind === 'smart' && (
          <div className="anim-fade rounded-lg border border-line bg-surface2/40 p-4">
            <p className="mb-3 text-[12.5px] leading-relaxed text-muted">
              Список собирается сам: в него попадают все записи библиотеки, подходящие под условия ниже.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Оценка не ниже">
                <Select value={ratingMin} onChange={(e) => setRatingMin(e.target.value)}>
                  <option value="">Любая</option>
                  {['9', '8', '7', '6', '5'].map((v) => (
                    <option key={v} value={v}>
                      ≥ {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Жанр">
                <Select value={genre} onChange={(e) => setGenre(e.target.value)}>
                  <option value="">Любой</option>
                  {(facets.data?.genres ?? []).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Десятилетие">
                <Select value={decade} onChange={(e) => setDecade(e.target.value)}>
                  <option value="">Любое</option>
                  {DECADES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Тег">
                <Select value={tag} onChange={(e) => setTag(e.target.value)}>
                  <option value="">Любой</option>
                  {(facets.data?.tags ?? []).map((tg) => (
                    <option key={tg} value={tg}>
                      {tg}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Год от">
                <Input inputMode="numeric" value={yearFrom} onChange={(e) => setYearFrom(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="2010" />
              </Field>
              <Field label="Год до">
                <Input inputMode="numeric" value={yearTo} onChange={(e) => setYearTo(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="2024" />
              </Field>
            </div>
            <div className="mt-3">
              <div className="mb-1.5 text-[12.5px] font-medium">Тип записей</div>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(KIND_LABELS) as TitleKind[]).map((k) => (
                  <Chip key={k} active={kinds.includes(k)} onClick={() => toggleKind(k)}>
                    {KIND_LABELS[k]}
                  </Chip>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  )
}

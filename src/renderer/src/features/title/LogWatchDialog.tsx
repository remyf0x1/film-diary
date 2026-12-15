import { useEffect, useState } from 'react'
import type { Entry } from '@shared/types'
import { Dialog } from '@/components/ui/dialog'
import { Button, Field, Input, Textarea } from '@/components/ui/primitives'
import { RatingStars } from '@/components/ui/rating'
import { useToast } from '@/components/ui/toast'
import { api } from '@/lib/queries'
import { errorMessage, useRefreshAll } from '@/lib/hooks'
import { todayISO } from '@/lib/format'

export function LogWatchDialog({
  open,
  onClose,
  titleId,
  titleName,
  entry,
  defaultRewatch = false,
  onSaved
}: {
  open: boolean
  onClose: () => void
  titleId: string
  titleName: string
  entry?: Entry | null
  defaultRewatch?: boolean
  onSaved?: () => void
}) {
  const { toast } = useToast()
  const refresh = useRefreshAll()
  const editing = !!entry
  const [watchedOn, setWatchedOn] = useState(todayISO())
  const [rating, setRating] = useState<number | null>(null)
  const [reviewMd, setReviewMd] = useState('')
  const [isRewatch, setIsRewatch] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setWatchedOn(entry?.watchedOn ?? todayISO())
    setRating(entry?.rating ?? null)
    setReviewMd(entry?.reviewMd ?? '')
    setIsRewatch(entry?.isRewatch ?? defaultRewatch)
  }, [open, entry, defaultRewatch])

  const save = async () => {
    if (!watchedOn) {
      setError('Укажите дату просмотра')
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (editing && entry) {
        await api.entries.update(entry.id, { watchedOn, rating, reviewMd: reviewMd.trim(), isRewatch })
        toast({ title: 'Просмотр обновлён', variant: 'success' })
      } else {
        await api.entries.add({ titleId, watchedOn, rating, reviewMd: reviewMd.trim(), isRewatch })
        toast({
          title: isRewatch ? 'Пересмотр отмечен' : 'Просмотр отмечен',
          description: rating != null ? `Оценка ${rating} из 10` : undefined,
          variant: 'success'
        })
      }
      refresh()
      onSaved?.()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="max-w-[560px]"
      title={editing ? 'Редактировать просмотр' : isRewatch ? 'Отметить пересмотр' : 'Отметить просмотр'}
      description={titleName}
      footer={
        <>
          {error && <div className="mr-auto text-[12.5px] text-danger">{error}</div>}
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving}>
            {saving ? 'Сохраняем…' : editing ? 'Сохранить' : 'Отметить'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-[170px_1fr] gap-4">
          <Field label="Когда смотрели">
            <Input type="date" value={watchedOn} max={todayISO()} onChange={(e) => setWatchedOn(e.target.value)} data-autofocus />
          </Field>
          <div>
            <div className="mb-1.5 text-[12.5px] font-medium">Ваша оценка</div>
            <RatingStars value={rating} onChange={setRating} />
          </div>
        </div>
        <Field label="Рецензия" hint="Поддерживается Markdown: **жирный**, списки, цитаты">
          <Textarea
            rows={5}
            value={reviewMd}
            onChange={(e) => setReviewMd(e.target.value)}
            placeholder="Несколько слов о фильме…"
          />
        </Field>
        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-muted">
          <input
            type="checkbox"
            checked={isRewatch}
            onChange={(e) => setIsRewatch(e.target.checked)}
            className="h-3.5 w-3.5 accent-[var(--accent)]"
          />
          Это пересмотр
        </label>
      </div>
    </Dialog>
  )
}

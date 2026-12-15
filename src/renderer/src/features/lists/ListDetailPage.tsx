import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowLeft, Bookmark, Eye, ListPlus, Pencil, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { LibraryFilter, ListSummary, TitleCard as TitleCardType } from '@shared/types'
import { KIND_LABELS } from '@shared/labels'
import { TitleCard, TitleCardSkeleton } from '@/components/film/TitleCard'
import { Button, EmptyState, Skeleton } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { LogWatchDialog } from '@/features/title/LogWatchDialog'
import { ListDialog } from './ListDialog'
import { api, useList, useLists } from '@/lib/queries'
import { errorMessage, useRefreshAll } from '@/lib/hooks'
import { cn, displayTitle, pluralRu } from '@/lib/format'

export function ListDetailPage() {
  const { id } = useParams<{ id: string }>()
  return <ListDetailView listId={id ?? ''} />
}

export function ListDetailView({ listId }: { listId: string }) {
  const list = useList(listId)
  const lists = useLists()
  const navigate = useNavigate()
  const refresh = useRefreshAll()
  const { toast } = useToast()

  const [items, setItems] = useState<TitleCardType[]>([])
  const [editOpen, setEditOpen] = useState(false)
  const [watchTarget, setWatchTarget] = useState<TitleCardType | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (list.data && !dragging) setItems(list.data.items)
  }, [list.data, dragging])

  const summary: ListSummary | undefined = list.data?.list ?? lists.data?.find((l) => l.id === listId)
  const isWatchlist = summary?.kind === 'watchlist'
  const isSmart = summary?.kind === 'smart'
  const sortable = !!summary && !isSmart

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 7 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const onDragStart = () => setDragging(true)

  const onDragEnd = (event: DragEndEvent) => {
    setDragging(false)
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = items.findIndex((i) => i.id === active.id)
    const newIndex = items.findIndex((i) => i.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    const next = arrayMove(items, oldIndex, newIndex)
    setItems(next)
    api.lists
      .reorder(listId, next.map((i) => i.id))
      .then(() => refresh())
      .catch((err) => {
        toast({ title: 'Не удалось сохранить порядок', description: errorMessage(err), variant: 'error' })
        setItems(items)
      })
  }

  const removeFromList = async (titleId: string, name: string) => {
    try {
      await api.lists.removeItem(listId, titleId)
      toast({ title: `Убрано из «${name}»` })
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось убрать из списка', description: errorMessage(err), variant: 'error' })
    }
  }

  if (list.isLoading && !summary) {
    return (
      <div className="pb-6">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="mt-4 h-8 w-64" />
        <Skeleton className="mt-3 h-4 w-80" />
        <div className="mt-8 grid grid-cols-3 gap-x-5 gap-y-7 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <TitleCardSkeleton key={i} />
          ))}
        </div>
      </div>
    )
  }

  if (!summary) {
    return (
      <EmptyState
        icon={ListPlus}
        title="Список не найден"
        text="Возможно, он был удалён. Загляните в раздел «Списки» — там все коллекции."
        action={
          <Button variant="secondary" onClick={() => navigate('/lists')}>
            К спискам
          </Button>
        }
      />
    )
  }

  return (
    <div className="pb-6">
      <Link
        to={isWatchlist ? '/' : '/lists'}
        className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {isWatchlist ? 'Обзор' : 'Списки'}
      </Link>

      <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <div className="mb-2 flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: summary.color }} />
            <span className="overline-label">
              {isWatchlist ? 'Очередь' : isSmart ? 'Умный список' : 'Список'}
            </span>
          </div>
          <h1 className="font-display text-[30px] font-medium leading-[1.12] tracking-[-0.01em]">{summary.name}</h1>
          {summary.description && <p className="mt-1.5 max-w-[600px] text-[13.5px] leading-relaxed text-muted">{summary.description}</p>}
          <p className="mt-2 text-[12.5px] text-faint tnum">
            {items.length} {pluralRu(items.length, 'запись', 'записи', 'записей')}
            {sortable && items.length > 1 ? ' · перетаскивайте карточки, чтобы менять порядок' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 pb-1">
          {isSmart && (
            <>
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                <Pencil className="h-3.5 w-3.5" />
                Условия
              </Button>
              <Link to={`/library?list=${summary.id}`}>
                <Button variant="ghost">Открыть в библиотеке</Button>
              </Link>
            </>
          )}
          {!isSmart && !isWatchlist && (
            <Button variant="secondary" onClick={() => setEditOpen(true)}>
              <Pencil className="h-3.5 w-3.5" />
              Редактировать
            </Button>
          )}
        </div>
      </div>

      {isSmart && summary.filter && <SmartFilterSummary filter={summary.filter} />}

      {items.length === 0 ? (
        isWatchlist ? (
          <EmptyState
            icon={Bookmark}
            title="Очередь пуста"
            text="Добавляйте сюда фильмы, до которых ещё не дошли руки: из библиотеки их можно перетащить на «Хочу посмотреть» в боковой панели. Когда посмотрите — нажмите «Смотрел» и поставьте оценку."
            action={
              <Link to="/library">
                <Button variant="secondary">Открыть библиотеку</Button>
              </Link>
            }
          />
        ) : isSmart ? (
          <EmptyState
            icon={Sparkles}
            title="Под условия пока никто не подходит"
            text="Измените условия умного списка — например, снизьте минимальную оценку — или добавьте больше записей в библиотеку."
            action={
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                Изменить условия
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={ListPlus}
            title="Список пуст"
            text="Перетащите постеры из библиотеки на этот список в боковой панели или добавьте фильмы через меню «⋯» на карточке."
            action={
              <Link to="/library">
                <Button variant="secondary">Открыть библиотеку</Button>
              </Link>
            }
          />
        )
      ) : sortable ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDragCancel={() => setDragging(false)}
        >
          <SortableContext items={items.map((i) => i.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-3 gap-x-5 gap-y-7 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {items.map((card) => (
                <SortableCard
                  key={card.id}
                  card={card}
                  isWatchlist={isWatchlist}
                  listName={summary.name}
                  onRemove={() => void removeFromList(card.id, summary.name)}
                  onWatch={() => setWatchTarget(card)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="grid grid-cols-3 gap-x-5 gap-y-7 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {items.map((card) => (
            <TitleCard key={card.id} card={card} />
          ))}
        </div>
      )}

      <ListDialog open={editOpen} onClose={() => setEditOpen(false)} list={summary} />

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

function SortableCard({
  card,
  isWatchlist,
  listName,
  onRemove,
  onWatch
}: {
  card: TitleCardType
  isWatchlist: boolean
  listName: string
  onRemove: () => void
  onWatch: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id })
  const { role: _role, tabIndex: _tabIndex, ...dragAttrs } = attributes
  const style = { transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 30 : undefined }

  return (
    <div ref={setNodeRef} style={style} className={cn('group/card relative touch-none', isDragging && 'opacity-70')}>
      <div {...listeners} {...dragAttrs}>
        <TitleCard card={card} />
      </div>
      <div className="absolute bottom-[58px] right-1.5 opacity-0 transition-opacity duration-150 group-hover/card:opacity-100 focus-within:opacity-100">
        <button
          type="button"
          onClick={onRemove}
          title={`Убрать из «${listName}»`}
          className="rounded-[4px] bg-[#0d0c0b]/85 px-1.5 py-1 text-[11px] font-medium text-white/90 transition-colors hover:bg-[#0d0c0b] hover:text-white"
        >
          Убрать
        </button>
      </div>
      {isWatchlist && (
        <Button variant="secondary" size="sm" className="mt-1.5 w-full" onClick={onWatch}>
          <Eye className="h-3.5 w-3.5" />
          Смотрел
        </Button>
      )}
    </div>
  )
}

function SmartFilterSummary({ filter }: { filter: LibraryFilter }) {
  const parts: string[] = []
  if (filter.ratingMin != null) parts.push(`оценка ≥ ${filter.ratingMin}`)
  if (filter.ratingMax != null) parts.push(`оценка ≤ ${filter.ratingMax}`)
  if (filter.genre) parts.push(`жанр «${filter.genre}»`)
  if (filter.decade) parts.push(`десятилетие ${filter.decade}`)
  if (filter.kinds?.length) parts.push(`тип: ${filter.kinds.map((k) => KIND_LABELS[k]).join(', ')}`)
  if (filter.yearFrom != null) parts.push(`год от ${filter.yearFrom}`)
  if (filter.yearTo != null) parts.push(`год до ${filter.yearTo}`)
  if (filter.tag) parts.push(`тег «${filter.tag}»`)
  if (filter.director) parts.push(`режиссёр ${filter.director}`)
  if (filter.unwatchedOnly) parts.push('только непросмотренные')
  return (
    <div className="mb-6 inline-flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-[12.5px] text-muted">
      <Sparkles className="h-3.5 w-3.5 text-accent" />
      <span>Условия:</span>
      <span className="font-medium text-fg">{parts.length ? parts.join(' · ') : 'все записи библиотеки'}</span>
    </div>
  )
}

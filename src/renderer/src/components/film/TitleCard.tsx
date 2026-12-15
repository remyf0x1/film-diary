import { useDraggable } from '@dnd-kit/core'
import { Check, Ellipsis, Plus, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { TitleCard as TitleCardType } from '@shared/types'
import { Poster } from './Poster'
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/menu'
import { useToast } from '@/components/ui/toast'
import { api, useLists, useMembership } from '@/lib/queries'
import { useRefreshAll } from '@/lib/hooks'
import { cn, displayTitle, kindLabel, ratingText } from '@/lib/format'

export function TitleCard({
  card,
  draggable = false,
  className
}: {
  card: TitleCardType
  draggable?: boolean
  className?: string
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `title:${card.id}`,
    data: { type: 'title', titleId: card.id },
    disabled: !draggable
  })
  // role/tabIndex от dnd-kit конфликтуют с вложенной ссылкой — оставляем только aria-описание
  const { role: _role, tabIndex: _tabIndex, ...dragAttrs } = attributes
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: 40 }
    : undefined
  const progress = card.trackedEpisodes > 0 ? card.watchedEpisodes / card.trackedEpisodes : 0

  return (
    <div
      ref={draggable ? setNodeRef : undefined}
      style={style}
      {...(draggable ? listeners : {})}
      {...(draggable ? dragAttrs : {})}
      className={cn('group relative', draggable && 'touch-none', isDragging && 'opacity-70', className)}
    >
      <Link to={`/title/${card.id}`} className="block outline-none" draggable={false}>
        <div className="relative transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-[3px]">
          <Poster
            title={card}
            posterPath={card.posterPath}
            accentColor={card.accentColor}
            className="shadow-[0_1px_2px_rgba(0,0,0,0.18)] transition-shadow duration-200 group-hover:shadow-[0_14px_28px_-12px_rgba(0,0,0,0.5)]"
          />
          {card.rating != null && (
            <div className="pointer-events-none absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-[4px] bg-[#0d0c0b]/85 px-1.5 py-[3px] text-[11.5px] font-semibold leading-none text-white tnum">
              <Star className="h-3 w-3 fill-accent text-accent" strokeWidth={0} />
              {ratingText(card.rating)}
            </div>
          )}
          {progress > 0 && progress < 1 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-black/45">
              <div className="h-full bg-accent" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          )}
          {card.watchStatus === 'planned' && card.entryCount === 0 && (
            <div className="pointer-events-none absolute right-1.5 top-1.5 rounded-[4px] bg-[#0d0c0b]/75 px-1.5 py-[3px] text-[10px] font-semibold uppercase tracking-[0.06em] leading-none text-white/85">
              в очереди
            </div>
          )}
        </div>
        <div className="mt-2 min-w-0 px-0.5">
          <div className="line-clamp-1 text-[13.5px] font-medium leading-snug text-fg transition-colors duration-150 group-hover:text-accent">
            {displayTitle(card)}
          </div>
          <div className="mt-[3px] flex items-center gap-1.5 text-[12px] leading-none text-muted tnum">
            {card.year && <span>{card.year}</span>}
            {card.year && <span className="text-faint">·</span>}
            <span>{kindLabel(card.kind)}</span>
          </div>
        </div>
      </Link>
      <div className="absolute right-1.5 top-1.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
        <CardMenu titleId={card.id} />
      </div>
    </div>
  )
}

function CardMenu({ titleId }: { titleId: string }) {
  const lists = useLists()
  const membership = useMembership()
  const refresh = useRefreshAll()
  const { toast } = useToast()
  const memberOf = membership.data?.[titleId] ?? []
  const customLists = (lists.data ?? []).filter((l) => l.kind !== 'smart')

  const toggle = async (listId: string, name: string, has: boolean) => {
    try {
      if (has) {
        await api.lists.removeItem(listId, titleId)
        toast({ title: `Убрано из «${name}»` })
      } else {
        await api.lists.addItem(listId, titleId)
        toast({ title: `Добавлено в «${name}»`, variant: 'success' })
      }
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось изменить список', description: String(err), variant: 'error' })
    }
  }

  return (
    <Menu
      align="right"
      width="w-[220px]"
      trigger={({ toggle: toggleMenu }) => (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            toggleMenu()
          }}
          className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#0d0c0b]/80 text-white/90 transition-colors hover:bg-[#0d0c0b] hover:text-white"
          aria-label="Действия с записью"
        >
          <Ellipsis className="h-4 w-4" />
        </button>
      )}
    >
      {(close) => (
        <>
          <MenuLabel>Добавить в список</MenuLabel>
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
                  void toggle(l.id, l.name, has)
                  close()
                }}
              >
                {l.name}
              </MenuItem>
            )
          })}
          <MenuSeparator />
          <MenuItem
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              void toggle('watchlist', 'Хочу посмотреть', memberOf.includes('watchlist'))
              close()
            }}
          >
            {memberOf.includes('watchlist') ? 'Убрать из «Хочу посмотреть»' : 'В «Хочу посмотреть»'}
          </MenuItem>
        </>
      )}
    </Menu>
  )
}

export function TitleCardSkeleton() {
  return (
    <div>
      <div className="skeleton aspect-[2/3] w-full rounded-md" />
      <div className="mt-2.5">
        <div className="skeleton h-3.5 w-4/5" />
        <div className="skeleton mt-2 h-3 w-2/5" />
      </div>
    </div>
  )
}

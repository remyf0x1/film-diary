import { ArrowRight, Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { ListSummary } from '@shared/types'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Badge, Button, EmptyState, PageHeader, Skeleton } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { ListDialog } from './ListDialog'
import { api, useLists } from '@/lib/queries'
import { errorMessage, useRefreshAll } from '@/lib/hooks'
import { pluralRu, posterUrl } from '@/lib/format'

export function ListsPage() {
  const lists = useLists()
  const refresh = useRefreshAll()
  const { toast } = useToast()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ListSummary | null>(null)
  const [deleting, setDeleting] = useState<ListSummary | null>(null)
  const [busy, setBusy] = useState(false)

  const openCreate = () => {
    setEditing(null)
    setDialogOpen(true)
  }
  const openEdit = (list: ListSummary) => {
    setEditing(list)
    setDialogOpen(true)
  }

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await api.lists.remove(deleting.id)
      toast({ title: 'Список удалён', description: deleting.name })
      setDeleting(null)
      refresh()
    } catch (err) {
      toast({ title: 'Не удалось удалить список', description: errorMessage(err), variant: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const data = lists.data ?? []

  return (
    <div className="pb-6">
      <PageHeader
        overline="Коллекции"
        title="Списки"
        subtitle="Коллекции под настроение, компанию и случай. Один фильм может быть сразу в нескольких списках."
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Новый список
          </Button>
        }
      />

      {lists.isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="rounded-lg border border-line bg-surface p-5">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="mt-3 h-3.5 w-4/5" />
              <Skeleton className="mt-6 h-16 w-32" />
            </div>
          ))}
        </div>
      ) : data.length === 0 ? (
        <EmptyState
          icon={Plus}
          title="Списков пока нет"
          text="Создайте список вроде «Любимое» или «Для вечера с друзьями» — или умный список, который сам собирается по фильтрам."
          action={
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Новый список
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((list) => (
            <ListCard key={list.id} list={list} onEdit={() => openEdit(list)} onDelete={() => setDeleting(list)} />
          ))}
          <button
            type="button"
            onClick={openCreate}
            className="group flex min-h-[190px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line text-muted transition-colors duration-150 hover:border-accent/60 hover:bg-accent-soft/40 hover:text-accent"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface transition-colors group-hover:border-accent/50">
              <Plus className="h-4 w-4" />
            </span>
            <span className="text-[13px] font-medium">Новый список</span>
          </button>
        </div>
      )}

      <ListDialog open={dialogOpen} onClose={() => setDialogOpen(false)} list={editing} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => void remove()}
        title={deleting ? `Удалить список «${deleting.name}»?` : 'Удалить список?'}
        text="Фильмы останутся в библиотеке — удалится только список."
        confirmLabel="Удалить список"
        busy={busy}
      />
    </div>
  )
}

function ListCard({ list, onEdit, onDelete }: { list: ListSummary; onEdit: () => void; onDelete: () => void }) {
  const to = list.kind === 'watchlist' ? '/watchlist' : `/lists/${list.id}`
  const covers = list.covers.slice(0, 3)
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-lg border border-line bg-surface transition-colors duration-150 hover:border-line-strong">
      <div className="h-[3px] w-full" style={{ background: list.color }} />
      <Link to={to} className="flex flex-1 flex-col p-5 outline-none">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-[19px] font-semibold leading-tight text-fg transition-colors group-hover:text-accent">
                {list.name}
              </h3>
              {list.kind === 'smart' && <Badge variant="accent">Умный</Badge>}
              {list.kind === 'watchlist' && <Badge variant="neutral">Очередь</Badge>}
            </div>
            {list.description && <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-muted">{list.description}</p>}
          </div>
        </div>

        <div className="mt-5 flex items-end justify-between gap-4">
          <div className="flex items-center">
            {covers.length > 0 ? (
              covers.map((p, i) => (
                <div
                  key={p + i}
                  className="h-[66px] w-11 overflow-hidden rounded-[4px] ring-1 ring-black/15 transition-transform duration-200 group-hover:-translate-y-0.5 dark:ring-white/15"
                  style={{ marginLeft: i === 0 ? 0 : -10, zIndex: 10 - i, boxShadow: '0 6px 14px -6px rgba(0,0,0,0.45)' }}
                >
                  <img src={posterUrl(p) ?? ''} alt="" className="h-full w-full object-cover" loading="lazy" />
                </div>
              ))
            ) : (
              <div className="flex h-[66px] w-11 items-center justify-center rounded-[4px] border border-dashed border-line text-[10px] text-faint">
                пусто
              </div>
            )}
          </div>
          <div className="text-right">
            <div className="font-display text-[22px] font-semibold leading-none text-fg tnum">{list.count}</div>
            <div className="mt-1 text-[11.5px] text-faint">{pluralRu(list.count, 'запись', 'записи', 'записей')}</div>
          </div>
        </div>
      </Link>
      {!list.isSystem && (
        <div className="absolute right-3 top-3">
          <Menu
            width="w-[200px]"
            trigger={({ toggle }) => (
              <button
                type="button"
                onClick={toggle}
                className="rounded-md p-1.5 text-faint opacity-0 transition-all hover:bg-surface2 hover:text-fg focus-visible:opacity-100 group-hover:opacity-100"
                aria-label="Действия со списком"
              >
                <Ellipsis className="h-4 w-4" />
              </button>
            )}
          >
            {(close) => (
              <>
                <MenuItem
                  icon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => {
                    close()
                    onEdit()
                  }}
                >
                  Редактировать список
                </MenuItem>
                <MenuItem
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  danger
                  onClick={() => {
                    close()
                    onDelete()
                  }}
                >
                  Удалить список
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
      )}
      {list.kind === 'smart' && (
        <Link
          to={to}
          className="mx-5 mb-4 inline-flex items-center gap-1 text-[12px] font-medium text-muted transition-colors hover:text-accent"
        >
          Смотреть подборку <ArrowRight className="h-3 w-3" />
        </Link>
      )}
    </div>
  )
}

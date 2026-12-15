import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import { useCallback, useMemo, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { SearchResult } from '@shared/types'
import { AddTitleDialog, type TitleFormRequest } from '@/features/add/AddTitleDialog'
import { HomePage } from '@/features/home/HomePage'
import { LibraryPage } from '@/features/library/LibraryPage'
import { ListsPage } from '@/features/lists/ListsPage'
import { ListDetailPage } from '@/features/lists/ListDetailPage'
import { WatchlistPage } from '@/features/lists/WatchlistPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { StatsPage } from '@/features/stats/StatsPage'
import { TitlePage } from '@/features/title/TitlePage'
import { AppShell } from '@/components/layout/AppShell'
import { CommandPalette } from '@/components/layout/CommandPalette'
import { useToast } from '@/components/ui/toast'
import { UIContext, type UIContextValue } from '@/app/UIContext'
import { api, useLists } from '@/lib/queries'
import { useHotkey, useRefreshAll } from '@/lib/hooks'

export function AppFrame() {
  const [formRequest, setFormRequest] = useState<TitleFormRequest | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const { toast } = useToast()
  const refresh = useRefreshAll()
  const lists = useLists()

  const ui = useMemo<UIContextValue>(
    () => ({
      openNewTitle: () => setFormRequest({ mode: 'new' }),
      openEditTitle: (title) => setFormRequest({ mode: 'edit', title }),
      openAddPrefill: (prefill) => setFormRequest({ mode: 'new', prefill }),
      openPalette: () => setPaletteOpen(true)
    }),
    []
  )

  useHotkey('k', () => setPaletteOpen((v) => !v))
  useHotkey('n', () => setFormRequest({ mode: 'new' }))

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  )

  const onDragStart = useCallback((e: DragStartEvent) => {
    if (e.active.data.current?.type === 'title') setDragging(true)
  }, [])

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      setDragging(false)
      const data = event.active.data.current as { type?: string; titleId?: string } | undefined
      const overId = event.over?.id
      if (data?.type !== 'title' || !data.titleId || typeof overId !== 'string' || !overId.startsWith('list:')) return
      const listId = overId.slice('list:'.length)
      const list = lists.data?.find((l) => l.id === listId)
      if (!list) return
      api.lists
        .addItem(listId, data.titleId)
        .then(() => {
          toast({ title: `Добавлено в «${list.name}»`, variant: 'success' })
          refresh()
        })
        .catch((err) => toast({ title: 'Не удалось добавить в список', description: String(err), variant: 'error' }))
    },
    [lists.data, refresh, toast]
  )

  return (
    <UIContext.Provider value={ui}>
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(false)}
      >
        <AppShell>
          <AnimatedRoutes />
        </AppShell>
      </DndContext>
      {dragging && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-[80] -translate-x-1/2 rounded-full pop px-4 py-2 text-[12.5px] text-muted">
          Отпустите на списке в боковой панели, чтобы добавить запись
        </div>
      )}
      <AddTitleDialog request={formRequest} onClose={() => setFormRequest(null)} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNewTitle={() => {
          setPaletteOpen(false)
          setFormRequest({ mode: 'new' })
        }}
        onPickNetwork={(result: SearchResult) => {
          setPaletteOpen(false)
          setFormRequest({ mode: 'new', prefill: result })
        }}
      />
    </UIContext.Provider>
  )
}

function AnimatedRoutes() {
  const location = useLocation()
  return (
    <div key={location.pathname} className="anim-page min-h-full">
      <Routes location={location}>
        <Route path="/" element={<HomePage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/title/:id" element={<TitlePage />} />
        <Route path="/lists" element={<ListsPage />} />
        <Route path="/lists/:id" element={<ListDetailPage />} />
        <Route path="/watchlist" element={<WatchlistPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

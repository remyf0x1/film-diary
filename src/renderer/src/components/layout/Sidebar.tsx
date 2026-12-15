import { useDroppable } from '@dnd-kit/core'
import { useQueryClient } from '@tanstack/react-query'
import {
  Bookmark,
  ChartColumn,
  Clapperboard,
  LayoutDashboard,
  Library,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
  List as ListIcon
} from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import type { ListSummary } from '@shared/types'
import { ListDialog } from '@/features/lists/ListDialog'
import { api, useLists, useSettings } from '@/lib/queries'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/format'
import { t } from '@/lib/i18n'

const NAV: { to: string; icon: ComponentType<{ className?: string }>; key: 'nav.overview' | 'nav.library' | 'nav.lists' | 'nav.stats'; end?: boolean }[] = [
  { to: '/', icon: LayoutDashboard, key: 'nav.overview', end: true },
  { to: '/library', icon: Library, key: 'nav.library' },
  { to: '/lists', icon: ListIcon, key: 'nav.lists', end: true },
  { to: '/stats', icon: ChartColumn, key: 'nav.stats' }
]

export function Sidebar() {
  const settings = useSettings()
  const qc = useQueryClient()
  const lists = useLists()
  const collapsed = settings.data?.sidebarCollapsed ?? false
  const [createOpen, setCreateOpen] = useState(false)
  const { mode, resolved, toggle } = useTheme()

  const toggleCollapsed = () => {
    void api.settings.set({ sidebarCollapsed: !collapsed }).then((s) => qc.setQueryData(['settings'], s))
  }

  const ThemeIcon = mode === 'system' ? Monitor : resolved === 'dark' ? Moon : Sun
  const themeLabel = mode === 'system' ? t('theme.system') : mode === 'dark' ? t('theme.dark') : t('theme.light')

  return (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
        collapsed ? 'w-[62px]' : 'w-[236px]'
      )}
    >
      {/* Логотип */}
      <div className={cn('flex h-[58px] shrink-0 items-center gap-2.5', collapsed ? 'justify-center px-0' : 'px-4')}>
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-accent text-accent-fg">
          <Clapperboard className="h-[15px] w-[15px]" strokeWidth={2.2} />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <div className="font-display text-[16.5px] font-semibold leading-none tracking-[-0.01em] text-fg">
              {t('app.name')}
            </div>
            <div className="mt-1 text-[10.5px] leading-none text-faint">личный дневник кино</div>
          </div>
        )}
      </div>

      {/* Навигация */}
      <nav className={cn('mt-1 flex flex-col gap-0.5', collapsed ? 'px-2.5' : 'px-2.5')}>
        {NAV.map((item) => (
          <SidebarLink key={item.to} to={item.to} end={item.end} icon={item.icon} label={t(item.key)} collapsed={collapsed} />
        ))}
      </nav>

      <div className={cn('mx-3 my-4 h-px bg-line', collapsed && 'mx-3')} />

      {/* Списки */}
      <div className={cn('flex items-center justify-between pb-1.5', collapsed ? 'justify-center px-0' : 'px-5')}>
        {!collapsed && <span className="overline-label">{t('nav.section.lists')}</span>}
        {!collapsed && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="rounded p-1 text-faint transition-colors hover:bg-surface2 hover:text-fg"
            title={t('lists.new')}
            aria-label={t('lists.new')}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className={cn('min-h-0 flex-1 overflow-y-auto pb-2 scroll-thin', collapsed ? 'px-2.5' : 'px-2.5')}>
        <div className="flex flex-col gap-0.5">
          {(lists.data ?? []).map((list) => (
            <SidebarList key={list.id} list={list} collapsed={collapsed} />
          ))}
          {collapsed && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mt-1 flex h-8 w-full items-center justify-center rounded-md text-faint transition-colors hover:bg-surface2 hover:text-fg"
              title={t('lists.new')}
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Низ панели */}
      <div className={cn('flex flex-col gap-0.5 border-t border-line py-2.5', collapsed ? 'px-2.5' : 'px-2.5')}>
        <button
          type="button"
          onClick={toggle}
          title={`${t('theme.toggle')}: ${themeLabel}`}
          className={cn(
            'group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium text-muted transition-colors duration-150 hover:bg-surface2/70 hover:text-fg',
            collapsed && 'justify-center px-0'
          )}
        >
          <ThemeIcon className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="truncate">{themeLabel}</span>}
        </button>
        <SidebarLink to="/settings" icon={Settings} label={t('nav.settings')} collapsed={collapsed} />
        <button
          type="button"
          onClick={toggleCollapsed}
          title={collapsed ? t('nav.expand') : t('nav.collapse')}
          className={cn(
            'flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium text-muted transition-colors duration-150 hover:bg-surface2/70 hover:text-fg',
            collapsed && 'justify-center px-0'
          )}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4 shrink-0" /> : <PanelLeftClose className="h-4 w-4 shrink-0" />}
          {!collapsed && <span className="truncate">{t('nav.collapse')}</span>}
        </button>
      </div>

      <ListDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </aside>
  )
}

function SidebarLink({
  to,
  end,
  icon: Icon,
  label,
  collapsed
}: {
  to: string
  end?: boolean
  icon: ComponentType<{ className?: string }>
  label: string
  collapsed: boolean
}) {
  return (
    <NavLink
      to={to}
      end={end}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        cn(
          'group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] font-medium transition-colors duration-150',
          collapsed && 'justify-center px-0',
          isActive ? 'bg-surface2 text-fg' : 'text-muted hover:bg-surface2/60 hover:text-fg'
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn('h-4 w-4 shrink-0 transition-colors', isActive ? 'text-accent' : 'text-faint group-hover:text-muted')} />
          {!collapsed && <span className="truncate">{label}</span>}
        </>
      )}
    </NavLink>
  )
}

function SidebarList({ list, collapsed }: { list: ListSummary; collapsed: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `list:${list.id}`, data: { type: 'list', listId: list.id } })
  const location = useLocation()
  const to = list.kind === 'watchlist' ? '/watchlist' : `/lists/${list.id}`
  const active = location.pathname === to

  return (
    <NavLink
      ref={setNodeRef}
      to={to}
      title={collapsed ? list.name : isOver ? `Добавить в «${list.name}»` : undefined}
      className={cn(
        'group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors duration-150',
        collapsed && 'justify-center px-0',
        isOver
          ? 'bg-accent-soft text-accent ring-1 ring-inset ring-accent/50'
          : active
            ? 'bg-surface2 text-fg'
            : 'text-muted hover:bg-surface2/60 hover:text-fg'
      )}
    >
      {list.kind === 'watchlist' ? (
        <Bookmark className={cn('h-3.5 w-3.5 shrink-0', active || isOver ? 'text-accent' : 'text-[color:var(--list-color)]')} style={{ color: list.color }} />
      ) : (
        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
          <span className="h-[7px] w-[7px] rounded-full" style={{ background: list.color }} />
        </span>
      )}
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate font-medium">{list.name}</span>
          <span className="shrink-0 text-[11.5px] text-faint tnum">{list.count}</span>
        </>
      )}
      {isOver && collapsed && <span className="sr-only">Отпустите, чтобы добавить в «{list.name}»</span>}
    </NavLink>
  )
}

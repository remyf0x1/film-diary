import {
  ChartColumn,
  Clapperboard,
  LayoutDashboard,
  Library,
  List as ListIcon,
  Moon,
  Plus,
  Search,
  Settings
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import type { SearchResult } from '@shared/types'
import { api, useLists, useSettings, useTitles } from '@/lib/queries'
import { useDebouncedValue } from '@/lib/hooks'
import { useTheme } from '@/lib/theme'
import { cn, displayTitle, kindLabel } from '@/lib/format'
import { t } from '@/lib/i18n'

interface PaletteItem {
  key: string
  group: 'actions' | 'titles' | 'network'
  icon: ReactNode
  label: string
  sub?: string
  run: () => void
}

export function CommandPalette({
  open,
  onClose,
  onNewTitle,
  onPickNetwork
}: {
  open: boolean
  onClose: () => void
  onNewTitle: () => void
  onPickNetwork: (result: SearchResult) => void
}) {
  const navigate = useNavigate()
  const titles = useTitles({}, { key: 'recent', dir: 'desc' })
  const lists = useLists()
  const settings = useSettings()
  const { toggle: toggleTheme } = useTheme()

  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [network, setNetwork] = useState<SearchResult[]>([])
  const [netLoading, setNetLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const debounced = useDebouncedValue(query.trim(), 420)
  const hasKeys = !!(settings.data?.tmdbKey || settings.data?.omdbKey)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    setNetwork([])
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  // поиск по сети
  useEffect(() => {
    if (!open || !hasKeys || debounced.length < 2) {
      setNetwork([])
      setNetLoading(false)
      return
    }
    let cancelled = false
    setNetLoading(true)
    api.titles
      .search(debounced)
      .then((res) => {
        if (cancelled) return
        setNetwork(res.ok ? res.results.slice(0, 5) : [])
      })
      .catch(() => !cancelled && setNetwork([]))
      .finally(() => !cancelled && setNetLoading(false))
    return () => {
      cancelled = true
    }
  }, [debounced, open, hasKeys])

  const q = query.trim().toLowerCase()

  const items = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = []
    const go = (to: string) => () => {
      onClose()
      navigate(to)
    }
    const actions: PaletteItem[] = [
      { key: 'a-new', group: 'actions', icon: <Plus className="h-4 w-4" />, label: t('palette.action.add'), run: onNewTitle },
      { key: 'a-lib', group: 'actions', icon: <Library className="h-4 w-4" />, label: t('palette.action.library'), run: go('/library') },
      { key: 'a-lists', group: 'actions', icon: <ListIcon className="h-4 w-4" />, label: t('palette.action.lists'), run: go('/lists') },
      { key: 'a-watch', group: 'actions', icon: <Clapperboard className="h-4 w-4" />, label: t('palette.action.watchlist'), run: go('/watchlist') },
      { key: 'a-stats', group: 'actions', icon: <ChartColumn className="h-4 w-4" />, label: t('palette.action.stats'), run: go('/stats') },
      { key: 'a-theme', group: 'actions', icon: <Moon className="h-4 w-4" />, label: t('palette.action.theme'), run: () => { toggleTheme(); onClose() } },
      { key: 'a-set', group: 'actions', icon: <Settings className="h-4 w-4" />, label: t('palette.action.settings'), run: go('/settings') }
    ]
    out.push(...actions.filter((a) => !q || a.label.toLowerCase().includes(q)))

    const lib = (titles.data ?? [])
      .filter((c) => {
        if (!q) return true
        return `${c.titleLocalized} ${c.titleOriginal} ${c.director}`.toLowerCase().includes(q)
      })
      .slice(0, q ? 7 : 5)
    for (const c of lib) {
      out.push({
        key: `t-${c.id}`,
        group: 'titles',
        icon: <LayoutDashboard className="h-4 w-4" />,
        label: displayTitle(c),
        sub: [c.year, kindLabel(c.kind), c.rating != null ? `★ ${c.rating}` : null].filter(Boolean).join(' · '),
        run: go(`/title/${c.id}`)
      })
    }

    for (const r of network) {
      out.push({
        key: `n-${r.source}-${r.externalId}`,
        group: 'network',
        icon: <Search className="h-4 w-4" />,
        label: r.title,
        sub: [r.year, kindLabel(r.kind), r.source === 'tmdb' ? 'TMDB' : 'OMDb'].filter(Boolean).join(' · '),
        run: () => {
          onClose()
          onPickNetwork(r)
        }
      })
    }
    return out
  }, [q, titles.data, network, navigate, onClose, onNewTitle, onPickNetwork, toggleTheme])

  useEffect(() => {
    setActive((i) => Math.min(i, Math.max(0, items.length - 1)))
  }, [items.length])

  useEffect(() => {
    if (!open) return
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  if (!open) return null

  const groups: { id: PaletteItem['group']; label: string }[] = [
    { id: 'actions', label: t('palette.actions') },
    { id: 'titles', label: t('palette.titles') },
    { id: 'network', label: t('palette.network') }
  ]

  let flatIndex = -1
  const indexOf = new Map<string, number>()
  for (const it of items) indexOf.set(it.key, ++flatIndex)

  return createPortal(
    <div className="fixed inset-0 z-[60] flex justify-center px-4 pt-[11vh]">
      <div className="anim-fade fixed inset-0 bg-black/55" onClick={onClose} aria-hidden />
      <div
        className="anim-pop relative flex max-h-[70vh] w-full max-w-[620px] flex-col overflow-hidden rounded-xl pop"
        role="dialog"
        aria-label="Быстрый поиск"
      >
        <div className="flex h-[52px] shrink-0 items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 shrink-0 text-faint" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActive((i) => (items.length ? (i + 1) % items.length : 0))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActive((i) => (items.length ? (i - 1 + items.length) % items.length : 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                items[active]?.run()
              }
            }}
            placeholder={t('palette.placeholder')}
            className="h-full flex-1 bg-transparent text-[15px] text-fg placeholder:text-faint focus:outline-none"
          />
          {netLoading && <span className="text-[11.5px] text-faint">ищем в сети…</span>}
        </div>

        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-2 scroll-thin">
          {items.length === 0 && <div className="px-3 py-8 text-center text-[13px] text-muted">{t('palette.empty')}</div>}
          {groups.map((g) => {
            const groupItems = items.filter((it) => it.group === g.id)
            if (!groupItems.length) return null
            return (
              <div key={g.id} className="mb-1">
                <div className="overline-label px-2.5 pb-1 pt-2">{g.label}</div>
                {groupItems.map((it) => {
                  const idx = indexOf.get(it.key) ?? 0
                  return (
                    <button
                      key={it.key}
                      type="button"
                      data-index={idx}
                      onMouseMove={() => setActive(idx)}
                      onClick={it.run}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors duration-100',
                        idx === active ? 'bg-surface2' : 'hover:bg-surface2/60'
                      )}
                    >
                      <span className={cn('shrink-0', idx === active ? 'text-accent' : 'text-faint')}>{it.icon}</span>
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-fg">{it.label}</span>
                      {it.sub && <span className="shrink-0 text-[12px] text-faint tnum">{it.sub}</span>}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
        <div className="flex shrink-0 items-center justify-between border-t border-line px-4 py-2 text-[11.5px] text-faint">
          <span>{t('palette.hint')}</span>
          {hasKeys && <span>Поиск в сети: TMDB / OMDb</span>}
        </div>
      </div>
    </div>,
    document.body
  )
}

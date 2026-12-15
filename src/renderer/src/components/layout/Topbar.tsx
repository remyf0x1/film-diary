import { Moon, Plus, Search, Sun } from 'lucide-react'
import { useUI } from '@/app/UIContext'
import { useTheme } from '@/lib/theme'
import { Kbd } from '@/components/ui/primitives'
import { t } from '@/lib/i18n'

export function Topbar() {
  const ui = useUI()
  const { resolved, toggle } = useTheme()
  return (
    <header className="drag-region relative flex h-[58px] shrink-0 items-center gap-3 pl-8 pr-[146px]">
      <button
        type="button"
        onClick={ui.openPalette}
        className="no-drag flex h-8 w-[290px] items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-[13px] text-muted transition-colors duration-150 hover:border-line-strong hover:text-fg"
      >
        <Search className="h-3.5 w-3.5 text-faint" />
        <span className="flex-1 truncate text-left">Поиск по дневнику…</span>
        <Kbd>Ctrl</Kbd>
        <Kbd>K</Kbd>
      </button>
      <div className="flex-1" />
      <button
        type="button"
        onClick={toggle}
        title={t('theme.toggle')}
        className="no-drag flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface2 hover:text-fg"
      >
        {resolved === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </button>
      <button
        type="button"
        onClick={ui.openNewTitle}
        className="no-drag inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-accent-fg transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.97]"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
        Новая запись
      </button>
    </header>
  )
}

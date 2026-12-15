import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/format'

export function Menu({
  trigger,
  children,
  align = 'right',
  width = 'w-[210px]'
}: {
  trigger: (props: { toggle: () => void; open: boolean }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  width?: string
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="relative" ref={rootRef}>
      {trigger({ toggle: () => setOpen((v) => !v), open })}
      {open && (
        <div
          className={cn(
            'anim-pop absolute top-full z-40 mt-1.5 max-h-[320px] overflow-y-auto rounded-lg p-1 pop scroll-thin',
            width,
            align === 'right' ? 'right-0' : 'left-0'
          )}
          role="menu"
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

export function MenuItem({
  icon,
  children,
  onClick,
  danger,
  disabled,
  active,
  hint
}: {
  icon?: ReactNode
  children: ReactNode
  onClick?: () => void
  danger?: boolean
  disabled?: boolean
  active?: boolean
  hint?: ReactNode
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[13px] transition-colors duration-100',
        'disabled:opacity-40 disabled:pointer-events-none',
        danger ? 'text-danger hover:bg-danger/10' : active ? 'bg-surface2 text-fg' : 'text-fg hover:bg-surface2'
      )}
    >
      {icon && <span className="flex h-4 w-4 shrink-0 items-center justify-center text-faint">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="shrink-0 text-[11px] text-faint">{hint}</span>}
    </button>
  )
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{children}</div>
}

export function MenuSeparator() {
  return <div className="my-1 h-px bg-line" />
}

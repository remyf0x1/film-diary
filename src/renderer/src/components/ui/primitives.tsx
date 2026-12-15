import { ChevronDown, type LucideIcon } from 'lucide-react'
import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes
} from 'react'
import { cn } from '@/lib/format'

// ── Button ────────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerGhost'
type ButtonSize = 'sm' | 'md' | 'icon' | 'iconSm'

const BTN_BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap select-none transition-[background-color,color,border-color,opacity,transform,filter] duration-150 active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none'

const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-fg hover:brightness-110',
  secondary: 'bg-surface border border-line text-fg hover:bg-surface2 hover:border-line-strong',
  ghost: 'text-muted hover:text-fg hover:bg-surface2',
  danger: 'bg-danger text-white hover:brightness-110',
  dangerGhost: 'text-danger hover:bg-danger/10'
}

const BTN_SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-[13px]',
  md: 'h-9 px-3.5 text-[13.5px]',
  icon: 'h-9 w-9',
  iconSm: 'h-8 w-8'
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', className, type = 'button', ...rest },
  ref
) {
  return <button ref={ref} type={type} className={cn(BTN_BASE, BTN_VARIANT[variant], BTN_SIZE[size], className)} {...rest} />
})

// ── Inputs ────────────────────────────────────────────────────

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref
) {
  return (
    <input
      ref={ref}
      className={cn(
        'h-9 w-full rounded-md border border-line bg-surface px-3 text-[13.5px] text-fg placeholder:text-faint',
        'transition-colors duration-150 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20',
        'disabled:opacity-50',
        className
      )}
      {...rest}
    />
  )
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(
          'w-full rounded-md border border-line bg-surface px-3 py-2 text-[13.5px] leading-relaxed text-fg placeholder:text-faint',
          'transition-colors duration-150 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 resize-y',
          className
        )}
        {...rest}
      />
    )
  }
)

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...rest },
  ref
) {
  return (
    <div className={cn('relative', className)}>
      <select
        ref={ref}
        className={cn(
          'h-9 w-full appearance-none rounded-md border border-line bg-surface pl-3 pr-8 text-[13.5px] text-fg',
          'transition-colors duration-150 hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20'
        )}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
    </div>
  )
})

export function Field({
  label,
  hint,
  error,
  children,
  className,
  optional
}: {
  label: string
  hint?: string
  error?: string
  children: ReactNode
  className?: string
  optional?: boolean
}) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-medium text-fg">{label}</span>
        {optional && <span className="text-[11.5px] text-faint">необязательно</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-[12px] leading-snug text-faint">{hint}</span>}
      {error && <span className="mt-1 block text-[12px] leading-snug text-danger">{error}</span>}
    </label>
  )
}

// ── Badges, chips, kbd ────────────────────────────────────────

export function Badge({
  children,
  variant = 'neutral',
  className
}: {
  children: ReactNode
  variant?: 'neutral' | 'accent' | 'outline' | 'danger' | 'success'
  className?: string
}) {
  const variants = {
    neutral: 'bg-surface2 text-muted',
    accent: 'bg-accent-soft text-accent',
    outline: 'border border-line text-muted',
    danger: 'bg-danger/12 text-danger',
    success: 'bg-success/12 text-success'
  }
  return (
    <span
      className={cn(
        'inline-flex h-[22px] items-center gap-1 rounded px-1.5 text-[11.5px] font-medium whitespace-nowrap',
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  )
}

export function Chip({
  children,
  onRemove,
  onClick,
  active,
  className,
  title
}: {
  children: ReactNode
  onRemove?: () => void
  onClick?: () => void
  active?: boolean
  className?: string
  title?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-[12px] transition-colors duration-150',
        active ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:border-line-strong hover:text-fg',
        onClick && 'cursor-pointer',
        className
      )}
      onClick={onClick}
      title={title}
    >
      {children}
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
          className="-mr-1 ml-0.5 rounded-full p-0.5 text-faint hover:bg-surface2 hover:text-fg"
          aria-label="Убрать"
        >
          <svg viewBox="0 0 10 10" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" />
          </svg>
        </button>
      )}
    </span>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-[20px] items-center justify-center rounded border border-line bg-surface px-1 font-sans text-[11px] font-medium text-faint">
      {children}
    </kbd>
  )
}

// ── Segmented control ─────────────────────────────────────────

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
  size = 'md'
}: {
  options: { value: T; label: ReactNode; title?: string }[]
  value: T
  onChange: (value: T) => void
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <div className={cn('inline-flex rounded-md bg-surface2 p-0.5', className)} role="tablist">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          title={opt.title}
          onClick={() => onChange(opt.value)}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-[4px] font-medium transition-colors duration-150',
            size === 'sm' ? 'h-6 px-2 text-[12px]' : 'h-7 px-2.5 text-[12.5px]',
            value === opt.value ? 'bg-surface text-fg shadow-[0_1px_2px_rgba(0,0,0,0.12)]' : 'text-muted hover:text-fg'
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

// ── Switch ────────────────────────────────────────────────────

export function Switch({
  checked,
  onChange,
  label
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors duration-150',
        checked ? 'bg-accent' : 'bg-line-strong'
      )}
    >
      <span
        className={cn(
          'block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-150',
          checked ? 'translate-x-[15px]' : 'translate-x-[2px]'
        )}
      />
    </button>
  )
}

// ── Skeleton / empty state / headers ──────────────────────────

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
  className
}: {
  icon: LucideIcon
  title: string
  text?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('anim-fade mx-auto flex max-w-[420px] flex-col items-center py-16 text-center', className)}>
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-surface">
        <Icon className="h-5 w-5 text-faint" strokeWidth={1.6} />
      </div>
      <h3 className="font-display text-[19px] font-medium leading-snug text-fg">{title}</h3>
      {text && <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function PageHeader({
  overline,
  title,
  subtitle,
  actions
}: {
  overline?: string
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-7 flex items-end justify-between gap-6">
      <div className="min-w-0">
        {overline && <div className="overline-label mb-1.5">{overline}</div>}
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em] text-fg">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-[560px] text-[13.5px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2 pb-1">{actions}</div>}
    </div>
  )
}

export function SectionTitle({
  children,
  action,
  className
}: {
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('mb-3.5 flex items-baseline justify-between gap-4', className)}>
      <h2 className="font-display text-[18px] font-semibold leading-tight text-fg">{children}</h2>
      {action}
    </div>
  )
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px bg-line', className)} />
}

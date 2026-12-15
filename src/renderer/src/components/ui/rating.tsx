import { Star, X } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/format'

const SIZES = { sm: 15, md: 21, lg: 26 } as const

function StarIcon({ size }: { size: number }) {
  return <Star width={size} height={size} strokeWidth={0} fill="currentColor" aria-hidden />
}

/**
 * Оценка 1–10 с шагом 0.5: пять звёзд, каждая делится на две половины.
 * Мышь, клавиатура (стрелки, Backspace для сброса).
 */
export function RatingStars({
  value,
  onChange,
  size = 'md',
  readOnly,
  allowClear = true,
  className
}: {
  value: number | null
  onChange?: (value: number | null) => void
  size?: keyof typeof SIZES
  readOnly?: boolean
  allowClear?: boolean
  className?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const px = SIZES[size]
  const shown = hover ?? value ?? 0
  const interactive = !readOnly && !!onChange

  const commit = (next: number | null) => {
    if (!onChange) return
    if (next != null) {
      const clamped = Math.min(10, Math.max(1, Math.round(next * 2) / 2))
      onChange(clamped)
    } else {
      onChange(null)
    }
  }

  return (
    <div className={cn('inline-flex items-center gap-2.5', className)}>
      <div
        role={interactive ? 'slider' : 'img'}
        aria-label="Оценка"
        aria-valuemin={1}
        aria-valuemax={10}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value != null ? `${value} из 10` : 'без оценки'}
        tabIndex={interactive ? 0 : -1}
        className={cn('flex items-center gap-[3px] rounded-md', interactive && 'cursor-pointer')}
        onMouseLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (!interactive) return
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault()
            commit((value ?? 0) + 0.5)
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault()
            commit((value ?? 1) - 0.5)
          } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
            e.preventDefault()
            commit(null)
          }
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => {
          const pct = Math.max(0, Math.min(1, (shown - i * 2) / 2)) * 100
          return (
            <span
              key={i}
              className="relative inline-flex leading-none transition-transform duration-100"
              style={{ width: px, height: px }}
              onMouseMove={
                interactive
                  ? (e) => {
                      const rect = e.currentTarget.getBoundingClientRect()
                      const leftHalf = e.clientX - rect.left < rect.width / 2
                      setHover(i * 2 + (leftHalf ? 1 : 2))
                    }
                  : undefined
              }
              onClick={
                interactive
                  ? (e) => {
                      const rect = e.currentTarget.getBoundingClientRect()
                      const leftHalf = e.clientX - rect.left < rect.width / 2
                      const next = i * 2 + (leftHalf ? 1 : 2)
                      commit(next === value ? null : next)
                    }
                  : undefined
              }
            >
              <span className="absolute inset-0 text-line-strong/60 dark:text-line-strong">
                <StarIcon size={px} />
              </span>
              <span className="absolute inset-0 overflow-hidden text-accent" style={{ width: `${pct}%` }}>
                <StarIcon size={px} />
              </span>
            </span>
          )
        })}
      </div>
      {interactive && (
        <span className="flex min-w-[52px] items-baseline gap-0.5">
          <span
            className={cn(
              'font-display font-semibold tabular-nums',
              size === 'lg' ? 'text-[26px]' : size === 'sm' ? 'text-[15px]' : 'text-[19px]',
              shown > 0 ? 'text-fg' : 'text-faint'
            )}
          >
            {shown > 0 ? (Number.isInteger(shown) ? shown : shown.toFixed(1)) : '—'}
          </span>
          <span className="text-[11.5px] text-faint">/10</span>
        </span>
      )}
      {interactive && allowClear && value != null && (
        <button
          type="button"
          onClick={() => commit(null)}
          className="rounded p-1 text-faint transition-colors hover:bg-surface2 hover:text-fg"
          title="Убрать оценку"
          aria-label="Убрать оценку"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

/** Компактная звёздная строка для карточек и списков. */
export function RatingInline({ value, className }: { value: number | null; className?: string }) {
  if (value == null) return null
  const full = Math.floor(value / 2)
  const half = value / 2 - full >= 0.5
  return (
    <span className={cn('inline-flex items-center gap-[1px] text-accent', className)} aria-label={`Оценка ${value} из 10`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const pct = Math.max(0, Math.min(1, (value - i * 2) / 2)) * 100
        return (
          <span key={i} className="relative inline-flex h-3 w-3">
            <Star className="absolute inset-0 h-3 w-3 text-line-strong/50 dark:text-line-strong" strokeWidth={0} fill="currentColor" />
            <span className="absolute inset-0 overflow-hidden text-accent" style={{ width: `${pct}%` }}>
              <Star className="h-3 w-3" strokeWidth={0} fill="currentColor" />
            </span>
          </span>
        )
      })}
      <span className="sr-only">{half ? 'half' : ''}</span>
    </span>
  )
}

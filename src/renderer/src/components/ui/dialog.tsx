import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button, Input, Textarea } from './primitives'
import { cn } from '@/lib/format'

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 'max-w-[560px]',
  bodyClassName
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  width?: string
  bodyClassName?: string
}) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    const timer = window.setTimeout(() => {
      const root = panelRef.current
      if (!root) return
      const target = root.querySelector<HTMLElement>('[data-autofocus], input:not([type=hidden]), textarea, select, button')
      target?.focus()
    }, 40)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(timer)
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-[7vh] sm:p-6 sm:pt-[8vh]">
      <div className="anim-fade fixed inset-0 bg-black/55" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        className={cn('anim-pop relative w-full rounded-xl pop', width)}
      >
        <div className="flex items-start justify-between gap-4 px-6 pb-4 pt-5">
          <div className="min-w-0">
            <h2 className="font-display text-[20px] font-semibold leading-snug text-fg">{title}</h2>
            {description && <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1.5 -mt-1 rounded-md p-1.5 text-faint transition-colors hover:bg-surface2 hover:text-fg"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className={cn('px-6 pb-5', bodyClassName)}>{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 rounded-b-xl border-t border-line bg-surface2/50 px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  text,
  confirmLabel = 'Удалить',
  danger = true,
  busy
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  text?: string
  confirmLabel?: string
  danger?: boolean
  busy?: boolean
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={text}
      width="max-w-[440px]"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy} data-autofocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="hidden" />
    </Dialog>
  )
}

/** Диалог с одним полем — для переименований и коротких вводов. */
export function PromptDialog({
  open,
  onClose,
  onSubmit,
  title,
  label,
  initialValue = '',
  placeholder,
  submitLabel = 'Сохранить',
  multiline
}: {
  open: boolean
  onClose: () => void
  onSubmit: (value: string) => void
  title: string
  label: string
  initialValue?: string
  placeholder?: string
  submitLabel?: string
  multiline?: boolean
}) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => {
        if (ref.current) {
          ref.current.value = initialValue
          ref.current.focus()
          ref.current.select?.()
        }
      }, 40)
      return () => window.clearTimeout(timer)
    }
  }, [open, initialValue])

  const submit = () => {
    const value = ref.current?.value.trim() ?? ''
    if (!value) return
    onSubmit(value)
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      width="max-w-[460px]"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={submit}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-medium text-fg">{label}</span>
        {multiline ? (
          <Textarea ref={ref} rows={4} placeholder={placeholder} defaultValue={initialValue} />
        ) : (
          <Input
            ref={ref}
            placeholder={placeholder}
            defaultValue={initialValue}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
          />
        )}
      </label>
    </Dialog>
  )
}

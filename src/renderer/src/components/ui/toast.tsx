import { Check, CircleAlert, Info, X } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/format'

export interface ToastOptions {
  title: string
  description?: string
  variant?: 'default' | 'error' | 'success'
  action?: { label: string; onClick: () => void }
  duration?: number
}

interface ToastItem extends ToastOptions {
  id: number
}

const ToastContext = createContext<{ toast: (options: ToastOptions) => void }>({ toast: () => undefined })

export function useToast(): { toast: (options: ToastOptions) => void } {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const idRef = useRef(1)

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback(
    (options: ToastOptions) => {
      const id = idRef.current++
      setItems((prev) => [...prev.slice(-3), { ...options, id }])
      const duration = options.duration ?? (options.action ? 7000 : options.variant === 'error' ? 6500 : 4200)
      window.setTimeout(() => dismiss(id), duration)
    },
    [dismiss]
  )

  const value = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[360px] flex-col gap-2">
          {items.map((item) => {
            const Icon = item.variant === 'error' ? CircleAlert : item.variant === 'success' ? Check : Info
            return (
              <div
                key={item.id}
                role="status"
                className="anim-toast pointer-events-auto flex items-start gap-2.5 rounded-lg pop px-3.5 py-3"
              >
                <Icon
                  className={cn(
                    'mt-0.5 h-4 w-4 shrink-0',
                    item.variant === 'error' ? 'text-danger' : item.variant === 'success' ? 'text-success' : 'text-accent'
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium leading-snug text-fg">{item.title}</div>
                  {item.description && (
                    <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{item.description}</div>
                  )}
                  {item.action && (
                    <button
                      type="button"
                      onClick={() => {
                        item.action?.onClick()
                        dismiss(item.id)
                      }}
                      className="mt-1.5 text-[12.5px] font-medium text-accent hover:underline"
                    >
                      {item.action.label}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  className="-mr-1 -mt-0.5 rounded p-1 text-faint hover:bg-surface2 hover:text-fg"
                  aria-label="Закрыть уведомление"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          })}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  )
}

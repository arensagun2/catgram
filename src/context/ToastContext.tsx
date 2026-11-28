import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircleCheck, faCircleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons'

type Kind = 'success' | 'error' | 'info'
interface Toast {
  id: number
  message: string
  kind: Kind
  leaving: boolean
}

type ToastFn = (message: string, kind?: Kind) => void
const ToastContext = createContext<ToastFn | null>(null)

const ICONS = { success: faCircleCheck, error: faCircleExclamation, info: faCircleInfo }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 280)
  }, [])

  const push = useCallback<ToastFn>(
    (message, kind = 'info') => {
      const id = nextId.current++
      setToasts((list) => [...list.slice(-3), { id, message, kind, leaving: false }])
      window.setTimeout(() => dismiss(id), kind === 'error' ? 5000 : 3000)
    },
    [dismiss],
  )

  const value = useMemo(() => push, [push])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="toasts" role="status" aria-live="polite">
          {toasts.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`toast toast--${t.kind}${t.leaving ? ' is-leaving' : ''}`}
              onClick={() => dismiss(t.id)}
            >
              <FontAwesomeIcon icon={ICONS[t.kind]} />
              <span>{t.message}</span>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export function useToast(): ToastFn {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}

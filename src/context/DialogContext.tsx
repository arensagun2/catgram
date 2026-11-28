import { createContext, useCallback, useContext, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import Modal from '../components/Modal'

interface ConfirmOptions {
  title: string
  message?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>
const DialogContext = createContext<ConfirmFn | null>(null)

export function DialogProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null)
  const [open, setOpen] = useState(false)
  const resolver = useRef<((v: boolean) => void) | null>(null)

  const confirm = useCallback<ConfirmFn>((o) => {
    resolver.current?.(false)
    setOpts(o)
    setOpen(true)
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve
    })
  }, [])

  const finish = (result: boolean) => {
    resolver.current?.(result)
    resolver.current = null
    setOpen(false)
  }

  return (
    <DialogContext.Provider value={confirm}>
      {children}
      <Modal open={open} onClose={() => finish(false)} size="sm" labelledBy="confirm-title">
        {opts && (
          <div className="confirm">
            <h2 id="confirm-title">{opts.title}</h2>
            {opts.message && <div className="confirm__message">{opts.message}</div>}
            <div className="dialog-actions">
              <button type="button" className="btn btn--ghost" onClick={() => finish(false)}>
                {opts.cancelLabel ?? 'Cancel'}
              </button>
              <button
                type="button"
                className={`btn ${opts.danger ? 'btn--danger' : 'btn--primary'}`}
                onClick={() => finish(true)}
                autoFocus
              >
                {opts.confirmLabel ?? 'Confirm'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DialogContext.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export function useConfirm(): ConfirmFn {
  const ctx = useContext(DialogContext)
  if (!ctx) throw new Error('useConfirm must be used inside <DialogProvider>')
  return ctx
}

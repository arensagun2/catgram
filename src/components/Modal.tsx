import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { usePresence } from '../hooks/usePresence'

interface ModalProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'full'
  labelledBy?: string
  className?: string
  /** When false, Escape and backdrop clicks do nothing (e.g. while uploading). */
  dismissable?: boolean
  showClose?: boolean
}

let openCount = 0
// Open modals, newest last: only the top one reacts to Escape.
const stack: symbol[] = []

function lockScroll() {
  if (openCount++ === 0) {
    const gap = window.innerWidth - document.documentElement.clientWidth
    document.body.style.setProperty('--scrollbar-gap', `${gap}px`)
    document.body.classList.add('scroll-locked')
  }
}
function unlockScroll() {
  if (--openCount <= 0) {
    openCount = 0
    document.body.classList.remove('scroll-locked')
  }
}

export default function Modal({
  open,
  onClose,
  children,
  size = 'md',
  labelledBy,
  className = '',
  dismissable = true,
  showClose = true,
}: ModalProps) {
  const { mounted, visible } = usePresence(open, 260)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const pressedBackdrop = useRef(false)
  const closeRef = useRef(onClose)
  const dismissRef = useRef(dismissable)

  useEffect(() => {
    closeRef.current = onClose
    dismissRef.current = dismissable
  })

  useEffect(() => {
    if (!mounted) return
    lockScroll()
    return unlockScroll
  }, [mounted])

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const id = Symbol('modal')
    stack.push(id)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissRef.current && stack[stack.length - 1] === id) {
        e.stopPropagation()
        closeRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    const t = window.setTimeout(() => {
      const panel = panelRef.current
      if (panel && !panel.contains(document.activeElement)) {
        const target = panel.querySelector<HTMLElement>('[autofocus], input, textarea, select, button:not(.modal__close)')
        ;(target ?? panel).focus({ preventScroll: true })
      }
    }, 30)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(t)
      stack.splice(stack.indexOf(id), 1)
      previous?.focus?.({ preventScroll: true })
    }
  }, [open])

  if (!mounted) return null

  return createPortal(
    <div
      className={`modal-backdrop modal-backdrop--${size}${visible ? ' is-visible' : ''}`}
      onMouseDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget
      }}
      onMouseUp={(e) => {
        if (pressedBackdrop.current && e.target === e.currentTarget && dismissable) onClose()
        pressedBackdrop.current = false
      }}
    >
      <div
        ref={panelRef}
        className={`modal modal--${size} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        {showClose && dismissable && (
          <button type="button" className="icon-btn modal__close" onClick={onClose} aria-label="Close">
            <FontAwesomeIcon icon={faXmark} />
          </button>
        )}
        {children}
      </div>
    </div>,
    document.body,
  )
}

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { usePresence } from '../hooks/usePresence'

export interface MenuItem {
  label: string
  icon?: IconDefinition
  onSelect: () => void
  danger?: boolean
}

interface MenuProps {
  trigger: ReactNode
  label: string
  items: MenuItem[]
  align?: 'left' | 'right'
  triggerClassName?: string
}

export default function Menu({ trigger, label, items, align = 'right', triggerClassName = 'icon-btn' }: MenuProps) {
  const [open, setOpen] = useState(false)
  const { mounted, visible } = usePresence(open, 160)
  const root = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!items.length) return null

  return (
    <div className="menu" ref={root}>
      <button
        type="button"
        className={triggerClassName}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {trigger}
      </button>
      {mounted && (
        <div className={`menu__list menu__list--${align}${visible ? ' is-visible' : ''}`} role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`menu__item${item.danger ? ' is-danger' : ''}`}
              onClick={() => {
                setOpen(false)
                item.onSelect()
              }}
            >
              {item.icon && <FontAwesomeIcon icon={item.icon} fixedWidth />}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

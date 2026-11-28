import { useEffect, useState } from 'react'

/**
 * Keeps an element mounted long enough to play its exit animation.
 * `visible` flips one frame after mount so CSS transitions run on enter too.
 */
export function usePresence(open: boolean, exitMs = 240) {
  const [mounted, setMounted] = useState(open)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (open) {
      setMounted(true)
      let inner = 0
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setVisible(true))
      })
      return () => {
        cancelAnimationFrame(outer)
        cancelAnimationFrame(inner)
      }
    }
    setVisible(false)
    const t = window.setTimeout(() => setMounted(false), exitMs)
    return () => window.clearTimeout(t)
  }, [open, exitMs])

  return { mounted, visible }
}

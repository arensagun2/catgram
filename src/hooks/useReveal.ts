import { useEffect, useRef, useState } from 'react'

/** Adds a one-time "revealed" state when the element scrolls into view. */
export function useReveal<T extends Element>(rootMargin = '0px 0px -8% 0px') {
  const ref = useRef<T | null>(null)
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || revealed) return
    if (!('IntersectionObserver' in window)) {
      setRevealed(true)
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRevealed(true)
          io.disconnect()
        }
      },
      { rootMargin },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [revealed, rootMargin])

  return { ref, revealed }
}

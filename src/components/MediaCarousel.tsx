import { useEffect, useRef, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faChevronLeft, faChevronRight, faHeart } from '@fortawesome/free-solid-svg-icons'
import type { MediaItem } from '../types'

interface CarouselProps {
  media: MediaItem[]
  alt: string
  /** Arrow keys change slides while mounted (used in full-screen view). */
  keyboard?: boolean
  onDoubleTap?: () => void
  variant?: 'feed' | 'full' | 'preview'
}

export default function MediaCarousel({ media, alt, keyboard = false, onDoubleTap, variant = 'feed' }: CarouselProps) {
  const [index, setIndex] = useState(0)
  const [drag, setDrag] = useState(0)
  const [burst, setBurst] = useState(0)
  const videos = useRef<(HTMLVideoElement | null)[]>([])
  const start = useRef<{ x: number; y: number; id: number; locked: boolean | null } | null>(null)
  const lastTap = useRef(0)
  const viewport = useRef<HTMLDivElement | null>(null)
  const count = media.length
  const current = Math.min(index, Math.max(0, count - 1))

  const go = (i: number) => setIndex(Math.max(0, Math.min(count - 1, i)))

  // Pause videos that slide out of view.
  useEffect(() => {
    videos.current.forEach((v, i) => {
      if (v && i !== current && !v.paused) v.pause()
    })
  }, [current])

  useEffect(() => {
    if (!keyboard || count < 2) return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, [contenteditable]')) return
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1))
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(count - 1, i + 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keyboard, count])

  const like = () => {
    if (!onDoubleTap) return
    onDoubleTap()
    setBurst((n) => n + 1)
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, locked: null }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current
    if (!s || s.id !== e.pointerId) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (s.locked === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) s.locked = Math.abs(dx) > Math.abs(dy)
    if (s.locked) {
      const atEdge = (current === 0 && dx > 0) || (current === count - 1 && dx < 0)
      setDrag(atEdge ? dx * 0.3 : dx)
    }
  }
  const onPointerEnd = (e: React.PointerEvent) => {
    const s = start.current
    if (!s || s.id !== e.pointerId) return
    const width = viewport.current?.clientWidth ?? 1
    if (s.locked && Math.abs(drag) > width * 0.18) go(current + (drag < 0 ? 1 : -1))
    if (s.locked === null && e.type === 'pointerup') {
      const now = Date.now()
      if (now - lastTap.current < 300) {
        like()
        lastTap.current = 0
      } else lastTap.current = now
    }
    setDrag(0)
    start.current = null
  }

  if (!count) return null

  return (
    <div className={`carousel carousel--${variant}`}>
      <div
        ref={viewport}
        className="carousel__viewport"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).tagName !== 'VIDEO') like()
        }}
      >
        <div
          className={`carousel__track${drag ? ' is-dragging' : ''}`}
          style={{ transform: `translate3d(calc(${-current * 100}% + ${drag}px), 0, 0)` }}
        >
          {media.map((m, i) => (
            <div className="carousel__slide" key={m.path || m.url} aria-hidden={i !== current}>
              {m.type === 'video' ? (
                <video
                  ref={(el) => {
                    videos.current[i] = el
                  }}
                  src={m.url}
                  controls
                  playsInline
                  preload="metadata"
                  className="carousel__media"
                />
              ) : (
                <>
                  <img src={m.url} alt="" className="carousel__backdrop" aria-hidden="true" loading="lazy" draggable={false} />
                  <img
                    src={m.url}
                    alt={count > 1 ? `${alt} (${i + 1} of ${count})` : alt}
                    className="carousel__media"
                    loading={i === 0 ? 'eager' : 'lazy'}
                    draggable={false}
                    onLoad={(e) => e.currentTarget.classList.add('is-loaded')}
                  />
                </>
              )}
            </div>
          ))}
        </div>

        {burst > 0 && (
          <span key={burst} className="carousel__burst" aria-hidden="true">
            <FontAwesomeIcon icon={faHeart} />
          </span>
        )}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            className="carousel__arrow carousel__arrow--prev"
            onClick={() => go(current - 1)}
            disabled={current === 0}
            aria-label="Previous photo"
          >
            <FontAwesomeIcon icon={faChevronLeft} />
          </button>
          <button
            type="button"
            className="carousel__arrow carousel__arrow--next"
            onClick={() => go(current + 1)}
            disabled={current === count - 1}
            aria-label="Next photo"
          >
            <FontAwesomeIcon icon={faChevronRight} />
          </button>
          <span className="carousel__counter">
            {current + 1} / {count}
          </span>
          <div className="carousel__dots" role="tablist" aria-label="Choose photo">
            {media.map((m, i) => (
              <button
                key={m.path || m.url}
                type="button"
                role="tab"
                aria-selected={i === current}
                aria-label={`Show item ${i + 1}`}
                className={`carousel__dot${i === current ? ' is-active' : ''}`}
                onClick={() => go(i)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

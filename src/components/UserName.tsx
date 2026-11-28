import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { getProfileCached, getUserStats } from '../api/users'
import type { UserStats } from '../api/users'
import type { Profile } from '../types'
import { usePresence } from '../hooks/usePresence'
import { formatCount } from '../lib/time'
import { isAdminUid } from '../lib/admins'
import Avatar from './Avatar'

const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches

interface UserNameProps {
  uid: string
  name: string
  className?: string
}

/** A poster's random name; hovering shows a profile card next to the mouse. */
export default function UserName({ uid, name, className = '' }: UserNameProps) {
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null)
  const showTimer = useRef(0)
  const hideTimer = useRef(0)

  useEffect(
    () => () => {
      window.clearTimeout(showTimer.current)
      window.clearTimeout(hideTimer.current)
    },
    [],
  )

  const cancelHide = () => window.clearTimeout(hideTimer.current)
  const scheduleHide = () => {
    window.clearTimeout(showTimer.current)
    hideTimer.current = window.setTimeout(() => setAnchor(null), 180)
  }

  return (
    <>
      <Link
        to={`/u/${uid}`}
        className={`username ${className}`}
        onMouseEnter={(e) => {
          if (!canHover()) return
          cancelHide()
          const pos = { x: e.clientX, y: e.clientY }
          window.clearTimeout(showTimer.current)
          showTimer.current = window.setTimeout(() => setAnchor(pos), 280)
        }}
        onMouseLeave={scheduleHide}
        onClick={() => {
          window.clearTimeout(showTimer.current)
          setAnchor(null)
        }}
      >
        {name}
      </Link>
      <HoverCard uid={uid} name={name} anchor={anchor} onEnter={cancelHide} onLeave={scheduleHide} />
    </>
  )
}

interface HoverCardProps {
  uid: string
  name: string
  anchor: { x: number; y: number } | null
  onEnter: () => void
  onLeave: () => void
}

function HoverCard({ uid, name, anchor, onEnter, onLeave }: HoverCardProps) {
  const { mounted, visible } = usePresence(!!anchor, 180)
  const [last, setLast] = useState(anchor)
  const [pos, setPos] = useState<{ left: number; top: number; flipX: boolean; flipY: boolean } | null>(null)
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [stats, setStats] = useState<UserStats | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)

  if (anchor && anchor !== last) setLast(anchor)
  const point = anchor ?? last

  useEffect(() => {
    if (!anchor) return
    let alive = true
    getProfileCached(uid).then((p) => alive && setProfile(p), () => alive && setProfile(null))
    getUserStats(uid).then((s) => alive && setStats(s), () => {})
    return () => {
      alive = false
    }
  }, [anchor, uid])

  useLayoutEffect(() => {
    const el = cardRef.current
    if (!mounted || !el || !point) return
    const gap = 16
    const { width, height } = el.getBoundingClientRect()
    const flipX = point.x + gap + width > window.innerWidth - 8
    const flipY = point.y + gap + height > window.innerHeight - 8
    setPos({
      left: Math.max(8, flipX ? point.x - gap - width : point.x + gap),
      top: Math.max(8, flipY ? point.y - gap - height : point.y + gap),
      flipX,
      flipY,
    })
  }, [mounted, point, profile, stats])

  if (!mounted || !point) return null

  const origin = pos ? `${pos.flipY ? 'bottom' : 'top'} ${pos.flipX ? 'right' : 'left'}` : 'top left'

  return createPortal(
    <div
      ref={cardRef}
      className={`hover-card${visible && pos ? ' is-visible' : ''}`}
      style={{ left: pos?.left ?? point.x + 16, top: pos?.top ?? point.y + 16, transformOrigin: origin }}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <div className="hover-card__head">
        <Avatar seed={uid} size={44} />
        <div>
          <Link to={`/u/${uid}`} className="hover-card__name">
            {profile?.name ?? name}
          </Link>
          {isAdminUid(uid) && <span className="badge">Admin</span>}
        </div>
      </div>
      {profile === null ? (
        <p className="hover-card__about muted">This account no longer exists.</p>
      ) : profile?.about ? (
        <p className="hover-card__about">{profile.about}</p>
      ) : null}
      <div className="hover-card__stats">
        <div>
          <strong>{stats ? formatCount(stats.posts) : <span className="skeleton skeleton--num" />}</strong>
          <span>Posts</span>
        </div>
        <div>
          <strong>{stats ? formatCount(stats.comments) : <span className="skeleton skeleton--num" />}</strong>
          <span>Comments</span>
        </div>
      </div>
    </div>,
    document.body,
  )
}

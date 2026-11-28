import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCat } from '@fortawesome/free-solid-svg-icons'

// Muted, neutral swatches that sit well on the beige background.
const SWATCHES = ['#87a96b', '#a8a17d', '#b5a48b', '#8f9b8a', '#c2a68c', '#9aa58d', '#a39382', '#7f8f7a']

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export default function Avatar({ seed, size = 40 }: { seed: string; size?: number }) {
  const bg = SWATCHES[hash(seed) % SWATCHES.length]
  const tilt = (hash(seed + 't') % 21) - 10
  return (
    <span className="avatar" style={{ width: size, height: size, background: bg, fontSize: size * 0.46 }} aria-hidden="true">
      <FontAwesomeIcon icon={faCat} style={{ transform: `rotate(${tilt}deg)` }} />
    </span>
  )
}

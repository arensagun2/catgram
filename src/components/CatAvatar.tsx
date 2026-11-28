import type { Cat } from '../types'
import Avatar from './Avatar'

export default function CatAvatar({ cat, size = 40 }: { cat: Pick<Cat, 'id' | 'photo' | 'name'>; size?: number }) {
  if (cat.photo) {
    return <img src={cat.photo.url} alt="" className="cat-avatar" style={{ width: size, height: size }} loading="lazy" />
  }
  return <Avatar seed={cat.id} size={size} />
}

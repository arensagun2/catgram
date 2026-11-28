import type { Post } from '../types'

// Tiny event bus so feeds and profile grids update when a post changes elsewhere.
export type PostEvent = { kind: 'created' | 'updated'; post: Post } | { kind: 'deleted'; id: string }

const target = new EventTarget()

export function emitPostEvent(e: PostEvent) {
  target.dispatchEvent(new CustomEvent('post', { detail: e }))
}

export function onPostEvent(fn: (e: PostEvent) => void): () => void {
  const handler = (ev: Event) => fn((ev as CustomEvent<PostEvent>).detail)
  target.addEventListener('post', handler)
  return () => target.removeEventListener('post', handler)
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCat, faMagnifyingGlass, faRotateRight, faUpload } from '@fortawesome/free-solid-svg-icons'
import { fetchFeed } from '../api/posts'
import type { Cursor } from '../api/posts'
import type { Post } from '../types'
import { useAuth } from '../context/AuthContext'
import { useComposer } from '../context/ComposerContext'
import { onPostEvent } from '../lib/events'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll'
import PostCard from '../components/PostCard'
import PostSkeleton from '../components/PostSkeleton'

interface FeedState {
  posts: Post[]
  cursor: Cursor
  done: boolean
  loading: boolean
  error: boolean
}

const INITIAL: FeedState = { posts: [], cursor: null, done: false, loading: true, error: false }

export default function FeedPage() {
  const [params] = useSearchParams()
  const q = (params.get('q') ?? '').trim()
  const { user, canPost } = useAuth()
  const { openComposer } = useComposer()
  const [state, setState] = useState<FeedState>(INITIAL)
  const request = useRef(0)
  const stateRef = useRef(state)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  const load = useCallback(
    async (reset: boolean) => {
      const id = ++request.current
      const cursor = reset ? null : stateRef.current.cursor
      setState((s) => (reset ? { ...INITIAL } : { ...s, loading: true, error: false }))
      try {
        // Search refines results in the browser, so keep fetching until a page
        // has something to show (or the results run out).
        let page = await fetchFeed(cursor, q)
        let found = page.posts
        while (q && !page.done && found.length < 3) {
          page = await fetchFeed(page.cursor, q)
          found = [...found, ...page.posts]
        }
        if (id !== request.current) return
        setState((s) => {
          const seen = new Set(reset ? [] : s.posts.map((p) => p.id))
          const posts = [...(reset ? [] : s.posts), ...found.filter((p) => !seen.has(p.id))]
          return { posts, cursor: page.cursor, done: page.done, loading: false, error: false }
        })
      } catch (err) {
        console.error(err)
        if (id === request.current) setState((s) => ({ ...s, loading: false, error: true }))
      }
    },
    [q],
  )

  useEffect(() => {
    void load(true)
  }, [load])

  useEffect(
    () =>
      onPostEvent((e) => {
        setState((s) => {
          if (e.kind === 'deleted') return { ...s, posts: s.posts.filter((p) => p.id !== e.id) }
          if (e.kind === 'updated') return { ...s, posts: s.posts.map((p) => (p.id === e.post.id ? e.post : p)) }
          if (e.kind === 'created' && !q) return { ...s, posts: [e.post, ...s.posts] }
          return s
        })
      }),
    [q],
  )

  const sentinel = useInfiniteScroll(() => {
    const s = stateRef.current
    if (!s.loading && !s.done && !s.error) void load(false)
  }, !state.done && !state.error)

  const { posts, loading, done, error } = state
  const firstLoad = loading && posts.length === 0

  return (
    <div className="feed">
      {!user && !q && (
        <section className="hero">
          <span className="hero__icon">
            <FontAwesomeIcon icon={faCat} />
          </span>
          <h1>
            Share your cat. <span className="muted">Stay anonymous.</span>
          </h1>
          <p>
            Every account gets a random name. No emails or personal details are ever shown, just cats.
          </p>
          <div className="hero__actions">
            <Link to="/signin" className="btn btn--primary">
              Join InstaCat
            </Link>
          </div>
        </section>
      )}

      {q && (
        <div className="feed__heading">
          <h1>
            <FontAwesomeIcon icon={faMagnifyingGlass} /> Results for “{q}”
          </h1>
          <Link to="/" className="btn btn--ghost btn--sm">
            Clear
          </Link>
        </div>
      )}

      <div className="feed__list">
        {posts.map((p) => (
          <PostCard key={p.id} post={p} />
        ))}
        {firstLoad && (
          <>
            <PostSkeleton />
            <PostSkeleton />
          </>
        )}
      </div>

      {!loading && !error && posts.length === 0 && (
        <div className="empty">
          <span className="empty__icon">
            <FontAwesomeIcon icon={q ? faMagnifyingGlass : faCat} />
          </span>
          {q ? (
            <>
              <h2>No cats found</h2>
              <p className="muted">Try a cat’s name, a word from a description, or someone’s random name.</p>
            </>
          ) : (
            <>
              <h2>No posts yet</h2>
              <p className="muted">Be the first to share a cat!</p>
              {canPost && (
                <button type="button" className="btn btn--primary" onClick={() => openComposer()}>
                  <FontAwesomeIcon icon={faUpload} /> Upload
                </button>
              )}
            </>
          )}
        </div>
      )}

      {error && (
        <div className="empty empty--compact">
          <p className="muted">Couldn’t load posts.</p>
          <button type="button" className="btn btn--soft" onClick={() => load(posts.length === 0)}>
            <FontAwesomeIcon icon={faRotateRight} /> Try again
          </button>
        </div>
      )}

      {!firstLoad && loading && <div className="loader" aria-label="Loading more" />}
      <div ref={sentinel} className="feed__sentinel" />
      {done && posts.length > 0 && <p className="feed__end">You’re all caught up 🐾</p>}
    </div>
  )
}

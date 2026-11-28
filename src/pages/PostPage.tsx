import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faArrowLeft, faCat } from '@fortawesome/free-solid-svg-icons'
import { watchPost } from '../api/posts'
import type { Post } from '../types'
import Modal from '../components/Modal'
import PostCard from '../components/PostCard'

/** A single post at /p/:id: a full-screen overlay over the feed, or a standalone page for shared links. */
export default function PostPage({ modal = false }: { modal?: boolean }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [post, setPost] = useState<Post | null | undefined>(undefined)
  const [open, setOpen] = useState(true)

  useEffect(() => {
    setPost(undefined)
    return watchPost(id, setPost, () => setPost(null))
  }, [id])

  useEffect(() => {
    if (post) document.title = `${post.catName} · InstaCat`
    return () => {
      document.title = 'InstaCat'
    }
  }, [post])

  const close = () => {
    if (!modal) {
      navigate('/')
      return
    }
    setOpen(false)
    window.setTimeout(() => navigate(-1), 220)
  }

  const content =
    post === undefined ? (
      <div className="post-loading">
        <div className="loader" />
      </div>
    ) : post === null ? (
      <div className="empty">
        <span className="empty__icon">
          <FontAwesomeIcon icon={faCat} />
        </span>
        <h2>This post isn’t here anymore</h2>
        <p className="muted">It may have been deleted by its owner or removed by an admin.</p>
        <Link to="/" className="btn btn--primary">
          Back to the feed
        </Link>
      </div>
    ) : (
      <PostCard key={post.id} post={post} variant="full" onDeleted={close} />
    )

  if (modal) {
    return (
      <Modal open={open} onClose={close} size="full" className="post-modal" labelledBy={post ? `post-title-${post.id}` : undefined}>
        {content}
      </Modal>
    )
  }

  return (
    <div className="post-page">
      <button type="button" className="btn btn--ghost btn--sm post-page__back" onClick={close}>
        <FontAwesomeIcon icon={faArrowLeft} /> Feed
      </button>
      {content}
    </div>
  )
}

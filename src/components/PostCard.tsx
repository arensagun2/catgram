import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faComment,
  faEllipsis,
  faExpand,
  faFlag,
  faHeart,
  faPen,
  faShareNodes,
  faTrash,
} from '@fortawesome/free-solid-svg-icons'
import { faComment as faCommentOutline, faFlag as faFlagOutline, faHeart as faHeartOutline } from '@fortawesome/free-regular-svg-icons'
import type { Post } from '../types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../context/DialogContext'
import { useComposer } from '../context/ComposerContext'
import { useGuard } from '../hooks/useGuard'
import { useReveal } from '../hooks/useReveal'
import { countComments, deletePost, postUrl, setLiked } from '../api/posts'
import { copyText } from '../lib/clipboard'
import { formatCount, formatDate, formatFull, timeAgo } from '../lib/time'
import Avatar from './Avatar'
import UserName from './UserName'
import MediaCarousel from './MediaCarousel'
import Comments from './Comments'
import Menu from './Menu'
import type { MenuItem } from './Menu'
import ReportDialog from './ReportDialog'
import CatAvatar from './CatAvatar'
import { getCatsCached } from '../api/cats'
import type { Cat } from '../types'

interface PostCardProps {
  post: Post
  variant?: 'feed' | 'full'
  /** Called after the post is deleted from the full-screen view. */
  onDeleted?: () => void
}

export default function PostCard({ post, variant = 'feed', onDeleted }: PostCardProps) {
  const { user, isAdmin } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const guard = useGuard()
  const { openComposer } = useComposer()
  const navigate = useNavigate()
  const location = useLocation()
  const { ref, revealed } = useReveal<HTMLElement>()
  const [postCats, setPostCats] = useState<Cat[]>([])

  // The cats in this post, so their names link to the owner's profile.
  const catKey = post.catIds.join(',')
  useEffect(() => {
    if (!catKey || (!revealed && variant === 'feed')) return
    let alive = true
    const ids = catKey.split(',')
    getCatsCached(post.authorUid).then(
      (all) => alive && setPostCats(ids.map((id) => all.find((c) => c.id === id)).filter((c): c is Cat => !!c)),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [catKey, post.authorUid, revealed, variant])

  const full = variant === 'full'
  const uid = user?.uid
  const isOwn = !!uid && uid === post.authorUid

  // Optimistic likes, re-synced whenever the post prop changes.
  const [likes, setLikes] = useState(post.likes)
  const [syncedLikes, setSyncedLikes] = useState(post.likes)
  if (post.likes !== syncedLikes) {
    setSyncedLikes(post.likes)
    setLikes(post.likes)
  }
  const liked = !!uid && likes.includes(uid)
  const [popKey, setPopKey] = useState(0)

  const [showComments, setShowComments] = useState(full)
  // Keep comments mounted after first open so closing can animate.
  const [commentsMounted, setCommentsMounted] = useState(full)
  if (showComments && !commentsMounted) setCommentsMounted(true)
  const [commentCount, setCommentCount] = useState<number | null>(null)
  const [reporting, setReporting] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (full || !revealed) return
    let alive = true
    countComments(post.id).then((n) => alive && setCommentCount(n), () => {})
    return () => {
      alive = false
    }
  }, [post.id, full, revealed])

  const toggleLike = async (force?: boolean) => {
    if (!guard() || !uid) return
    const next = force ?? !liked
    if (next === liked) return
    setLikes((l) => (next ? [...l, uid] : l.filter((x) => x !== uid)))
    if (next) setPopKey((k) => k + 1)
    try {
      await setLiked(post.id, uid, next)
    } catch {
      setLikes(post.likes)
      toast('Could not save your like.', 'error')
    }
  }

  const share = async () => {
    const ok = await copyText(postUrl(post.id))
    toast(ok ? 'Link copied. Share it with your friends!' : 'Could not copy the link.', ok ? 'success' : 'error')
  }

  const openFull = () => navigate(`/p/${post.id}`, { state: { background: location } })

  const remove = async () => {
    const ok = await confirm({
      title: isOwn ? 'Delete this post?' : 'Delete this post as admin?',
      message: 'The photos, videos and comments will be removed for good.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    setDeleting(true)
    try {
      await deletePost(post)
      toast('Post deleted.', 'success')
      onDeleted?.()
    } catch {
      setDeleting(false)
      toast('Could not delete the post.', 'error')
    }
  }

  const menu: MenuItem[] = []
  if (isOwn && !isAdmin) menu.push({ label: 'Edit post', icon: faPen, onSelect: () => openComposer(post) })
  if (isOwn || isAdmin) menu.push({ label: isOwn ? 'Delete post' : 'Delete post (admin)', icon: faTrash, onSelect: remove, danger: true })

  const edited = post.updatedAt && post.createdAt && post.updatedAt.getTime() - post.createdAt.getTime() > 60_000
  const shownComments = commentCount ?? 0

  return (
    <article
      ref={ref}
      className={`post post--${variant}${revealed || full ? ' is-revealed' : ''}${deleting ? ' is-deleting' : ''}`}
      aria-labelledby={`post-title-${post.id}`}
    >
      <div className="post__media">
        <MediaCarousel
          media={post.media}
          alt={`${post.catName}, posted by ${post.authorName}`}
          keyboard={full}
          variant={full ? 'full' : 'feed'}
          onDoubleTap={() => toggleLike(true)}
        />
      </div>

      <div className="post__side">
        <header className="post__header">
          <Avatar seed={post.authorUid} size={full ? 42 : 40} />
          <div className="post__byline">
            <UserName uid={post.authorUid} name={post.authorName} className="post__author" />
            <span className="post__date">
              <time dateTime={post.createdAt?.toISOString()} title={formatFull(post.createdAt)}>
                {formatDate(post.createdAt)}
              </time>
              <span aria-hidden="true"> · </span>
              {timeAgo(post.createdAt)}
              {edited && <span className="post__edited" title={`Edited ${formatFull(post.updatedAt)}`}> · edited</span>}
            </span>
          </div>
          <Menu label="Post options" items={menu} trigger={<FontAwesomeIcon icon={faEllipsis} />} />
        </header>

        <div className="post__content">
          <h2 className="post__title" id={`post-title-${post.id}`}>
            {postCats.length ? (
              <span className="post__cats">
                {postCats.map((c, i) => (
                  <span key={c.id}>
                    {i > 0 && <span className="post__cats-sep">{i === postCats.length - 1 ? ' & ' : ', '}</span>}
                    <Link to={`/u/${post.authorUid}?cat=${c.id}`} className="cat-link" title={`See all posts with ${c.name}`}>
                      <CatAvatar cat={c} size={26} />
                      {c.name}
                    </Link>
                  </span>
                ))}
              </span>
            ) : (
              post.catName
            )}
          </h2>
          {post.description && <p className="post__desc">{post.description}</p>}
        </div>

        <div className="post__actions">
          <button
            type="button"
            className={`action action--like${liked ? ' is-active' : ''}`}
            onClick={() => toggleLike()}
            aria-pressed={liked}
            aria-label={liked ? 'Unlike' : 'Like'}
          >
            <span className="action__icon" key={popKey}>
              <FontAwesomeIcon icon={liked ? faHeart : faHeartOutline} />
            </span>
            <span>{formatCount(likes.length)}</span>
          </button>

          <button
            type="button"
            className={`action${showComments && !full ? ' is-on' : ''}`}
            onClick={() => (full ? document.getElementById(`comments-${post.id}`)?.querySelector('textarea')?.focus() : setShowComments((v) => !v))}
            aria-expanded={full ? undefined : showComments}
            aria-label="Comments"
          >
            <span className="action__icon">
              <FontAwesomeIcon icon={showComments && !full ? faComment : faCommentOutline} />
            </span>
            <span>{commentCount === null && !full ? '' : formatCount(shownComments)}</span>
          </button>

          <button type="button" className="action" onClick={share} aria-label="Copy link to post" title="Copy link">
            <span className="action__icon">
              <FontAwesomeIcon icon={faShareNodes} />
            </span>
            <span className="action__label">Share</span>
          </button>

          {!full && (
            <button type="button" className="action" onClick={openFull} aria-label="Open full screen" title="Open full screen">
              <span className="action__icon">
                <FontAwesomeIcon icon={faExpand} />
              </span>
            </button>
          )}

          <span className="post__spacer" />

          {!isOwn && (
            <button
              type="button"
              className="action action--report"
              onClick={() => guard({ allowRestricted: true }) && setReporting(true)}
              aria-label="Report post"
              title="Report post"
            >
              <span className="action__icon">
                <FontAwesomeIcon icon={reporting ? faFlag : faFlagOutline} />
              </span>
            </button>
          )}
        </div>

        <div className={`post__comments${showComments ? ' is-open' : ''}`} id={`comments-${post.id}`}>
          <div className="post__comments-inner">
            {commentsMounted && (
              <Comments
                postId={post.id}
                postAuthorUid={post.authorUid}
                onCount={setCommentCount}
                autoFocus={!full && showComments}
              />
            )}
          </div>
        </div>
      </div>

      {uid && !isOwn && (
        <ReportDialog
          open={reporting}
          onClose={() => setReporting(false)}
          title="Report post"
          target={{ type: 'post', id: post.id, uid: post.authorUid, postId: post.id }}
        />
      )}
    </article>
  )
}

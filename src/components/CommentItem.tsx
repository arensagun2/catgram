import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faEllipsis, faFlag, faThumbsDown, faThumbsUp, faTrash } from '@fortawesome/free-solid-svg-icons'
import {
  faThumbsDown as faThumbsDownOutline,
  faThumbsUp as faThumbsUpOutline,
} from '@fortawesome/free-regular-svg-icons'
import type { Comment } from '../types'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../context/DialogContext'
import { useGuard } from '../hooks/useGuard'
import { deleteComment, setReaction } from '../api/comments'
import type { Reaction } from '../api/comments'
import { formatCount, formatFull, timeAgo } from '../lib/time'
import Avatar from './Avatar'
import UserName from './UserName'
import Menu from './Menu'
import type { MenuItem } from './Menu'
import ReportDialog from './ReportDialog'

interface CommentItemProps {
  comment: Comment
  postAuthorUid: string
}

export default function CommentItem({ comment, postAuthorUid }: CommentItemProps) {
  const { user, isAdmin } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const guard = useGuard()
  const [reporting, setReporting] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [pulse, setPulse] = useState<Reaction>(null)

  const uid = user?.uid
  const mine: Reaction = uid ? (comment.likes.includes(uid) ? 'like' : comment.dislikes.includes(uid) ? 'dislike' : null) : null
  const isOwn = uid === comment.authorUid

  const react = async (r: 'like' | 'dislike') => {
    if (!guard() || !uid) return
    const next = mine === r ? null : r
    setPulse(next)
    try {
      await setReaction(comment, uid, next)
    } catch {
      toast('Could not save your reaction.', 'error')
    }
  }

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete comment?',
      message: 'This comment will be removed for everyone.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    setRemoving(true)
    try {
      await deleteComment(comment.postId, comment.id)
    } catch {
      setRemoving(false)
      toast('Could not delete the comment.', 'error')
    }
  }

  const items: MenuItem[] = []
  if (isOwn || isAdmin || uid === postAuthorUid) items.push({ label: 'Delete', icon: faTrash, onSelect: remove, danger: true })
  if (uid && !isOwn) items.push({ label: 'Report comment', icon: faFlag, onSelect: () => guard({ allowRestricted: true }) && setReporting(true) })

  return (
    <li className={`comment${removing ? ' is-removing' : ''}`}>
      <Avatar seed={comment.authorUid} size={32} />
      <div className="comment__body">
        <div className="comment__meta">
          <UserName uid={comment.authorUid} name={comment.authorName} />
          <time dateTime={comment.createdAt?.toISOString()} title={formatFull(comment.createdAt)}>
            {timeAgo(comment.createdAt)}
          </time>
        </div>
        <p className="comment__text">{comment.text}</p>
        <div className="comment__actions">
          <button
            type="button"
            className={`reaction${mine === 'like' ? ' is-active' : ''}${pulse === 'like' && mine === 'like' ? ' pop' : ''}`}
            onClick={() => react('like')}
            aria-pressed={mine === 'like'}
            aria-label="Like comment"
          >
            <FontAwesomeIcon icon={mine === 'like' ? faThumbsUp : faThumbsUpOutline} />
            {comment.likes.length > 0 && <span>{formatCount(comment.likes.length)}</span>}
          </button>
          <button
            type="button"
            className={`reaction reaction--down${mine === 'dislike' ? ' is-active' : ''}${pulse === 'dislike' && mine === 'dislike' ? ' pop' : ''}`}
            onClick={() => react('dislike')}
            aria-pressed={mine === 'dislike'}
            aria-label="Dislike comment"
          >
            <FontAwesomeIcon icon={mine === 'dislike' ? faThumbsDown : faThumbsDownOutline} />
            {comment.dislikes.length > 0 && <span>{formatCount(comment.dislikes.length)}</span>}
          </button>
        </div>
      </div>
      <Menu label="Comment options" items={items} trigger={<FontAwesomeIcon icon={faEllipsis} />} triggerClassName="icon-btn icon-btn--sm" />
      {uid && !isOwn && (
        <ReportDialog
          open={reporting}
          onClose={() => setReporting(false)}
          title="Report comment"
          target={{ type: 'comment', id: comment.id, uid: comment.authorUid, postId: comment.postId }}
        />
      )}
    </li>
  )
}

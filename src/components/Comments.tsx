import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPaperPlane } from '@fortawesome/free-solid-svg-icons'
import type { Comment } from '../types'
import { addComment, MAX_COMMENT_LENGTH, watchComments } from '../api/comments'
import { invalidateProfile } from '../api/users'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useGuard } from '../hooks/useGuard'
import { hasProfanity } from '../lib/profanity'
import CommentItem from './CommentItem'

interface CommentsProps {
  postId: string
  postAuthorUid: string
  onCount?: (n: number) => void
  autoFocus?: boolean
}

export default function Comments({ postId, postAuthorUid, onCount, autoFocus }: CommentsProps) {
  const { user, profile, restricted } = useAuth()
  const toast = useToast()
  const guard = useGuard()
  const location = useLocation()
  const [comments, setComments] = useState<Comment[] | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)
  const [sending, setSending] = useState(false)
  const listRef = useRef<HTMLUListElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const countRef = useRef(onCount)

  useEffect(() => {
    countRef.current = onCount
  })

  useEffect(
    () =>
      watchComments(
        postId,
        (list) => {
          setComments(list)
          countRef.current?.(list.length)
        },
        () => setComments([]),
      ),
    [postId],
  )

  useEffect(() => {
    if (autoFocus && user) inputRef.current?.focus({ preventScroll: true })
  }, [autoFocus, user])

  const resize = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }

  const fail = (msg: string) => {
    setError(msg)
    setShake((n) => n + 1)
  }

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const value = text.trim()
    if (!value || sending || !guard() || !user || !profile) return
    if (hasProfanity(value)) return fail('Please keep it friendly. Your comment contains words that aren’t allowed.')
    setSending(true)
    setError('')
    try {
      await addComment(postId, { uid: user.uid, name: profile.name }, value)
      invalidateProfile(user.uid)
      setText('')
      if (inputRef.current) inputRef.current.style.height = ''
      requestAnimationFrame(() => {
        const list = listRef.current
        list?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      })
    } catch {
      toast('Could not post your comment.', 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="comments" aria-label="Comments">
      {comments === null ? (
        <div className="comments__loading">
          <span className="skeleton skeleton--line" />
          <span className="skeleton skeleton--line short" />
        </div>
      ) : comments.length === 0 ? (
        <p className="comments__empty">No comments yet. Say something nice!</p>
      ) : (
        <ul className="comments__list" ref={listRef}>
          {comments.map((c) => (
            <CommentItem key={c.id} comment={c} postAuthorUid={postAuthorUid} />
          ))}
        </ul>
      )}

      {!user ? (
        <p className="comments__signin">
          <Link to="/signin" state={{ from: location.pathname + location.search }}>
            Sign in
          </Link>{' '}
          to join the conversation.
        </p>
      ) : restricted ? (
        <p className="comments__signin">Your account is restricted, so you can't comment right now.</p>
      ) : (
        <form className={`comment-form${error ? ' has-error' : ''}`} onSubmit={submit}>
          <textarea
            ref={inputRef}
            className="comment-form__input"
            rows={1}
            placeholder="Add a comment…"
            maxLength={MAX_COMMENT_LENGTH}
            value={text}
            aria-label="Add a comment"
            onChange={(e) => {
              setText(e.target.value)
              if (error) setError('')
              resize(e.target)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void submit()
              }
            }}
          />
          {text.length > MAX_COMMENT_LENGTH * 0.8 && (
            <span className="comment-form__count">{MAX_COMMENT_LENGTH - text.length}</span>
          )}
          <button type="submit" className="icon-btn icon-btn--accent" disabled={!text.trim() || sending} aria-label="Post comment">
            <FontAwesomeIcon icon={faPaperPlane} />
          </button>
          {error && <p className="comment-form__error" key={shake}>{error}</p>}
        </form>
      )}
    </section>
  )
}

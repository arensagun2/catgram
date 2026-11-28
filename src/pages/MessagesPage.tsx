import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faArrowLeft, faEnvelope, faFlag, faLock, faPaperPlane } from '@fortawesome/free-solid-svg-icons'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import {
  conversationId,
  isUnread,
  markRead,
  MAX_MESSAGE_LENGTH,
  otherMember,
  sendMessage,
  watchConversation,
  watchConversations,
  watchMessages,
} from '../api/messages'
import type { Conversation, Message } from '../api/messages'
import { getProfileCached } from '../api/users'
import type { Profile } from '../types'
import { hasProfanity } from '../lib/profanity'
import { formatFull, timeAgo } from '../lib/time'
import Avatar from '../components/Avatar'
import UserName from '../components/UserName'
import ReportDialog from '../components/ReportDialog'

export default function MessagesPage() {
  const { uid: otherUid } = useParams()
  const { user, loading } = useAuth()
  const location = useLocation()
  const [conversations, setConversations] = useState<Conversation[] | null>(null)

  useEffect(() => {
    if (!user) return
    return watchConversations(user.uid, setConversations, (e) => {
      console.error(e)
      setConversations([])
    })
  }, [user])

  if (loading) return <div className="loader" />
  if (!user) return <Navigate to="/signin" replace state={{ from: location.pathname }} />

  return (
    <div className={`messages${otherUid ? ' has-thread' : ''}`}>
      <aside className="inbox" aria-label="Conversations">
        <header className="inbox__head">
          <h1>Messages</h1>
          <p className="muted">
            <FontAwesomeIcon icon={faLock} /> Only you and the other person can read these.
          </p>
        </header>
        {conversations === null ? (
          <div className="inbox__loading">
            {[0, 1, 2].map((i) => (
              <div key={i} className="inbox__item">
                <span className="skeleton skeleton--avatar" />
                <span style={{ flex: 1 }}>
                  <span className="skeleton skeleton--line" style={{ width: '50%' }} />
                  <span className="skeleton skeleton--line short" />
                </span>
              </div>
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="inbox__empty">
            <FontAwesomeIcon icon={faEnvelope} />
            <p>No messages yet.</p>
            <p className="muted">Open someone’s profile and tap “Message” to start a chat.</p>
          </div>
        ) : (
          <ul className="inbox__list">
            {conversations.map((c) => {
              const other = otherMember(c, user.uid)
              const unread = isUnread(c, user.uid)
              return (
                <li key={c.id}>
                  <Link
                    to={`/messages/${other}`}
                    className={`inbox__item${other === otherUid ? ' is-active' : ''}${unread ? ' is-unread' : ''}`}
                  >
                    <Avatar seed={other} size={44} />
                    <span className="inbox__text">
                      <span className="inbox__row">
                        <strong>{c.memberNames[other] ?? 'Someone'}</strong>
                        <time>{timeAgo(c.updatedAt)}</time>
                      </span>
                      <span className="inbox__preview">
                        {c.lastSenderUid === user.uid && 'You: '}
                        {c.lastMessage}
                      </span>
                    </span>
                    {unread && <span className="inbox__dot" aria-label="Unread" />}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </aside>

      <section className="thread-pane">
        {otherUid ? (
          otherUid === user.uid ? (
            <Navigate to="/messages" replace />
          ) : (
            <Thread key={otherUid} otherUid={otherUid} />
          )
        ) : (
          <div className="thread-pane__empty">
            <span className="empty__icon">
              <FontAwesomeIcon icon={faEnvelope} />
            </span>
            <h2>Your messages</h2>
            <p className="muted">Pick a conversation, or message someone from their profile.</p>
          </div>
        )}
      </section>
    </div>
  )
}

function Thread({ otherUid }: { otherUid: string }) {
  const { user, profile, restricted } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const me = user!.uid
  const convId = conversationId(me, otherUid)
  const [other, setOther] = useState<Profile | null | undefined>(undefined)
  const [conversation, setConversation] = useState<Conversation | null | undefined>(undefined)
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)
  const [sending, setSending] = useState(false)
  const [reporting, setReporting] = useState(false)
  const scroller = useRef<HTMLDivElement | null>(null)
  const input = useRef<HTMLTextAreaElement | null>(null)
  const stick = useRef(true)

  useEffect(() => {
    let alive = true
    getProfileCached(otherUid).then((p) => alive && setOther(p), () => alive && setOther(null))
    return () => {
      alive = false
    }
  }, [otherUid])

  useEffect(() => watchConversation(convId, setConversation, () => setConversation(null)), [convId])
  useEffect(() => watchMessages(convId, setMessages, () => setMessages([])), [convId])

  // Mark as read while the thread is open.
  const unread = conversation ? isUnread(conversation, me) : false
  useEffect(() => {
    if (unread) markRead(convId, me).catch(() => {})
  }, [unread, convId, me])

  // Keep the newest message in view unless the user scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current
    if (el && stick.current) el.scrollTo({ top: el.scrollHeight, behavior: messages && messages.length > 0 ? 'smooth' : 'auto' })
  }, [messages])

  useEffect(() => {
    input.current?.focus({ preventScroll: true })
  }, [])

  const groups = useMemo(() => {
    const out: { day: string; items: Message[] }[] = []
    for (const m of messages ?? []) {
      const day = (m.createdAt ?? new Date()).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
      if (!out.length || out[out.length - 1].day !== day) out.push({ day, items: [] })
      out[out.length - 1].items.push(m)
    }
    return out
  }, [messages])

  const name = other?.name ?? conversation?.memberNames[otherUid] ?? '…'
  const gone = other === null
  const canSend = !!profile && !restricted && !gone && conversation !== undefined

  const resize = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const value = text.trim()
    if (!value || sending || !canSend || !profile || !other) return
    if (hasProfanity(value)) {
      setError('Please keep it friendly. Your message contains words that aren’t allowed.')
      setShake((n) => n + 1)
      return
    }
    setSending(true)
    setError('')
    stick.current = true
    setText('')
    if (input.current) input.current.style.height = ''
    try {
      await sendMessage({ me: { uid: me, name: profile.name }, other: { uid: otherUid, name: other.name }, text: value, exists: !!conversation })
    } catch (err) {
      console.error(err)
      setText(value)
      toast('Message not sent. Please try again.', 'error')
    } finally {
      setSending(false)
      input.current?.focus()
    }
  }

  return (
    <div className="thread">
      <header className="thread__head">
        <button type="button" className="icon-btn thread__back" onClick={() => navigate('/messages')} aria-label="Back to conversations">
          <FontAwesomeIcon icon={faArrowLeft} />
        </button>
        <Avatar seed={otherUid} size={40} />
        <div className="thread__who">
          {gone ? <strong>Deleted account</strong> : <UserName uid={otherUid} name={name} />}
          <span className="muted">Private conversation</span>
        </div>
        {!gone && (
          <button type="button" className="icon-btn" onClick={() => setReporting(true)} aria-label="Report user" title="Report user">
            <FontAwesomeIcon icon={faFlag} />
          </button>
        )}
      </header>

      <div
        className="thread__scroll"
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}
      >
        {messages === null ? (
          <div className="loader" />
        ) : messages.length === 0 ? (
          <div className="thread__intro">
            <Avatar seed={otherUid} size={72} />
            <h2>{name}</h2>
            <p className="muted">Say hi! Messages are private between the two of you. Be kind.</p>
          </div>
        ) : (
          groups.map((g) => (
            <div key={g.day} className="thread__day">
              <span className="thread__date">{g.day}</span>
              {g.items.map((m, i) => {
                const mine = m.senderUid === me
                const next = g.items[i + 1]
                const last = !next || next.senderUid !== m.senderUid
                return (
                  <div
                    key={m.id}
                    className={`bubble${mine ? ' bubble--mine' : ''}${last ? ' is-last' : ''}${m.pending ? ' is-pending' : ''}`}
                    title={formatFull(m.createdAt)}
                  >
                    <p>{m.text}</p>
                    {last && (
                      <time>
                        {m.pending ? 'Sending…' : m.createdAt?.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                      </time>
                    )}
                  </div>
                )
              })}
            </div>
          ))
        )}
      </div>

      {gone ? (
        <p className="thread__notice">This account no longer exists.</p>
      ) : restricted ? (
        <p className="thread__notice">Your account is restricted, so you can’t send messages right now.</p>
      ) : (
        <form className={`comment-form thread__form${error ? ' has-error' : ''}`} onSubmit={submit}>
          <textarea
            ref={input}
            className="comment-form__input"
            rows={1}
            placeholder={`Message ${name}`}
            maxLength={MAX_MESSAGE_LENGTH}
            value={text}
            aria-label="Write a message"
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
          <button type="submit" className="icon-btn icon-btn--accent" disabled={!text.trim() || !canSend} aria-label="Send message">
            <FontAwesomeIcon icon={faPaperPlane} />
          </button>
          {error && (
            <p className="comment-form__error" key={shake}>
              {error}
            </p>
          )}
        </form>
      )}

      {!gone && (
        <ReportDialog
          open={reporting}
          onClose={() => setReporting(false)}
          title={`Report ${name}`}
          target={{ type: 'user', id: otherUid, uid: otherUid }}
        />
      )}
    </div>
  )
}

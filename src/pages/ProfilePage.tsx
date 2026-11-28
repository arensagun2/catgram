import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faBan,
  faCat,
  faCircleInfo,
  faEnvelope,
  faFlag,
  faHeart,
  faImages,
  faPen,
  faPlay,
  faUnlock,
  faUserSlash,
} from '@fortawesome/free-solid-svg-icons'
import type { Ban, Cat, Post, Profile } from '../types'
import { watchCats } from '../api/cats'
import ProfileCats from '../components/ProfileCats'
import { getUserStats, invalidateProfile, isBanActive, MAX_ABOUT_LENGTH, updateAbout, watchBan, watchProfile } from '../api/users'
import type { UserStats } from '../api/users'
import { fetchUserPosts } from '../api/posts'
import type { Cursor } from '../api/posts'
import { deleteAccount, PERMANENT, unbanUser } from '../api/admin'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../context/DialogContext'
import { useGuard } from '../hooks/useGuard'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll'
import { onPostEvent } from '../lib/events'
import { profanityError } from '../lib/profanity'
import { isAdminUid } from '../lib/admins'
import { formatCount, formatDate } from '../lib/time'
import Avatar from '../components/Avatar'
import ReportDialog from '../components/ReportDialog'
import BanDialog from '../components/BanDialog'

export default function ProfilePage() {
  const { uid = '' } = useParams()
  const { user, isAdmin, restricted } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const guard = useGuard()
  const navigate = useNavigate()
  const location = useLocation()
  const isMe = user?.uid === uid

  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [stats, setStats] = useState<UserStats | null>(null)
  const [ban, setBan] = useState<Ban | null>(null)
  const [posts, setPosts] = useState<Post[]>([])
  const [cursor, setCursor] = useState<Cursor>(null)
  const [done, setDone] = useState(false)
  const [loadingPosts, setLoadingPosts] = useState(true)
  const [editing, setEditing] = useState(false)
  const [about, setAbout] = useState('')
  const [aboutError, setAboutError] = useState('')
  const [saving, setSaving] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [banning, setBanning] = useState(false)
  const loadingRef = useRef(false)
  const requestRef = useRef(0)
  const [params, setParams] = useSearchParams()
  const catFilter = params.get('cat') ?? ''
  const [cats, setCats] = useState<Cat[] | null>(null)

  useEffect(() => {
    setProfile(undefined)
    setStats(null)
    return watchProfile(uid, setProfile, () => setProfile(null))
  }, [uid])

  useEffect(() => {
    let alive = true
    getUserStats(uid, true).then((s) => alive && setStats(s), () => {})
    return () => {
      alive = false
    }
  }, [uid, posts.length])

  // Admins can see an account's restriction status.
  useEffect(() => {
    if (!isAdmin) return
    return watchBan(uid, setBan, () => setBan(null))
  }, [uid, isAdmin])

  useEffect(() => {
    setCats(null)
    return watchCats(uid, setCats, () => setCats([]))
  }, [uid])

  const loadPosts = useCallback(
    async (reset: boolean) => {
      if (loadingRef.current && !reset) return
      const id = ++requestRef.current
      loadingRef.current = true
      setLoadingPosts(true)
      try {
        const page = await fetchUserPosts(uid, reset ? null : cursor, 18, catFilter || undefined)
        if (id !== requestRef.current) return
        setPosts((prev) => (reset ? page.posts : [...prev, ...page.posts.filter((p) => !prev.some((x) => x.id === p.id))]))
        setCursor(page.cursor)
        setDone(page.done)
      } catch (err) {
        console.error(err)
        if (id === requestRef.current) setDone(true)
      } finally {
        if (id === requestRef.current) {
          loadingRef.current = false
          setLoadingPosts(false)
        }
      }
    },
    [uid, cursor, catFilter],
  )

  useEffect(() => {
    setPosts([])
    setCursor(null)
    setDone(false)
    void loadPosts(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, catFilter])

  useEffect(
    () =>
      onPostEvent((e) => {
        if (e.kind === 'deleted') setPosts((list) => list.filter((p) => p.id !== e.id))
        else if (e.kind === 'updated')
          setPosts((list) =>
            list
              .map((p) => (p.id === e.post.id ? e.post : p))
              .filter((p) => !catFilter || p.catIds.includes(catFilter)),
          )
        else if (e.post.authorUid === uid && (!catFilter || e.post.catIds.includes(catFilter)))
          setPosts((list) => [e.post, ...list])
      }),
    [uid, catFilter],
  )

  const selectCat = (id: string) => {
    setParams(id ? { cat: id } : {}, { replace: true, preventScrollReset: true })
  }
  const filterCat = cats?.find((c) => c.id === catFilter)

  const sentinel = useInfiniteScroll(() => void loadPosts(false), !done && !loadingPosts)

  useEffect(() => {
    if (profile) document.title = `${profile.name} · InstaCat`
    return () => {
      document.title = 'InstaCat'
    }
  }, [profile])

  const startEdit = () => {
    setAbout(profile?.about ?? '')
    setAboutError('')
    setEditing(true)
  }

  const saveAbout = async (e: React.FormEvent) => {
    e.preventDefault()
    const problem = profanityError({ 'about me': about })
    if (problem) {
      setAboutError(problem)
      return
    }
    setSaving(true)
    try {
      await updateAbout(uid, about)
      invalidateProfile(uid)
      setEditing(false)
      toast('About me updated.', 'success')
    } catch {
      setAboutError('Could not save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const removeAccount = async () => {
    if (!user || !profile) return
    const ok = await confirm({
      title: `Delete ${profile.name}?`,
      message: (
        <>
          This removes their profile, every post and comment they made, and blocks the account permanently. This can’t be
          undone.
        </>
      ),
      confirmLabel: 'Delete account',
      danger: true,
    })
    if (!ok) return
    try {
      await deleteAccount(user.uid, uid, 'Account removed after reports')
      toast(`${profile.name} was deleted.`, 'success')
      navigate('/admin')
    } catch (err) {
      console.error(err)
      toast('Could not delete the account completely. Try again.', 'error')
    }
  }

  const liftBan = async () => {
    try {
      await unbanUser(uid)
      toast('Restriction lifted.', 'success')
    } catch {
      toast('Could not lift the restriction.', 'error')
    }
  }

  if (profile === undefined) {
    return (
      <div className="profile">
        <div className="profile__card">
          <span className="skeleton skeleton--avatar-lg" />
          <span className="skeleton skeleton--line" style={{ width: 200, height: 24 }} />
          <span className="skeleton skeleton--line short" style={{ width: 260 }} />
        </div>
      </div>
    )
  }

  if (profile === null) {
    return (
      <div className="empty">
        <span className="empty__icon">
          <FontAwesomeIcon icon={faUserSlash} />
        </span>
        <h2>This profile doesn’t exist</h2>
        <p className="muted">The account may have been removed.</p>
        <Link to="/" className="btn btn--primary">
          Back to the feed
        </Link>
      </div>
    )
  }

  const activeBan = isBanActive(ban) ? ban : null
  const targetIsAdmin = isAdminUid(uid)

  return (
    <div className="profile">
      <section className="profile__card">
        <div className="profile__avatar">
          <Avatar seed={uid} size={96} />
        </div>
        <h1 className="profile__name">
          {profile.name}
          {targetIsAdmin && <span className="badge">Admin</span>}
        </h1>
        <p className="profile__since muted">Joined {formatDate(profile.createdAt)}</p>

        <div className="profile__stats">
          <div>
            <strong>{stats ? formatCount(stats.posts) : '–'}</strong>
            <span>Posts</span>
          </div>
          <div>
            <strong>{stats ? formatCount(stats.comments) : '–'}</strong>
            <span>Comments</span>
          </div>
        </div>

        {editing ? (
          <form className="about-form" onSubmit={saveAbout}>
            <label className="field">
              <span className="field__label">
                About me
                <span className="field__count">
                  {about.length}/{MAX_ABOUT_LENGTH}
                </span>
              </span>
              <textarea
                className="input"
                rows={4}
                maxLength={MAX_ABOUT_LENGTH}
                value={about}
                autoFocus
                onChange={(e) => {
                  setAbout(e.target.value)
                  setAboutError('')
                }}
                placeholder="Tell everyone about your cats (no personal details, please!)"
              />
            </label>
            {aboutError && <p className="form-error">{aboutError}</p>}
            <div className="dialog-actions">
              <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        ) : (
          <p className={`profile__about${profile.about ? '' : ' muted'}`}>
            {profile.about || (isMe ? 'You haven’t written anything about yourself yet.' : 'No about me yet.')}
          </p>
        )}

        <div className="profile__actions">
          {isMe && !editing && !restricted && (
            <button type="button" className="btn btn--soft" onClick={startEdit}>
              <FontAwesomeIcon icon={faPen} /> Edit about me
            </button>
          )}
          {!isMe && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => guard({ allowRestricted: true }) && navigate(`/messages/${uid}`)}
            >
              <FontAwesomeIcon icon={faEnvelope} /> Message
            </button>
          )}
          {!isMe && !targetIsAdmin && (
            <button type="button" className="btn btn--ghost" onClick={() => guard({ allowRestricted: true }) && setReporting(true)}>
              <FontAwesomeIcon icon={faFlag} /> Report user
            </button>
          )}
          {isAdmin && !isMe && !targetIsAdmin && (
            <>
              {activeBan ? (
                <button type="button" className="btn btn--soft" onClick={liftBan}>
                  <FontAwesomeIcon icon={faUnlock} /> Lift restriction
                </button>
              ) : (
                <button type="button" className="btn btn--soft" onClick={() => setBanning(true)}>
                  <FontAwesomeIcon icon={faBan} /> Restrict
                </button>
              )}
              <button type="button" className="btn btn--danger" onClick={removeAccount}>
                <FontAwesomeIcon icon={faUserSlash} /> Delete account
              </button>
            </>
          )}
        </div>

        {isMe && (
          <p className="profile__note">
            <FontAwesomeIcon icon={faCircleInfo} /> Your name was picked at random to keep you anonymous. Your email is never
            shown to anyone.
          </p>
        )}

        {isAdmin && activeBan && (
          <p className="profile__ban">
            <FontAwesomeIcon icon={faBan} /> Restricted{' '}
            {activeBan.until.getTime() >= PERMANENT.getTime() - 86_400_000
              ? 'permanently'
              : `until ${activeBan.until.toLocaleString()}`}
            {activeBan.reason && ` · ${activeBan.reason}`}
          </p>
        )}
      </section>

      <ProfileCats
        uid={uid}
        cats={cats}
        canEdit={isMe && !isAdmin && !restricted}
        isMe={isMe}
        selectedId={catFilter}
        onSelect={selectCat}
      />

      <section className="profile__posts">
        <div className="section-head">
          <h2>{filterCat ? <>Posts with {filterCat.name}</> : 'Posts'}</h2>
          {catFilter && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => selectCat('')}>
              Show all
            </button>
          )}
        </div>
        {posts.length === 0 && !loadingPosts ? (
          <div className="empty empty--compact">
            <span className="empty__icon">
              <FontAwesomeIcon icon={faCat} />
            </span>
            <p className="muted">{filterCat ? `No posts with ${filterCat.name} yet.` : isMe ? 'You haven’t posted any cats yet.' : 'No posts yet.'}</p>
          </div>
        ) : (
          <ul className="grid">
            {posts.map((p, i) => {
              const cover = p.media[0]
              return (
                <li key={p.id} className="grid__item" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
                  <button
                    type="button"
                    className="tile"
                    onClick={() => navigate(`/p/${p.id}`, { state: { background: location } })}
                    aria-label={`Open ${p.catName}`}
                  >
                    {cover?.type === 'video' ? (
                      <video src={`${cover.url}#t=0.1`} muted playsInline preload="metadata" />
                    ) : (
                      <img src={cover?.url} alt="" loading="lazy" />
                    )}
                    <span className="tile__badges">
                      {p.media.length > 1 && <FontAwesomeIcon icon={faImages} />}
                      {cover?.type === 'video' && p.media.length === 1 && <FontAwesomeIcon icon={faPlay} />}
                    </span>
                    <span className="tile__overlay">
                      <strong>{p.catName}</strong>
                      <span>
                        <FontAwesomeIcon icon={faHeart} /> {formatCount(p.likes.length)}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
            {loadingPosts &&
              Array.from({ length: posts.length ? 3 : 6 }, (_, i) => (
                <li key={`s${i}`} className="grid__item">
                  <span className="skeleton tile" />
                </li>
              ))}
          </ul>
        )}
        <div ref={sentinel} />
      </section>

      {!isMe && (
        <ReportDialog
          open={reporting}
          onClose={() => setReporting(false)}
          title={`Report ${profile.name}`}
          target={{ type: 'user', id: uid, uid }}
        />
      )}
      {isAdmin && (
        <BanDialog open={banning} onClose={() => setBanning(false)} uid={uid} name={profile.name} />
      )}
    </div>
  )
}

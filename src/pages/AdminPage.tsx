import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faBan,
  faCheck,
  faComment,
  faFlag,
  faImage,
  faRotateRight,
  faShieldHalved,
  faTrash,
  faUnlock,
  faUser,
  faUserSlash,
} from '@fortawesome/free-solid-svg-icons'
import type { Ban, Comment, Post, Profile, Report, ReportTargetType } from '../types'
import { REPORT_REASONS } from '../types'
import { deleteAccount, deleteCommentAsAdmin, dismissReports, fetchBans, fetchReports, PERMANENT, unbanUser } from '../api/admin'
import { deletePost, getPost } from '../api/posts'
import { getComment } from '../api/comments'
import { getProfileCached } from '../api/users'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useConfirm } from '../context/DialogContext'
import { timeAgo } from '../lib/time'
import BanDialog from '../components/BanDialog'
import Avatar from '../components/Avatar'

interface Group {
  key: string
  type: ReportTargetType
  targetId: string
  targetUid: string
  postId: string
  reports: Report[]
  latest: Date | null
}

const REASON_LABEL = Object.fromEntries(REPORT_REASONS.map((r) => [r.value, r.label]))
const TYPE_ICON = { post: faImage, comment: faComment, user: faUser }

function groupReports(reports: Report[]): Group[] {
  const map = new Map<string, Group>()
  for (const r of reports) {
    const key = `${r.targetType}:${r.targetId}`
    let g = map.get(key)
    if (!g) {
      g = { key, type: r.targetType, targetId: r.targetId, targetUid: r.targetUid, postId: r.postId, reports: [], latest: r.createdAt }
      map.set(key, g)
    }
    g.reports.push(r)
    if (r.createdAt && (!g.latest || r.createdAt > g.latest)) g.latest = r.createdAt
  }
  return [...map.values()].sort((a, b) => b.reports.length - a.reports.length || (b.latest?.getTime() ?? 0) - (a.latest?.getTime() ?? 0))
}

function useName(uid: string) {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    getProfileCached(uid).then((p) => alive && setProfile(p), () => alive && setProfile(null))
    return () => {
      alive = false
    }
  }, [uid])
  return profile === undefined ? '…' : profile?.name ?? 'Deleted account'
}

function UserLink({ uid }: { uid: string }) {
  const name = useName(uid)
  return (
    <Link to={`/u/${uid}`} className="admin-user">
      <Avatar seed={uid} size={22} />
      {name}
    </Link>
  )
}

export default function AdminPage() {
  const { user, isAdmin, loading } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const [tab, setTab] = useState<'reports' | 'bans'>('reports')
  const [reports, setReports] = useState<Report[] | null>(null)
  const [bans, setBans] = useState<Ban[] | null>(null)
  const [banTarget, setBanTarget] = useState<{ uid: string; name: string } | null>(null)

  const refresh = useCallback(async () => {
    setReports(null)
    setBans(null)
    try {
      const [r, b] = await Promise.all([fetchReports(), fetchBans()])
      setReports(r)
      setBans(b)
    } catch (err) {
      console.error(err)
      toast('Could not load admin data. Check that your UID is in admins.json and the rules are deployed.', 'error')
      setReports([])
      setBans([])
    }
  }, [toast])

  useEffect(() => {
    if (isAdmin) void refresh()
  }, [isAdmin, refresh])

  const groups = useMemo(() => groupReports(reports ?? []), [reports])

  const topUsers = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of reports ?? []) counts.set(r.targetUid, (counts.get(r.targetUid) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  }, [reports])

  const activeBans = useMemo(() => (bans ?? []).filter((b) => b.until.getTime() > Date.now()), [bans])

  if (loading) return <div className="loader" />
  if (!isAdmin || !user) {
    return (
      <div className="empty">
        <span className="empty__icon">
          <FontAwesomeIcon icon={faShieldHalved} />
        </span>
        <h2>Admins only</h2>
        <p className="muted">This page is for InstaCat moderators.</p>
      </div>
    )
  }

  const dropReports = (ids: string[]) => setReports((list) => (list ?? []).filter((r) => !ids.includes(r.id)))

  const dismiss = async (g: Group) => {
    const ids = g.reports.map((r) => r.id)
    try {
      await dismissReports(ids)
      dropReports(ids)
      toast('Reports dismissed.', 'success')
    } catch {
      toast('Could not dismiss reports.', 'error')
    }
  }

  const removeContent = async (g: Group) => {
    const what = g.type === 'post' ? 'post' : 'comment'
    const ok = await confirm({
      title: `Delete this ${what}?`,
      message: `The ${what} will be removed for everyone and its reports closed.`,
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    try {
      if (g.type === 'post') {
        const post = await getPost(g.targetId)
        if (post) await deletePost(post)
      } else {
        await deleteCommentAsAdmin(g.postId, g.targetId)
      }
      const ids = g.reports.map((r) => r.id)
      await dismissReports(ids)
      dropReports(ids)
      toast(`The ${what} was deleted.`, 'success')
    } catch (err) {
      console.error(err)
      toast(`Could not delete the ${what}.`, 'error')
    }
  }

  const removeAccount = async (uid: string) => {
    const profile = await getProfileCached(uid)
    const name = profile?.name ?? 'this account'
    const ok = await confirm({
      title: `Delete ${name}?`,
      message: 'Removes the profile and every post and comment from this account, then blocks it permanently.',
      confirmLabel: 'Delete account',
      danger: true,
    })
    if (!ok) return
    try {
      await deleteAccount(user.uid, uid, 'Account removed after reports')
      setReports((list) => (list ?? []).filter((r) => r.targetUid !== uid))
      toast(`${name} was deleted.`, 'success')
      void fetchBans().then(setBans, () => {})
    } catch (err) {
      console.error(err)
      toast('Could not delete the account completely. Try again.', 'error')
    }
  }

  const openBan = async (uid: string) => {
    const profile = await getProfileCached(uid)
    setBanTarget({ uid, name: profile?.name ?? 'user' })
  }

  const lift = async (uid: string) => {
    try {
      await unbanUser(uid)
      setBans((list) => (list ?? []).filter((b) => b.uid !== uid))
      toast('Restriction lifted.', 'success')
    } catch {
      toast('Could not lift the restriction.', 'error')
    }
  }

  return (
    <div className="admin">
      <header className="admin__head">
        <div>
          <h1>
            <FontAwesomeIcon icon={faShieldHalved} /> Moderation
          </h1>
          <p className="muted">Review reports, remove content and restrict accounts.</p>
        </div>
        <button type="button" className="btn btn--soft" onClick={refresh}>
          <FontAwesomeIcon icon={faRotateRight} /> Refresh
        </button>
      </header>

      <div className="admin__stats">
        <div className="stat">
          <strong>{reports ? groups.length : '–'}</strong>
          <span>Open cases</span>
        </div>
        <div className="stat">
          <strong>{reports ? reports.length : '–'}</strong>
          <span>Reports</span>
        </div>
        <div className="stat">
          <strong>{bans ? activeBans.length : '–'}</strong>
          <span>Restricted</span>
        </div>
      </div>

      <div className="tabs tabs--inline" role="tablist" style={{ ['--tab' as string]: tab === 'reports' ? 0 : 1 }}>
        <span className="tabs__indicator" />
        <button type="button" role="tab" aria-selected={tab === 'reports'} onClick={() => setTab('reports')}>
          Reports
        </button>
        <button type="button" role="tab" aria-selected={tab === 'bans'} onClick={() => setTab('bans')}>
          Restrictions
        </button>
      </div>

      {tab === 'reports' ? (
        <div className="admin__body" key="reports">
          {topUsers.length > 0 && (
            <section className="panel">
              <h2>Most reported accounts</h2>
              <ul className="top-users">
                {topUsers.map(([uid, n]) => (
                  <li key={uid}>
                    <UserLink uid={uid} />
                    <span className={`count${n >= 5 ? ' count--hot' : ''}`}>{n} reports</span>
                    <span className="top-users__actions">
                      <button type="button" className="btn btn--soft btn--sm" onClick={() => openBan(uid)}>
                        <FontAwesomeIcon icon={faBan} /> Restrict
                      </button>
                      <button type="button" className="btn btn--danger btn--sm" onClick={() => removeAccount(uid)}>
                        <FontAwesomeIcon icon={faUserSlash} /> Delete
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {reports === null ? (
            <div className="loader" />
          ) : groups.length === 0 ? (
            <div className="empty empty--compact">
              <span className="empty__icon">
                <FontAwesomeIcon icon={faCheck} />
              </span>
              <h2>All clear</h2>
              <p className="muted">There are no open reports.</p>
            </div>
          ) : (
            <ul className="cases">
              {groups.map((g) => (
                <ReportCase
                  key={g.key}
                  group={g}
                  onDismiss={() => dismiss(g)}
                  onRemove={() => removeContent(g)}
                  onBan={() => openBan(g.targetUid)}
                  onDeleteAccount={() => removeAccount(g.targetUid)}
                />
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="admin__body" key="bans">
          {bans === null ? (
            <div className="loader" />
          ) : activeBans.length === 0 ? (
            <div className="empty empty--compact">
              <h2>No active restrictions</h2>
            </div>
          ) : (
            <ul className="cases">
              {activeBans.map((b) => (
                <li key={b.uid} className="case">
                  <div className="case__head">
                    <UserLink uid={b.uid} />
                    <span className="badge badge--danger">
                      {b.deleted ? 'Deleted' : b.until.getTime() >= PERMANENT.getTime() - 86_400_000 ? 'Permanent' : `Until ${b.until.toLocaleString()}`}
                    </span>
                  </div>
                  {b.reason && <p className="case__text">{b.reason}</p>}
                  {!b.deleted && (
                    <div className="case__actions">
                      <button type="button" className="btn btn--soft btn--sm" onClick={() => lift(b.uid)}>
                        <FontAwesomeIcon icon={faUnlock} /> Lift restriction
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {banTarget && (
        <BanDialog
          key={banTarget.uid}
          open={!!banTarget}
          onClose={() => setBanTarget(null)}
          uid={banTarget.uid}
          name={banTarget.name}
          defaultReason="Breaking the community guidelines"
          onDone={() => void fetchBans().then(setBans, () => {})}
        />
      )}
    </div>
  )
}

interface CaseProps {
  group: Group
  onDismiss: () => void
  onRemove: () => void
  onBan: () => void
  onDeleteAccount: () => void
}

function ReportCase({ group, onDismiss, onRemove, onBan, onDeleteAccount }: CaseProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const [target, setTarget] = useState<Post | Comment | Profile | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    const load =
      group.type === 'post'
        ? getPost(group.targetId)
        : group.type === 'comment'
          ? getComment(group.postId, group.targetId)
          : getProfileCached(group.targetId)
    load.then((t) => alive && setTarget(t), () => alive && setTarget(null))
    return () => {
      alive = false
    }
  }, [group])

  const run = (fn: () => Promise<void> | void) => async () => {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  const reasons = new Map<string, number>()
  group.reports.forEach((r) => reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1))
  const details = group.reports.filter((r) => r.details)

  return (
    <li className={`case${busy ? ' is-busy' : ''}`}>
      <div className="case__head">
        <span className="case__type">
          <FontAwesomeIcon icon={TYPE_ICON[group.type]} /> {group.type}
        </span>
        <span className={`count${group.reports.length >= 3 ? ' count--hot' : ''}`}>
          <FontAwesomeIcon icon={faFlag} /> {group.reports.length}
        </span>
        <span className="muted case__time">{timeAgo(group.latest)}</span>
      </div>

      <div className="case__target">
        {target === undefined ? (
          <span className="skeleton skeleton--line" />
        ) : target === null ? (
          <p className="muted">This {group.type === 'user' ? 'account' : group.type} has already been removed.</p>
        ) : group.type === 'post' ? (
          <button
            type="button"
            className="case__post"
            onClick={() => navigate(`/p/${group.targetId}`, { state: { background: location } })}
          >
            {(target as Post).media[0]?.type === 'video' ? (
              <video src={`${(target as Post).media[0].url}#t=0.1`} muted preload="metadata" />
            ) : (
              <img src={(target as Post).media[0]?.url} alt="" />
            )}
            <span>
              <strong>{(target as Post).catName}</strong>
              <span className="case__text">{(target as Post).description || 'No description'}</span>
            </span>
          </button>
        ) : group.type === 'comment' ? (
          <div>
            <p className="case__quote">“{(target as Comment).text}”</p>
            <button
              type="button"
              className="link-btn"
              onClick={() => navigate(`/p/${group.postId}`, { state: { background: location } })}
            >
              View post
            </button>
          </div>
        ) : (
          <p className="case__text">{(target as Profile).about || 'No about me.'}</p>
        )}
      </div>

      <div className="case__meta">
        <span>
          By <UserLink uid={group.targetUid} />
        </span>
        <span className="case__reasons">
          {[...reasons.entries()].map(([reason, n]) => (
            <span key={reason} className="chip chip--static">
              {REASON_LABEL[reason] ?? reason}
              {n > 1 && ` ×${n}`}
            </span>
          ))}
        </span>
      </div>

      {details.length > 0 && (
        <ul className="case__details">
          {details.slice(0, 3).map((r) => (
            <li key={r.id}>“{r.details}”</li>
          ))}
        </ul>
      )}

      <div className="case__actions">
        <button type="button" className="btn btn--ghost btn--sm" onClick={run(onDismiss)} disabled={busy}>
          <FontAwesomeIcon icon={faCheck} /> Dismiss
        </button>
        {group.type !== 'user' && target && (
          <button type="button" className="btn btn--danger btn--sm" onClick={run(onRemove)} disabled={busy}>
            <FontAwesomeIcon icon={faTrash} /> Delete {group.type}
          </button>
        )}
        <button type="button" className="btn btn--soft btn--sm" onClick={onBan} disabled={busy}>
          <FontAwesomeIcon icon={faBan} /> Restrict author
        </button>
        {group.type === 'user' && target && (
          <button type="button" className="btn btn--danger btn--sm" onClick={run(onDeleteAccount)} disabled={busy}>
            <FontAwesomeIcon icon={faUserSlash} /> Delete account
          </button>
        )}
      </div>
    </li>
  )
}

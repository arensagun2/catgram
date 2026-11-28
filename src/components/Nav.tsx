import { useEffect, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faEnvelope, faRightFromBracket, faShieldHalved, faUpload, faUser } from '@fortawesome/free-solid-svg-icons'
import { useAuth } from '../context/AuthContext'
import { useComposer } from '../context/ComposerContext'
import { useToast } from '../context/ToastContext'
import SearchBar from './SearchBar'
import Avatar from './Avatar'
import Menu from './Menu'
import { isUnread, watchConversations } from '../api/messages'

export default function Nav() {
  const { user, profile, isAdmin, canPost, loading, signOut } = useAuth()
  const { openComposer } = useComposer()
  const toast = useToast()
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    if (!user) {
      setUnread(0)
      return
    }
    return watchConversations(user.uid, (list) => setUnread(list.filter((c) => isUnread(c, user.uid)).length), () => setUnread(0))
  }, [user])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className={`nav${scrolled ? ' is-scrolled' : ''}`}>
      <div className="nav__inner">
        <Link to="/" className="brand" aria-label="InstaCat home">
          <img src="/catgram.png" alt="" className="brand__logo" />
          <span className="brand__text">
            Insta<span className="gram">Cat</span>
          </span>
        </Link>

        <SearchBar />

        <div className="nav__actions">
          {canPost && (
            <button type="button" className="btn btn--primary nav__upload" onClick={() => openComposer()}>
              <FontAwesomeIcon icon={faUpload} />
              <span>Upload</span>
            </button>
          )}
          {isAdmin && (
            <NavLink to="/admin" className="btn btn--soft nav__admin" title="Admin dashboard">
              <FontAwesomeIcon icon={faShieldHalved} />
              <span>Admin</span>
            </NavLink>
          )}
          {user && (
            <NavLink to="/messages" className="icon-btn nav__messages" aria-label={unread ? `Messages, ${unread} unread` : 'Messages'} title="Messages">
              <FontAwesomeIcon icon={faEnvelope} />
              {unread > 0 && <span className="nav__badge" key={unread}>{unread > 9 ? '9+' : unread}</span>}
            </NavLink>
          )}
          {loading ? (
            <span className="skeleton skeleton--avatar" />
          ) : user ? (
            <Menu
              label="Account menu"
              triggerClassName="nav__avatar"
              trigger={<Avatar seed={user.uid} size={38} />}
              items={[
                {
                  label: profile ? profile.name : 'My profile',
                  icon: faUser,
                  onSelect: () => navigate(`/u/${user.uid}`),
                },
                {
                  label: 'Sign out',
                  icon: faRightFromBracket,
                  onSelect: async () => {
                    await signOut()
                    toast('Signed out. See you soon!', 'info')
                    navigate('/')
                  },
                },
              ]}
            />
          ) : (
            <Link to="/signin" className="btn btn--primary">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}

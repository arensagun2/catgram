import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router'
import type { Location } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faUpload } from '@fortawesome/free-solid-svg-icons'
import './App.css'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { DialogProvider } from './context/DialogContext'
import { ComposerProvider, useComposer } from './context/ComposerContext'
import Nav from './components/Nav'
import BanBanner from './components/BanBanner'
import FeedPage from './pages/FeedPage'
import PostPage from './pages/PostPage'
import NotFound from './pages/NotFound'

const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const SignInPage = lazy(() => import('./pages/SignInPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const MessagesPage = lazy(() => import('./pages/MessagesPage'))

function UploadFab() {
  const { canPost } = useAuth()
  const { openComposer } = useComposer()
  const { pathname } = useLocation()
  if (!canPost || pathname.startsWith('/messages')) return null
  return (
    <button type="button" className="fab" onClick={() => openComposer()} aria-label="Upload a post">
      <FontAwesomeIcon icon={faUpload} />
      <span>Upload</span>
    </button>
  )
}

function AppRoutes() {
  const location = useLocation()
  // When a post is opened from a list, the list stays rendered underneath.
  const background = (location.state as { background?: Location } | null)?.background
  const page = background ?? location

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [page.pathname])

  return (
    <>
      <Nav />
      <BanBanner />
      <main className="main">
        <div className="page" key={page.pathname.startsWith('/messages') ? '/messages' : page.pathname}>
          <Suspense fallback={<div className="loader" />}>
          <Routes location={page}>
            <Route path="/" element={<FeedPage />} />
            <Route path="/p/:id" element={<PostPage />} />
            <Route path="/u/:uid" element={<ProfilePage />} />
            <Route path="/signin" element={<SignInPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/messages/:uid?" element={<MessagesPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </div>
      </main>
      {background && (
        <Routes>
          <Route path="/p/:id" element={<PostPage modal />} />
        </Routes>
      )}
      <UploadFab />
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <DialogProvider>
            <ComposerProvider>
              <AppRoutes />
            </ComposerProvider>
          </DialogProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

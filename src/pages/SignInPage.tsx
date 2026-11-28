import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { FirebaseError } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faGoogle } from '@fortawesome/free-brands-svg-icons'
import { faEye, faEyeSlash, faUserSecret } from '@fortawesome/free-solid-svg-icons'
import { auth, googleProvider } from '../lib/firebase'
import { REMOVED_FLAG, useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

type Mode = 'signin' | 'signup' | 'reset'

function messageFor(err: unknown): string {
  const code = err instanceof FirebaseError ? err.code : ''
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password don’t match.'
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in.'
    case 'auth/invalid-email':
      return 'Please enter a valid email address.'
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Please choose a stronger password (at least 8 characters).'
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.'
    case 'auth/network-request-failed':
      return 'Network error. Check your connection.'
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return ''
    case 'auth/operation-not-allowed':
      return 'This sign-in method isn’t enabled yet.'
    default:
      return 'Something went wrong. Please try again.'
  }
}

export default function SignInPage() {
  const { user, loading } = useAuth()
  const toast = useToast()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [removed, setRemoved] = useState(false)

  useEffect(() => {
    if (sessionStorage.getItem(REMOVED_FLAG)) {
      sessionStorage.removeItem(REMOVED_FLAG)
      setRemoved(true)
    }
  }, [])

  if (user && !loading) return <Navigate to={from} replace />

  const switchMode = (m: Mode) => {
    setMode(m)
    setError('')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (mode === 'signup' && password !== confirmPw) {
      setError('Passwords don’t match.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'signin') await signInWithEmailAndPassword(auth, email.trim(), password)
      else if (mode === 'signup') {
        await createUserWithEmailAndPassword(auth, email.trim(), password)
        toast('Welcome to InstaCat! Your random name is ready.', 'success')
      } else {
        await sendPasswordResetEmail(auth, email.trim())
        toast('If that email has an account, a reset link is on its way.', 'info')
        switchMode('signin')
      }
    } catch (err) {
      setError(messageFor(err))
    } finally {
      setBusy(false)
    }
  }

  const google = async () => {
    setError('')
    setBusy(true)
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (err) {
      if (err instanceof FirebaseError && err.code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, googleProvider)
        return
      }
      setError(messageFor(err))
    } finally {
      setBusy(false)
    }
  }

  const tabIndex = mode === 'signup' ? 1 : 0

  return (
    <div className="auth">
      <div className="auth__card">
        <div className="auth__brand">
          <img src="/catgram.png" alt="" />
          <h1>
            Insta<span className="gram">Cat</span>
          </h1>
        </div>

        {removed && (
          <div className="alert alert--error" role="alert">
            This account was removed by an admin.
          </div>
        )}

        {mode !== 'reset' ? (
          <div className="tabs" role="tablist" style={{ ['--tab' as string]: tabIndex }}>
            <span className="tabs__indicator" />
            <button type="button" role="tab" aria-selected={mode === 'signin'} onClick={() => switchMode('signin')}>
              Sign in
            </button>
            <button type="button" role="tab" aria-selected={mode === 'signup'} onClick={() => switchMode('signup')}>
              Create account
            </button>
          </div>
        ) : (
          <div className="auth__reset-head">
            <h2>Reset your password</h2>
            <p className="muted">We’ll email you a link to choose a new one.</p>
          </div>
        )}

        <form className="auth__form" onSubmit={submit} key={mode}>
          <label className="field">
            <span className="field__label">Email</span>
            <input
              className="input"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          {mode !== 'reset' && (
            <label className="field">
              <span className="field__label">
                Password
                {mode === 'signin' && (
                  <button type="button" className="link-btn" onClick={() => switchMode('reset')}>
                    Forgot?
                  </button>
                )}
              </span>
              <span className="input-wrap">
                <input
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  minLength={mode === 'signup' ? 8 : undefined}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="input-wrap__btn"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  <FontAwesomeIcon icon={showPw ? faEyeSlash : faEye} />
                </button>
              </span>
            </label>
          )}

          {mode === 'signup' && (
            <label className="field">
              <span className="field__label">Confirm password</span>
              <input
                className="input"
                type={showPw ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
              />
            </label>
          )}

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
          </button>

          {mode === 'reset' && (
            <button type="button" className="btn btn--ghost btn--block" onClick={() => switchMode('signin')}>
              Back to sign in
            </button>
          )}
        </form>

        {mode !== 'reset' && (
          <>
            <div className="divider">
              <span>or</span>
            </div>
            <button type="button" className="btn btn--google btn--block" onClick={google} disabled={busy}>
              <FontAwesomeIcon icon={faGoogle} /> Continue with Google
            </button>
          </>
        )}

        <p className="auth__privacy">
          <FontAwesomeIcon icon={faUserSecret} />
          <span>
            You’ll get a random cat name. Your email and Google details are never shown to anyone on InstaCat.
          </span>
        </p>
      </div>
    </div>
  )
}

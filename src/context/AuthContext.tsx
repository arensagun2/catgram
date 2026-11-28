import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { onAuthStateChanged, signOut as fbSignOut } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { doc, getDocFromServer } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import { isAdminUid } from '../lib/admins'
import { createProfile, isBanActive, watchBan, watchProfile } from '../api/users'
import type { Ban, Profile } from '../types'

export const REMOVED_FLAG = 'instacat:account-removed'

interface AuthValue {
  user: User | null
  profile: Profile | null
  ban: Ban | null
  /** Signed in and currently restricted by an admin. */
  restricted: boolean
  isAdmin: boolean
  loading: boolean
  /** Can like and comment. */
  canInteract: boolean
  /** Can create posts (never admins). */
  canPost: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileReady, setProfileReady] = useState(false)
  const [ban, setBan] = useState<Ban | null>(null)
  const [, setTick] = useState(0)
  const creating = useRef<string | null>(null)

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u)
        setProfile(null)
        setBan(null)
        setProfileReady(!u)
        setAuthReady(true)
      }),
    [],
  )

  useEffect(() => {
    if (!user) return
    const uid = user.uid

    const unsubBan = watchBan(
      uid,
      (b) => {
        setBan(b)
        if (b?.deleted) {
          sessionStorage.setItem(REMOVED_FLAG, '1')
          void fbSignOut(auth)
        }
      },
      () => setBan(null),
    )

    const unsubProfile = watchProfile(
      uid,
      async (p) => {
        if (p) {
          setProfile(p)
          setProfileReady(true)
          return
        }
        if (creating.current === uid) return
        creating.current = uid
        try {
          // Confirm with the server before creating, so a cache miss never
          // replaces an existing name.
          const snap = await getDocFromServer(doc(db, 'users', uid))
          if (!snap.exists()) await createProfile(uid)
        } catch (err) {
          console.warn('Could not create profile', err)
          setProfileReady(true)
        }
      },
      () => setProfileReady(true),
    )

    return () => {
      unsubBan()
      unsubProfile()
    }
  }, [user])

  // Re-render when a temporary ban expires so buttons re-enable on their own.
  useEffect(() => {
    if (!isBanActive(ban)) return
    const ms = ban.until.getTime() - Date.now()
    if (ms > 2_147_000_000) return
    const t = window.setTimeout(() => setTick((n) => n + 1), ms + 500)
    return () => window.clearTimeout(t)
  }, [ban])

  const value = useMemo<AuthValue>(() => {
    const isAdmin = isAdminUid(user?.uid)
    const restricted = !!user && isBanActive(ban)
    const ready = !!user && !!profile && !restricted
    return {
      user,
      profile,
      ban,
      restricted,
      isAdmin,
      loading: !authReady || (!!user && !profileReady),
      canInteract: ready,
      canPost: ready && !isAdmin,
      signOut: () => fbSignOut(auth),
    }
  }, [user, profile, ban, authReady, profileReady])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

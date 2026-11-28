import {
  collection,
  collectionGroup,
  doc,
  getCountFromServer,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { randomName } from '../lib/names'
import type { Ban, Profile } from '../types'
import { toBan, toProfile } from './convert'

export const MAX_ABOUT_LENGTH = 300

export async function getProfile(uid: string): Promise<Profile | null> {
  const snap = await getDoc(doc(db, 'users', uid))
  return snap.exists() ? toProfile(snap) : null
}

export function watchProfile(uid: string, cb: (p: Profile | null) => void, onError?: (e: Error) => void) {
  return onSnapshot(doc(db, 'users', uid), (snap) => cb(snap.exists() ? toProfile(snap) : null), onError)
}

/** Creates the public profile with a random name the user cannot choose. */
export async function createProfile(uid: string): Promise<void> {
  await setDoc(doc(db, 'users', uid), { name: randomName(), about: '', createdAt: serverTimestamp() })
}

export async function updateAbout(uid: string, about: string) {
  await updateDoc(doc(db, 'users', uid), { about: about.trim() })
}

export function watchBan(uid: string, cb: (b: Ban | null) => void, onError?: (e: Error) => void) {
  return onSnapshot(doc(db, 'bans', uid), (snap) => cb(snap.exists() ? toBan(snap) : null), onError)
}

export function isBanActive(ban: Ban | null): ban is Ban {
  return !!ban && ban.until.getTime() > Date.now()
}

export interface UserStats {
  posts: number
  comments: number
}

const statsCache = new Map<string, { at: number; value: Promise<UserStats> }>()

/** Post and comment counts (cached for a minute). */
export function getUserStats(uid: string, fresh = false): Promise<UserStats> {
  const hit = statsCache.get(uid)
  if (!fresh && hit && Date.now() - hit.at < 60_000) return hit.value
  const value = Promise.all([
    getCountFromServer(query(collection(db, 'posts'), where('authorUid', '==', uid))),
    getCountFromServer(query(collectionGroup(db, 'comments'), where('authorUid', '==', uid))),
  ]).then(([p, c]) => ({ posts: p.data().count, comments: c.data().count }))
  value.catch(() => statsCache.delete(uid))
  statsCache.set(uid, { at: Date.now(), value })
  return value
}

const profileCache = new Map<string, Promise<Profile | null>>()

export function getProfileCached(uid: string): Promise<Profile | null> {
  let p = profileCache.get(uid)
  if (!p) {
    p = getProfile(uid)
    p.catch(() => profileCache.delete(uid))
    profileCache.set(uid, p)
  }
  return p
}

export function invalidateProfile(uid: string) {
  profileCache.delete(uid)
  statsCache.delete(uid)
}

import {
  Timestamp,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import type { DocumentReference } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Ban, Report } from '../types'
import { toBan, toPost, toReport } from './convert'
import { deletePost } from './posts'
import { invalidateProfile } from './users'
import { deleteAllCats } from './cats'

export const PERMANENT = new Date('9999-12-31T00:00:00Z')

async function deleteRefs(refs: DocumentReference[]) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db)
    refs.slice(i, i + 400).forEach((r) => batch.delete(r))
    await batch.commit()
  }
}

export async function fetchReports(max = 500): Promise<Report[]> {
  const snap = await getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(max)))
  return snap.docs.map(toReport)
}

export async function dismissReports(ids: string[]) {
  await deleteRefs(ids.map((id) => doc(db, 'reports', id)))
}

export async function fetchBans(): Promise<Ban[]> {
  const snap = await getDocs(collection(db, 'bans'))
  return snap.docs.map(toBan).sort((a, b) => b.until.getTime() - a.until.getTime())
}

export async function banUser(adminUid: string, uid: string, until: Date, reason: string) {
  await setDoc(doc(db, 'bans', uid), {
    until: Timestamp.fromDate(until),
    reason: reason.trim(),
    by: adminUid,
    createdAt: serverTimestamp(),
  })
}

export async function unbanUser(uid: string) {
  await deleteDoc(doc(db, 'bans', uid))
}

export async function deleteCommentAsAdmin(postId: string, commentId: string) {
  await deleteDoc(doc(db, 'posts', postId, 'comments', commentId))
}

/**
 * Removes an account's content and profile and blocks it permanently.
 * (Removing the Firebase Auth login itself needs the Admin SDK or the
 * Firebase console; this blocks it from doing anything on InstaCat.)
 */
export async function deleteAccount(adminUid: string, uid: string, reason: string) {
  await setDoc(doc(db, 'bans', uid), {
    until: Timestamp.fromDate(PERMANENT),
    reason: reason.trim() || 'Account removed by an admin',
    by: adminUid,
    createdAt: serverTimestamp(),
    deleted: true,
  })

  const posts = await getDocs(query(collection(db, 'posts'), where('authorUid', '==', uid)))
  for (const d of posts.docs) await deletePost(toPost(d))

  const comments = await getDocs(query(collectionGroup(db, 'comments'), where('authorUid', '==', uid)))
  await deleteRefs(comments.docs.map((d) => d.ref))

  const reports = await getDocs(query(collection(db, 'reports'), where('targetUid', '==', uid)))
  await deleteRefs(reports.docs.map((d) => d.ref))

  await deleteAllCats(uid)
  await deleteDoc(doc(db, 'users', uid))
  invalidateProfile(uid)
}

import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { FirebaseError } from 'firebase/app'
import { db } from '../lib/firebase'
import type { ReportReason, ReportTarget } from '../types'

export class AlreadyReported extends Error {}

export async function submitReport(reporterUid: string, target: ReportTarget, reason: ReportReason, details: string) {
  // One report per user per target: the id is deterministic, and the rules
  // only allow creating it once.
  const id = `${reporterUid}_${target.type}_${target.id}`
  try {
    await setDoc(doc(db, 'reports', id), {
      reporterUid,
      targetType: target.type,
      targetId: target.id,
      targetUid: target.uid,
      postId: target.postId ?? '',
      reason,
      details: details.trim(),
      createdAt: serverTimestamp(),
    })
  } catch (err) {
    if (err instanceof FirebaseError && err.code === 'permission-denied') {
      throw new AlreadyReported("You've already reported this. Our admins will take a look.")
    }
    throw err
  }
}

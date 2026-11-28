import { Timestamp } from 'firebase/firestore'
import type { DocumentData, DocumentSnapshot, QueryDocumentSnapshot } from 'firebase/firestore'
import type { Ban, Comment, Post, Profile, Report } from '../types'

type Snap = QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>

function toDate(v: unknown): Date | null {
  return v instanceof Timestamp ? v.toDate() : null
}

function data(snap: Snap): DocumentData {
  // "estimate" fills pending server timestamps with the local time.
  return snap.data({ serverTimestamps: 'estimate' }) ?? {}
}

export function toPost(snap: Snap): Post {
  const d = data(snap)
  return {
    id: snap.id,
    authorUid: d.authorUid,
    authorName: d.authorName,
    catName: d.catName ?? '',
    catIds: Array.isArray(d.catIds) ? d.catIds : [],
    description: d.description ?? '',
    media: Array.isArray(d.media) ? d.media : [],
    likes: Array.isArray(d.likes) ? d.likes : [],
    keywords: Array.isArray(d.keywords) ? d.keywords : [],
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  }
}

export function toComment(snap: Snap): Comment {
  const d = data(snap)
  return {
    id: snap.id,
    postId: d.postId,
    authorUid: d.authorUid,
    authorName: d.authorName,
    text: d.text ?? '',
    likes: Array.isArray(d.likes) ? d.likes : [],
    dislikes: Array.isArray(d.dislikes) ? d.dislikes : [],
    createdAt: toDate(d.createdAt),
  }
}

export function toProfile(snap: Snap): Profile {
  const d = data(snap)
  return { uid: snap.id, name: d.name, about: d.about ?? '', createdAt: toDate(d.createdAt) }
}

export function toBan(snap: Snap): Ban {
  const d = data(snap)
  return {
    uid: snap.id,
    until: toDate(d.until) ?? new Date(0),
    reason: d.reason ?? '',
    by: d.by,
    createdAt: toDate(d.createdAt),
    deleted: !!d.deleted,
  }
}

export function toReport(snap: Snap): Report {
  const d = data(snap)
  return {
    id: snap.id,
    reporterUid: d.reporterUid,
    targetType: d.targetType,
    targetId: d.targetId,
    targetUid: d.targetUid,
    postId: d.postId ?? '',
    reason: d.reason,
    details: d.details ?? '',
    createdAt: toDate(d.createdAt),
  }
}

import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Comment } from '../types'
import { toComment } from './convert'

export const MAX_COMMENT_LENGTH = 500

export function watchComments(postId: string, cb: (comments: Comment[]) => void, onError?: (e: Error) => void) {
  const q = query(collection(db, 'posts', postId, 'comments'), orderBy('createdAt', 'asc'), limit(300))
  return onSnapshot(q, (snap) => cb(snap.docs.map(toComment)), onError)
}

export async function addComment(postId: string, author: { uid: string; name: string }, text: string) {
  await addDoc(collection(db, 'posts', postId, 'comments'), {
    postId,
    authorUid: author.uid,
    authorName: author.name,
    text: text.trim(),
    likes: [],
    dislikes: [],
    createdAt: serverTimestamp(),
  })
}

export async function deleteComment(postId: string, commentId: string) {
  await deleteDoc(doc(db, 'posts', postId, 'comments', commentId))
}

export type Reaction = 'like' | 'dislike' | null

/** Sets the caller's reaction; a comment can be liked or disliked, not both. */
export async function setReaction(comment: Comment, uid: string, reaction: Reaction) {
  await updateDoc(doc(db, 'posts', comment.postId, 'comments', comment.id), {
    likes: reaction === 'like' ? arrayUnion(uid) : arrayRemove(uid),
    dislikes: reaction === 'dislike' ? arrayUnion(uid) : arrayRemove(uid),
  })
}

export async function getComment(postId: string, commentId: string): Promise<Comment | null> {
  const snap = await getDoc(doc(db, 'posts', postId, 'comments', commentId))
  return snap.exists() ? toComment(snap) : null
}

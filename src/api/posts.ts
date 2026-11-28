import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import type { DocumentData, QueryConstraint, QueryDocumentSnapshot } from 'firebase/firestore'
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage'
import { db, storage } from '../lib/firebase'
import { buildKeywords, postMatches, searchTerms } from '../lib/keywords'
import { fileExtension, mediaTypeOf } from '../lib/media'
import { emitPostEvent } from '../lib/events'
import { joinCatNames } from '../lib/catOptions'
import type { MediaItem, Post } from '../types'
import { toPost } from './convert'

export const PAGE_SIZE = 8
const postsCol = collection(db, 'posts')

export type Cursor = QueryDocumentSnapshot<DocumentData> | null

export interface Page {
  posts: Post[]
  cursor: Cursor
  done: boolean
}

/** Newest-first feed, optionally filtered by a search query. */
export async function fetchFeed(cursor: Cursor, search = ''): Promise<Page> {
  const terms = searchTerms(search)
  const constraints: QueryConstraint[] = []
  if (terms.length) {
    // Firestore can match one array value per query: use the most specific
    // term, then refine the rest in the browser.
    const primary = [...terms].sort((a, b) => b.length - a.length)[0]
    constraints.push(where('keywords', 'array-contains', primary))
  }
  constraints.push(orderBy('createdAt', 'desc'))
  if (cursor) constraints.push(startAfter(cursor))
  constraints.push(limit(PAGE_SIZE))

  const snap = await getDocs(query(postsCol, ...constraints))
  let posts = snap.docs.map(toPost)
  if (terms.length > 1) {
    posts = posts.filter((p) => postMatches(`${p.catName} ${p.description} ${p.authorName}`, terms))
  }
  return {
    posts,
    cursor: snap.docs[snap.docs.length - 1] ?? cursor,
    done: snap.docs.length < PAGE_SIZE,
  }
}

export async function fetchUserPosts(uid: string, cursor: Cursor, pageSize = 18, catId?: string): Promise<Page> {
  const constraints: QueryConstraint[] = [where('authorUid', '==', uid)]
  if (catId) constraints.push(where('catIds', 'array-contains', catId))
  constraints.push(orderBy('createdAt', 'desc'))
  if (cursor) constraints.push(startAfter(cursor))
  constraints.push(limit(pageSize))
  const snap = await getDocs(query(postsCol, ...constraints))
  return {
    posts: snap.docs.map(toPost),
    cursor: snap.docs[snap.docs.length - 1] ?? cursor,
    done: snap.docs.length < pageSize,
  }
}

export async function getPost(id: string): Promise<Post | null> {
  const snap = await getDoc(doc(db, 'posts', id))
  return snap.exists() ? toPost(snap) : null
}

export function watchPost(id: string, cb: (post: Post | null) => void, onError?: (e: Error) => void) {
  return onSnapshot(
    doc(db, 'posts', id),
    (snap) => cb(snap.exists() ? toPost(snap) : null),
    onError,
  )
}

export async function countComments(postId: string): Promise<number> {
  const snap = await getCountFromServer(collection(db, 'posts', postId, 'comments'))
  return snap.data().count
}

export async function setLiked(postId: string, uid: string, liked: boolean) {
  await updateDoc(doc(db, 'posts', postId), { likes: liked ? arrayUnion(uid) : arrayRemove(uid) })
}

// ---------------- Media upload ----------------

export type ComposerItem =
  | { kind: 'existing'; key: string; media: MediaItem }
  | { kind: 'new'; key: string; file: File; preview: string; type: 'image' | 'video' }

async function uploadFiles(
  uid: string,
  postId: string,
  files: File[],
  onProgress?: (fraction: number) => void,
): Promise<MediaItem[]> {
  const total = files.reduce((sum, f) => sum + f.size, 0) || 1
  const sent = new Array(files.length).fill(0)
  const report = () => onProgress?.(sent.reduce((a, b) => a + b, 0) / total)
  const uploaded: MediaItem[] = []

  try {
    await Promise.all(
      files.map(async (file, i) => {
        const path = `posts/${uid}/${postId}/${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}.${fileExtension(file)}`
        const task = uploadBytesResumable(ref(storage, path), file, {
          contentType: file.type,
          cacheControl: 'public, max-age=31536000',
        })
        task.on('state_changed', (s) => {
          sent[i] = s.bytesTransferred
          report()
        })
        await task
        const url = await getDownloadURL(task.snapshot.ref)
        uploaded[i] = { url, path, type: mediaTypeOf(file) ?? 'image' }
      }),
    )
  } catch (err) {
    await deleteMedia(uploaded.filter(Boolean))
    throw err
  }
  return uploaded
}

export async function deleteMedia(items: MediaItem[]) {
  await Promise.allSettled(items.map((m) => deleteObject(ref(storage, m.path))))
}

// ---------------- Create / update / delete ----------------

export interface PostDraft {
  /** Selected cats, in display order. */
  cats: { id: string; name: string; breed: string }[]
  description: string
  items: ComposerItem[]
}

function draftFields(draft: PostDraft, authorName: string) {
  const catName = joinCatNames(draft.cats.map((c) => c.name))
  const description = draft.description.trim()
  return {
    catName,
    catIds: draft.cats.map((c) => c.id),
    description,
    keywords: buildKeywords(catName, description, authorName, draft.cats.map((c) => c.breed)),
  }
}

export async function createPost(
  author: { uid: string; name: string },
  draft: PostDraft,
  onProgress?: (fraction: number) => void,
): Promise<Post> {
  const postRef = doc(postsCol)
  const files = draft.items.flatMap((it) => (it.kind === 'new' ? [it.file] : []))
  const media = await uploadFiles(author.uid, postRef.id, files, onProgress)
  try {
    await setDoc(postRef, {
      authorUid: author.uid,
      authorName: author.name,
      ...draftFields(draft, author.name),
      media,
      likes: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  } catch (err) {
    await deleteMedia(media)
    throw err
  }
  const post = toPost(await getDoc(postRef))
  emitPostEvent({ kind: 'created', post })
  return post
}

export async function updatePost(
  post: Post,
  draft: PostDraft,
  onProgress?: (fraction: number) => void,
): Promise<Post> {
  const newItems = draft.items.filter((it) => it.kind === 'new')
  const uploaded = await uploadFiles(post.authorUid, post.id, newItems.map((it) => it.file), onProgress)

  let next = 0
  const media = draft.items.map((it) => (it.kind === 'existing' ? it.media : uploaded[next++]))
  const kept = new Set(media.map((m) => m.path))
  const removed = post.media.filter((m) => !kept.has(m.path))
  try {
    await updateDoc(doc(db, 'posts', post.id), {
      ...draftFields(draft, post.authorName),
      media,
      updatedAt: serverTimestamp(),
    })
  } catch (err) {
    await deleteMedia(uploaded)
    throw err
  }
  await deleteMedia(removed)
  const updated = toPost(await getDoc(doc(db, 'posts', post.id)))
  emitPostEvent({ kind: 'updated', post: updated })
  return updated
}

/** Deletes a post with its comments and media (author or admin). */
export async function deletePost(post: Pick<Post, 'id' | 'media'>) {
  const comments = await getDocs(collection(db, 'posts', post.id, 'comments'))
  for (let i = 0; i < comments.docs.length; i += 400) {
    const batch = writeBatch(db)
    comments.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref))
    await batch.commit()
  }
  await deleteDoc(doc(db, 'posts', post.id))
  await deleteMedia(post.media)
  emitPostEvent({ kind: 'deleted', id: post.id })
}

export function postUrl(id: string): string {
  return `${window.location.origin}/p/${id}`
}

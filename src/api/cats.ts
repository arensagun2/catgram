import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore'
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { db, storage } from '../lib/firebase'
import { buildKeywords } from '../lib/keywords'
import { joinCatNames } from '../lib/catOptions'
import type { Cat, CatDraft } from '../types'

function toCat(ownerUid: string, snap: QueryDocumentSnapshot<DocumentData>): Cat {
  const d = snap.data({ serverTimestamps: 'estimate' })
  return {
    id: snap.id,
    ownerUid,
    name: d.name ?? '',
    breed: d.breed ?? '',
    coat: d.coat ?? '',
    eyeColor: d.eyeColor ?? '',
    sex: d.sex ?? 'unknown',
    birthMonth: d.birthMonth ?? '',
    lifestyle: d.lifestyle ?? '',
    traits: Array.isArray(d.traits) ? d.traits : [],
    bio: d.bio ?? '',
    photo: d.photo ?? null,
    createdAt: d.createdAt instanceof Timestamp ? d.createdAt.toDate() : null,
  }
}

const catsCol = (uid: string) => collection(db, 'users', uid, 'cats')

export function watchCats(uid: string, cb: (cats: Cat[]) => void, onError?: (e: Error) => void) {
  return onSnapshot(
    query(catsCol(uid), orderBy('createdAt', 'asc')),
    (snap) => {
      const cats = snap.docs.map((d) => toCat(uid, d))
      cache.set(uid, Promise.resolve(cats))
      cb(cats)
    },
    onError,
  )
}

const cache = new Map<string, Promise<Cat[]>>()

/** A user's cats, cached for post cards (links from cat names). */
export function getCatsCached(uid: string): Promise<Cat[]> {
  let p = cache.get(uid)
  if (!p) {
    p = getDocs(query(catsCol(uid), orderBy('createdAt', 'asc'))).then((s) => s.docs.map((d) => toCat(uid, d)))
    p.catch(() => cache.delete(uid))
    cache.set(uid, p)
  }
  return p
}

/** Downscale a photo to a square-ish JPEG for the cat's avatar. */
async function toAvatarBlob(file: File, maxDim = 720): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the photo.'))), 'image/jpeg', 0.86),
  )
}

export interface SaveCatOptions {
  uid: string
  authorName: string
  draft: CatDraft
  existing?: Cat
  photoFile?: File | null
  removePhoto?: boolean
  /** All of the owner's cats, used to retitle posts after a rename. */
  allCats: Cat[]
}

export async function saveCat({ uid, authorName, draft, existing, photoFile, removePhoto, allCats }: SaveCatOptions): Promise<void> {
  const catRef = existing ? doc(catsCol(uid), existing.id) : doc(catsCol(uid))
  let photo = existing?.photo ?? null
  const oldPhoto = photo

  if (photoFile) {
    const path = `cats/${uid}/${catRef.id}/${Date.now()}.jpg`
    const r = ref(storage, path)
    await uploadBytes(r, await toAvatarBlob(photoFile), { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000' })
    photo = { url: await getDownloadURL(r), path }
  } else if (removePhoto) {
    photo = null
  }

  const data = {
    name: draft.name.trim(),
    breed: draft.breed,
    coat: draft.coat,
    eyeColor: draft.eyeColor,
    sex: draft.sex,
    birthMonth: draft.birthMonth,
    lifestyle: draft.lifestyle,
    traits: draft.traits,
    bio: draft.bio.trim(),
    photo,
    updatedAt: serverTimestamp(),
  }

  try {
    if (existing) await updateDoc(catRef, data)
    else await setDoc(catRef, { ...data, createdAt: serverTimestamp() })
  } catch (err) {
    if (photoFile && photo) await deleteObject(ref(storage, photo.path)).catch(() => {})
    throw err
  }
  if (oldPhoto && oldPhoto.path !== photo?.path) await deleteObject(ref(storage, oldPhoto.path)).catch(() => {})
  cache.delete(uid)

  // A rename retitles the owner's posts that include this cat.
  if (existing && existing.name !== data.name) {
    const names = new Map(allCats.map((c) => [c.id, c.name]))
    names.set(existing.id, data.name)
    const posts = await getDocs(
      query(collection(db, 'posts'), where('authorUid', '==', uid), where('catIds', 'array-contains', existing.id), orderBy('createdAt', 'desc')),
    )
    for (let i = 0; i < posts.docs.length; i += 400) {
      const batch = writeBatch(db)
      for (const p of posts.docs.slice(i, i + 400)) {
        const d = p.data()
        const catName = joinCatNames((d.catIds as string[]).map((id) => names.get(id)).filter((n): n is string => !!n)) || d.catName
        const breeds = (d.catIds as string[]).map((id) => allCats.find((c) => c.id === id)?.breed ?? '')
        batch.update(p.ref, {
          catName,
          keywords: buildKeywords(catName, d.description ?? '', authorName, breeds),
          updatedAt: serverTimestamp(),
        })
      }
      await batch.commit()
    }
  }
}

export async function deleteCat(uid: string, cat: Cat) {
  await deleteDoc(doc(catsCol(uid), cat.id))
  if (cat.photo) await deleteObject(ref(storage, cat.photo.path)).catch(() => {})
  cache.delete(uid)
}

/** Admin cleanup when an account is deleted. */
export async function deleteAllCats(uid: string) {
  const snap = await getDocs(catsCol(uid))
  for (const d of snap.docs) await deleteCat(uid, toCat(uid, d))
}

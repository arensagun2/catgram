import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import type { DocumentData, DocumentSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'

export const MAX_MESSAGE_LENGTH = 1000

export interface Conversation {
  id: string
  members: string[]
  memberNames: Record<string, string>
  lastMessage: string
  lastSenderUid: string
  updatedAt: Date | null
  reads: Record<string, Date | null>
}

export interface Message {
  id: string
  senderUid: string
  text: string
  createdAt: Date | null
  pending: boolean
}

const toDate = (v: unknown) => (v instanceof Timestamp ? v.toDate() : null)

/** Conversation ids are the two member uids, sorted and joined by "_". */
export function conversationId(a: string, b: string): string {
  return [a, b].sort().join('_')
}

export function otherMember(c: Conversation, me: string): string {
  return c.members.find((m) => m !== me) ?? me
}

export function isUnread(c: Conversation, me: string): boolean {
  if (c.lastSenderUid === me || !c.updatedAt) return false
  const read = c.reads[me]
  return !read || read.getTime() < c.updatedAt.getTime()
}

function toConversation(snap: DocumentSnapshot<DocumentData>): Conversation | null {
  if (!snap.exists()) return null
  const d = snap.data({ serverTimestamps: 'estimate' })
  const reads: Record<string, Date | null> = {}
  for (const [k, v] of Object.entries(d.reads ?? {})) reads[k] = toDate(v)
  return {
    id: snap.id,
    members: d.members ?? [],
    memberNames: d.memberNames ?? {},
    lastMessage: d.lastMessage ?? '',
    lastSenderUid: d.lastSenderUid ?? '',
    updatedAt: toDate(d.updatedAt),
    reads,
  }
}

export function watchConversations(uid: string, cb: (list: Conversation[]) => void, onError?: (e: Error) => void) {
  const q = query(
    collection(db, 'conversations'),
    where('members', 'array-contains', uid),
    orderBy('updatedAt', 'desc'),
    limit(50),
  )
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => toConversation(d)!).filter(Boolean)), onError)
}

export function watchConversation(id: string, cb: (c: Conversation | null) => void, onError?: (e: Error) => void) {
  return onSnapshot(doc(db, 'conversations', id), (snap) => cb(toConversation(snap)), onError)
}

export function watchMessages(conversation: string, cb: (list: Message[]) => void, onError?: (e: Error) => void) {
  const q = query(collection(db, 'conversations', conversation, 'messages'), orderBy('createdAt', 'desc'), limit(150))
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) =>
      cb(
        snap.docs
          .map((d) => {
            const data = d.data({ serverTimestamps: 'estimate' })
            return {
              id: d.id,
              senderUid: data.senderUid,
              text: data.text ?? '',
              createdAt: toDate(data.createdAt),
              pending: d.metadata.hasPendingWrites,
            }
          })
          .reverse(),
      ),
    onError,
  )
}

export async function sendMessage(opts: {
  me: { uid: string; name: string }
  other: { uid: string; name: string }
  text: string
  exists: boolean
}) {
  const { me, other } = opts
  const text = opts.text.trim()
  const id = conversationId(me.uid, other.uid)
  const convRef = doc(db, 'conversations', id)
  const msgRef = doc(collection(convRef, 'messages'))
  const preview = text.length > 120 ? `${text.slice(0, 117)}…` : text
  const batch = writeBatch(db)

  if (opts.exists) {
    batch.update(convRef, {
      lastMessage: preview,
      lastSenderUid: me.uid,
      updatedAt: serverTimestamp(),
      [`reads.${me.uid}`]: serverTimestamp(),
    })
  } else {
    batch.set(convRef, {
      members: id.split('_'),
      memberNames: { [me.uid]: me.name, [other.uid]: other.name },
      lastMessage: preview,
      lastSenderUid: me.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      reads: { [me.uid]: serverTimestamp() },
    })
  }
  batch.set(msgRef, { senderUid: me.uid, text, createdAt: serverTimestamp() })
  await batch.commit()
}

export async function markRead(conversation: string, uid: string) {
  await updateDoc(doc(db, 'conversations', conversation), { [`reads.${uid}`]: serverTimestamp() })
}

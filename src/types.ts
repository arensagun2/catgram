export type MediaType = 'image' | 'video'

export interface MediaItem {
  url: string
  path: string
  type: MediaType
}

export interface Post {
  id: string
  authorUid: string
  authorName: string
  /** Post title: the names of the cats in it. */
  catName: string
  /** Ids of the author's cats (users/{authorUid}/cats/{id}) shown in the post. */
  catIds: string[]
  description: string
  media: MediaItem[]
  likes: string[]
  keywords: string[]
  createdAt: Date | null
  updatedAt: Date | null
}

export type CatSex = 'female' | 'male' | 'unknown'
export type CatLifestyle = '' | 'indoor' | 'outdoor' | 'both'

export interface CatDraft {
  name: string
  breed: string
  coat: string
  eyeColor: string
  sex: CatSex
  /** Birth month as "YYYY-MM", or empty when unknown. */
  birthMonth: string
  lifestyle: CatLifestyle
  traits: string[]
  bio: string
}

export interface Cat extends CatDraft {
  id: string
  ownerUid: string
  photo: { url: string; path: string } | null
  createdAt: Date | null
}

export interface Comment {
  id: string
  postId: string
  authorUid: string
  authorName: string
  text: string
  likes: string[]
  dislikes: string[]
  createdAt: Date | null
}

export interface Profile {
  uid: string
  name: string
  about: string
  createdAt: Date | null
}

export interface Ban {
  uid: string
  until: Date
  reason: string
  by: string
  createdAt: Date | null
  deleted?: boolean
}

export type ReportTargetType = 'post' | 'comment' | 'user'
export type ReportReason = 'spam' | 'inappropriate' | 'harassment' | 'not_a_cat' | 'other'

export interface ReportTarget {
  type: ReportTargetType
  id: string
  uid: string
  postId?: string
}

export interface Report {
  id: string
  reporterUid: string
  targetType: ReportTargetType
  targetId: string
  targetUid: string
  postId: string
  reason: ReportReason
  details: string
  createdAt: Date | null
}

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'harassment', label: 'Harassment or hate' },
  { value: 'spam', label: 'Spam' },
  { value: 'not_a_cat', label: 'Not a cat' },
  { value: 'other', label: 'Something else' },
]

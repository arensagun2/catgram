import { useEffect, useRef, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faArrowLeft,
  faArrowRight,
  faCheck,
  faCircleExclamation,
  faCircleNotch,
  faImages,
  faPlay,
  faPlus,
  faShieldHalved,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import Modal from './Modal'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { createPost, updatePost } from '../api/posts'
import type { ComposerItem } from '../api/posts'
import { invalidateProfile } from '../api/users'
import { ModerationRejected, ModerationUnavailable } from '../lib/moderationErrors'
import { MAX_IMAGE_MB, MAX_MEDIA, MAX_VIDEO_MB, mediaTypeOf, validateFile } from '../lib/media'
import { MAX_CATS } from '../lib/catOptions'
import type { Cat, Post } from '../types'
import { watchCats } from '../api/cats'
import CatAvatar from './CatAvatar'
import CatDialog from './CatDialog'

const MAX_DESC = 1000

type Stage = 'idle' | 'text' | 'media' | 'upload' | 'save'
const STEPS: { stage: Exclude<Stage, 'idle'>; label: string }[] = [
  { stage: 'text', label: 'Checking the words' },
  { stage: 'media', label: 'Reviewing photos & videos' },
  { stage: 'upload', label: 'Uploading' },
  { stage: 'save', label: 'Publishing' },
]

interface ComposerProps {
  open: boolean
  post: Post | null
  onClose: () => void
}

let keySeq = 0
const nextKey = () => `k${++keySeq}`

export default function Composer({ open, post, onClose }: ComposerProps) {
  const { user, profile, canPost } = useAuth()
  const toast = useToast()
  const editing = !!post
  const [cats, setCats] = useState<Cat[] | null>(null)
  const [selected, setSelected] = useState<string[]>(post?.catIds ?? [])
  const [addingCat, setAddingCat] = useState(false)
  const [description, setDescription] = useState(post?.description ?? '')
  const [items, setItems] = useState<ComposerItem[]>(
    () => post?.media.map((m) => ({ kind: 'existing' as const, key: nextKey(), media: m })) ?? [],
  )
  const [stage, setStage] = useState<Stage>('idle')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<{ kind: 'rejected' | 'error'; text: string } | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileInput = useRef<HTMLInputElement | null>(null)
  const itemsRef = useRef(items)
  const busy = stage !== 'idle'

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  // The author's cats, to pick who is in the post.
  const uid = user?.uid
  useEffect(() => {
    if (!uid || !open) return
    return watchCats(uid, setCats, () => setCats([]))
  }, [uid, open])

  const selectedCats = (cats ?? []).filter((c) => selected.includes(c.id))
  const catName = selectedCats.map((c) => c.name).join(', ')

  const toggleCat = (id: string) => {
    setError(null)
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 10 ? s : [...s, id]))
  }

  // Release object URLs when the composer goes away.
  useEffect(
    () => () => {
      itemsRef.current.forEach((it) => it.kind === 'new' && URL.revokeObjectURL(it.preview))
    },
    [],
  )

  const addFiles = (list: FileList | File[]) => {
    const files = Array.from(list)
    const room = MAX_MEDIA - items.length
    const problems: string[] = []
    const accepted: ComposerItem[] = []
    for (const file of files) {
      const problem = validateFile(file)
      if (problem) {
        problems.push(problem)
        continue
      }
      if (accepted.length >= room) {
        problems.push(`You can add up to ${MAX_MEDIA} photos and videos.`)
        break
      }
      accepted.push({
        kind: 'new',
        key: nextKey(),
        file,
        preview: URL.createObjectURL(file),
        type: mediaTypeOf(file) ?? 'image',
      })
    }
    if (accepted.length) setItems((prev) => [...prev, ...accepted])
    setError(problems.length ? { kind: 'error', text: problems[0] } : null)
  }

  const removeItem = (key: string) => {
    setItems((prev) => {
      const it = prev.find((p) => p.key === key)
      if (it?.kind === 'new') URL.revokeObjectURL(it.preview)
      return prev.filter((p) => p.key !== key)
    })
  }

  const moveItem = (key: string, dir: -1 | 1) => {
    setItems((prev) => {
      const i = prev.findIndex((p) => p.key === key)
      const j = i + dir
      if (i < 0 || j < 0 || j >= prev.length) return prev
      const next = [...prev]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!user || !profile || !canPost) {
      setError({ kind: 'error', text: "You can't post right now." })
      return
    }
    if (!selectedCats.length) {
      setError({ kind: 'error', text: 'Choose which of your cats are in this post.' })
      return
    }
    if (!items.length) {
      setError({ kind: 'error', text: 'Add at least one photo or video.' })
      return
    }
    setError(null)
    setProgress(0)
    const newFiles = items.flatMap((it) => (it.kind === 'new' ? [it.file] : []))
    try {
      // The AI SDK is loaded on demand so the feed stays light.
      const { moderatePost } = await import('../lib/moderation')
      await moderatePost({ catName, description, files: newFiles, onStage: setStage })
      setStage('upload')
      const draft = { cats: selectedCats.map((c) => ({ id: c.id, name: c.name, breed: c.breed })), description, items }
      const onProgress = (f: number) => {
        setProgress(f)
        if (f >= 1) setStage('save')
      }
      if (post) await updatePost(post, draft, onProgress)
      else await createPost({ uid: user.uid, name: profile.name }, draft, onProgress)
      invalidateProfile(user.uid)
      toast(editing ? 'Post updated.' : 'Your cat is live! 🐾', 'success')
      setStage('idle')
      onClose()
    } catch (err) {
      setStage('idle')
      if (err instanceof ModerationRejected) setError({ kind: 'rejected', text: err.message })
      else if (err instanceof ModerationUnavailable) setError({ kind: 'error', text: err.message })
      else {
        console.error(err)
        setError({ kind: 'error', text: 'Something went wrong while posting. Please try again.' })
      }
    }
  }

  const stageIndex = STEPS.findIndex((s) => s.stage === stage)
  const hasNewMedia = items.some((it) => it.kind === 'new')

  return (
    <Modal open={open} onClose={onClose} size="lg" labelledBy="composer-title" dismissable={!busy} className="composer-modal">
      <form className="composer" onSubmit={submit}>
        <header className="composer__head">
          <h2 id="composer-title">{editing ? 'Edit post' : 'Share your cat'}</h2>
          <p className="muted">
            Posts are anonymous. Everything is checked for inappropriate content before it goes public.
          </p>
        </header>

        <div className="composer__grid">
          <div
            className={`dropzone${dragOver ? ' is-over' : ''}${items.length ? ' has-items' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              if (!busy) setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              if (!busy && e.dataTransfer.files.length) addFiles(e.dataTransfer.files)
            }}
          >
            <input
              ref={fileInput}
              type="file"
              accept="image/*,video/*"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files)
                e.target.value = ''
              }}
            />
            {items.length === 0 ? (
              <button type="button" className="dropzone__empty" onClick={() => fileInput.current?.click()} disabled={busy}>
                <span className="dropzone__icon">
                  <FontAwesomeIcon icon={faImages} />
                </span>
                <strong>Add photos or videos</strong>
                <span className="muted">
                  Drag & drop or click to browse · up to {MAX_MEDIA} files
                  <br />
                  Photos ≤ {MAX_IMAGE_MB} MB · videos ≤ {MAX_VIDEO_MB} MB
                </span>
              </button>
            ) : (
              <ul className="thumbs">
                {items.map((it, i) => {
                  const src = it.kind === 'new' ? it.preview : it.media.url
                  const type = it.kind === 'new' ? it.type : it.media.type
                  return (
                    <li key={it.key} className="thumb">
                      {type === 'video' ? (
                        <video src={src} muted playsInline preload="metadata" />
                      ) : (
                        <img src={src} alt="" />
                      )}
                      {type === 'video' && (
                        <span className="thumb__badge">
                          <FontAwesomeIcon icon={faPlay} />
                        </span>
                      )}
                      {i === 0 && <span className="thumb__cover">Cover</span>}
                      <div className="thumb__tools">
                        <button type="button" onClick={() => moveItem(it.key, -1)} disabled={busy || i === 0} aria-label="Move left">
                          <FontAwesomeIcon icon={faArrowLeft} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(it.key, 1)}
                          disabled={busy || i === items.length - 1}
                          aria-label="Move right"
                        >
                          <FontAwesomeIcon icon={faArrowRight} />
                        </button>
                        <button type="button" onClick={() => removeItem(it.key)} disabled={busy} aria-label="Remove">
                          <FontAwesomeIcon icon={faXmark} />
                        </button>
                      </div>
                    </li>
                  )
                })}
                {items.length < MAX_MEDIA && (
                  <li>
                    <button type="button" className="thumb thumb--add" onClick={() => fileInput.current?.click()} disabled={busy}>
                      <FontAwesomeIcon icon={faPlus} />
                      <span>
                        {items.length}/{MAX_MEDIA}
                      </span>
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>

          <div className="composer__fields">
            <div className="field">
              <span className="field__label">Who’s in this post?</span>
              {cats === null ? (
                <span className="skeleton skeleton--line" style={{ height: 40 }} />
              ) : (
                <div className="cat-picker">
                  {cats.map((c) => {
                    const on = selected.includes(c.id)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`cat-pick${on ? ' is-selected' : ''}`}
                        aria-pressed={on}
                        onClick={() => toggleCat(c.id)}
                        disabled={busy}
                      >
                        <CatAvatar cat={c} size={28} />
                        {c.name}
                      </button>
                    )
                  })}
                  {cats.length < MAX_CATS && (
                    <button type="button" className="cat-pick cat-pick--add" onClick={() => setAddingCat(true)} disabled={busy}>
                      <FontAwesomeIcon icon={faPlus} /> {cats.length ? 'Add cat' : 'Add your first cat'}
                    </button>
                  )}
                </div>
              )}
              {cats?.length === 0 && (
                <span className="field__hint">Add your cat to your profile first. You only need to do this once.</span>
              )}
            </div>
            <label className="field">
              <span className="field__label">
                Description
                <span className="field__count">
                  {description.length}/{MAX_DESC}
                </span>
              </span>
              <textarea
                className="input"
                rows={5}
                value={description}
                maxLength={MAX_DESC}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is your cat up to?"
                disabled={busy}
              />
            </label>

            {busy ? (
              <ol className="steps" aria-live="polite">
                {STEPS.filter((s) => s.stage !== 'media' || hasNewMedia).map((s) => {
                  const idx = STEPS.indexOf(s)
                  const state = idx < stageIndex ? 'done' : idx === stageIndex ? 'active' : 'todo'
                  return (
                    <li key={s.stage} className={`step step--${state}`}>
                      <span className="step__icon">
                        {state === 'done' ? (
                          <FontAwesomeIcon icon={faCheck} />
                        ) : state === 'active' ? (
                          <FontAwesomeIcon icon={faCircleNotch} spin />
                        ) : null}
                      </span>
                      {s.label}
                      {s.stage === 'upload' && state === 'active' && hasNewMedia && (
                        <span className="step__pct">{Math.round(progress * 100)}%</span>
                      )}
                    </li>
                  )
                })}
                {stage === 'upload' && hasNewMedia && (
                  <div className="progress">
                    <span style={{ transform: `scaleX(${progress})` }} />
                  </div>
                )}
              </ol>
            ) : (
              <p className="composer__note">
                <FontAwesomeIcon icon={faShieldHalved} /> Profanity and inappropriate photos or videos are blocked automatically.
              </p>
            )}

            {error && (
              <div className={`alert alert--${error.kind}`} role="alert" key={error.text}>
                <FontAwesomeIcon icon={error.kind === 'rejected' ? faShieldHalved : faCircleExclamation} />
                <div>
                  {error.kind === 'rejected' && <strong>Not posted. </strong>}
                  {error.text}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="dialog-actions composer__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy || !items.length || !selectedCats.length}>
            {busy ? 'Working…' : editing ? 'Save changes' : 'Post'}
          </button>
        </div>
      </form>
      {addingCat && (
        <CatDialog
          open={addingCat}
          onClose={() => setAddingCat(false)}
          allCats={cats ?? []}
        />
      )}
    </Modal>
  )
}

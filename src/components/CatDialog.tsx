import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCamera, faCircleExclamation, faShieldHalved, faTrash } from '@fortawesome/free-solid-svg-icons'
import Modal from './Modal'
import Avatar from './Avatar'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { saveCat } from '../api/cats'
import { BREEDS, catAge, COATS, EYE_COLORS, LIFESTYLES, MAX_CAT_BIO, MAX_TRAITS, SEXES, TRAITS } from '../lib/catOptions'
import { ModerationRejected, ModerationUnavailable } from '../lib/moderationErrors'
import { MAX_IMAGE_MB } from '../lib/media'
import type { Cat, CatDraft } from '../types'

interface CatDialogProps {
  open: boolean
  onClose: () => void
  /** The cat to edit; omit to add a new one. */
  cat?: Cat | null
  allCats: Cat[]
  onSaved?: () => void
}

const EMPTY: CatDraft = {
  name: '',
  breed: '',
  coat: '',
  eyeColor: '',
  sex: 'unknown',
  birthMonth: '',
  lifestyle: '',
  traits: [],
  bio: '',
}

function thisMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export default function CatDialog({ open, onClose, cat, allCats, onSaved }: CatDialogProps) {
  const { user, profile } = useAuth()
  const toast = useToast()
  const [draft, setDraft] = useState<CatDraft>(() => (cat ? { ...EMPTY, ...cat } : EMPTY))
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(cat?.photo?.url ?? null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [busy, setBusy] = useState<'' | 'checking' | 'saving'>('')
  const [error, setError] = useState<{ kind: 'rejected' | 'error'; text: string } | null>(null)

  useEffect(
    () => () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  const set = <K extends keyof CatDraft>(key: K, value: CatDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setError(null)
  }

  const toggleTrait = (t: string) => {
    setDraft((d) => {
      if (d.traits.includes(t)) return { ...d, traits: d.traits.filter((x) => x !== t) }
      if (d.traits.length >= MAX_TRAITS) return d
      return { ...d, traits: [...d.traits, t] }
    })
  }

  const pickPhoto = (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return setError({ kind: 'error', text: 'Please choose a photo.' })
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) return setError({ kind: 'error', text: `Photos must be under ${MAX_IMAGE_MB} MB.` })
    setPhotoFile(file)
    setRemovePhoto(false)
    setPreview(URL.createObjectURL(file))
    setError(null)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !profile || busy) return
    if (!draft.name.trim()) return setError({ kind: 'error', text: 'Your cat needs a name.' })
    setError(null)
    setBusy('checking')
    try {
      const { moderatePost } = await import('../lib/moderation')
      await moderatePost({
        catName: draft.name,
        description: [draft.bio, ...draft.traits].filter(Boolean).join('. '),
        files: photoFile ? [photoFile] : [],
      })
      setBusy('saving')
      await saveCat({ uid: user.uid, authorName: profile.name, draft, existing: cat ?? undefined, photoFile, removePhoto, allCats })
      toast(cat ? `${draft.name.trim()} was updated.` : `${draft.name.trim()} joined your profile! 🐾`, 'success')
      onSaved?.()
      onClose()
    } catch (err) {
      if (err instanceof ModerationRejected) setError({ kind: 'rejected', text: err.message })
      else if (err instanceof ModerationUnavailable) setError({ kind: 'error', text: err.message })
      else {
        console.error(err)
        setError({ kind: 'error', text: 'Could not save your cat. Please try again.' })
      }
    } finally {
      setBusy('')
    }
  }

  const age = catAge(draft.birthMonth)
  const shownPhoto = removePhoto ? null : preview

  return (
    <Modal open={open} onClose={onClose} size="lg" labelledBy="cat-title" dismissable={!busy}>
      <form className="cat-form" onSubmit={submit}>
        <h2 id="cat-title">{cat ? `Edit ${cat.name}` : 'Add a cat'}</h2>

        <div className="cat-form__top">
          <div className="cat-photo">
            <label className="cat-photo__pick" title="Choose a photo">
              {shownPhoto ? <img src={shownPhoto} alt="" /> : <Avatar seed={cat?.id ?? draft.name ?? 'new'} size={112} />}
              <span className="cat-photo__overlay">
                <FontAwesomeIcon icon={faCamera} />
              </span>
              <input type="file" accept="image/*" hidden disabled={!!busy} onChange={(e) => pickPhoto(e.target.files?.[0])} />
            </label>
            {shownPhoto && (
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setPhotoFile(null)
                  setRemovePhoto(true)
                }}
                disabled={!!busy}
              >
                <FontAwesomeIcon icon={faTrash} /> Remove photo
              </button>
            )}
          </div>

          <div className="cat-form__basics">
            <label className="field">
              <span className="field__label">Name</span>
              <input
                className="input"
                value={draft.name}
                maxLength={40}
                onChange={(e) => set('name', e.target.value)}
                placeholder="e.g. Mochi"
                required
                autoFocus
                disabled={!!busy}
              />
            </label>
            <div className="field">
              <span className="field__label">Sex</span>
              <div className="chips">
                {SEXES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    className={`chip${draft.sex === s.value ? ' is-selected' : ''}`}
                    aria-pressed={draft.sex === s.value}
                    onClick={() => set('sex', s.value)}
                    disabled={!!busy}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="cat-form__grid">
          <label className="field">
            <span className="field__label">Breed</span>
            <select className="input" value={draft.breed} onChange={(e) => set('breed', e.target.value)} disabled={!!busy}>
              <option value="">Not sure</option>
              {BREEDS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Coat</span>
            <select className="input" value={draft.coat} onChange={(e) => set('coat', e.target.value)} disabled={!!busy}>
              <option value="">Not set</option>
              {COATS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Eye color</span>
            <select className="input" value={draft.eyeColor} onChange={(e) => set('eyeColor', e.target.value)} disabled={!!busy}>
              <option value="">Not set</option>
              {EYE_COLORS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">
              Born (month)
              {age && <span className="field__count">{age} old</span>}
            </span>
            <input
              className="input"
              type="month"
              max={thisMonth()}
              min="1990-01"
              value={draft.birthMonth}
              onChange={(e) => set('birthMonth', e.target.value)}
              disabled={!!busy}
            />
          </label>
        </div>

        <div className="field">
          <span className="field__label">Lives</span>
          <div className="chips">
            {LIFESTYLES.map((l) => (
              <button
                key={l.value}
                type="button"
                className={`chip${draft.lifestyle === l.value ? ' is-selected' : ''}`}
                aria-pressed={draft.lifestyle === l.value}
                onClick={() => set('lifestyle', draft.lifestyle === l.value ? '' : l.value)}
                disabled={!!busy}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field__label">
            Personality
            <span className="field__count">
              {draft.traits.length}/{MAX_TRAITS}
            </span>
          </span>
          <div className="chips">
            {TRAITS.map((t) => {
              const on = draft.traits.includes(t)
              return (
                <button
                  key={t}
                  type="button"
                  className={`chip chip--sm${on ? ' is-selected' : ''}`}
                  aria-pressed={on}
                  onClick={() => toggleTrait(t)}
                  disabled={!!busy || (!on && draft.traits.length >= MAX_TRAITS)}
                >
                  {t}
                </button>
              )
            })}
          </div>
        </div>

        <label className="field">
          <span className="field__label">
            About {draft.name.trim() || 'your cat'}
            <span className="field__count">
              {draft.bio.length}/{MAX_CAT_BIO}
            </span>
          </span>
          <textarea
            className="input"
            rows={3}
            maxLength={MAX_CAT_BIO}
            value={draft.bio}
            onChange={(e) => set('bio', e.target.value)}
            placeholder="Favorite toys, funny habits, nap spots…"
            disabled={!!busy}
          />
        </label>

        {error && (
          <div className={`alert alert--${error.kind}`} role="alert" key={error.text}>
            <FontAwesomeIcon icon={error.kind === 'rejected' ? faShieldHalved : faCircleExclamation} />
            <div>{error.text}</div>
          </div>
        )}

        <div className="dialog-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={!!busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={!!busy || !draft.name.trim()}>
            {busy === 'checking' ? 'Checking…' : busy === 'saving' ? 'Saving…' : cat ? 'Save' : 'Add cat'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

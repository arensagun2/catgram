import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faCakeCandles,
  faEllipsis,
  faEye,
  faHouse,
  faMars,
  faPalette,
  faPaw,
  faPen,
  faPlus,
  faTrash,
  faVenus,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import type { Cat } from '../types'
import { deleteCat } from '../api/cats'
import { catAge, LIFESTYLES, MAX_CATS } from '../lib/catOptions'
import { useConfirm } from '../context/DialogContext'
import { useToast } from '../context/ToastContext'
import CatAvatar from './CatAvatar'
import CatDialog from './CatDialog'
import Menu from './Menu'

interface ProfileCatsProps {
  uid: string
  cats: Cat[] | null
  /** Owner viewing their own profile and allowed to edit. */
  canEdit: boolean
  isMe: boolean
  selectedId: string
  onSelect: (id: string) => void
}

export default function ProfileCats({ uid, cats, canEdit, isMe, selectedId, onSelect }: ProfileCatsProps) {
  const confirm = useConfirm()
  const toast = useToast()
  const [editing, setEditing] = useState<{ cat: Cat | null; key: number } | null>(null)

  const remove = async (cat: Cat) => {
    const ok = await confirm({
      title: `Remove ${cat.name}?`,
      message: 'Their profile card is removed. Posts that include them stay up.',
      confirmLabel: 'Remove',
      danger: true,
    })
    if (!ok) return
    try {
      await deleteCat(uid, cat)
      if (selectedId === cat.id) onSelect('')
      toast(`${cat.name} was removed.`, 'success')
    } catch {
      toast('Could not remove the cat.', 'error')
    }
  }

  if (cats !== null && cats.length === 0 && !canEdit) return null
  const selected = cats?.find((c) => c.id === selectedId) ?? null

  return (
    <section className="cats-section">
      <div className="section-head">
        <h2>
          <FontAwesomeIcon icon={faPaw} /> {isMe ? 'My cats' : 'Cats'}
          {cats && cats.length > 0 && <span className="count">{cats.length}</span>}
        </h2>
        {canEdit && cats && cats.length < MAX_CATS && (
          <button type="button" className="btn btn--soft btn--sm" onClick={() => setEditing({ cat: null, key: Date.now() })}>
            <FontAwesomeIcon icon={faPlus} /> Add a cat
          </button>
        )}
      </div>

      {cats === null ? (
        <div className="cat-cards">
          {[0, 1].map((i) => (
            <span key={i} className="skeleton cat-card cat-card--skeleton" />
          ))}
        </div>
      ) : cats.length === 0 ? (
        <button type="button" className="cat-empty" onClick={() => setEditing({ cat: null, key: Date.now() })}>
          <span className="empty__icon">
            <FontAwesomeIcon icon={faPaw} />
          </span>
          <strong>Add your first cat</strong>
          <span className="muted">Give them a profile, then tag them in your posts.</span>
        </button>
      ) : (
        <ul className="cat-cards">
          {cats.map((c, i) => {
            const age = catAge(c.birthMonth)
            const on = c.id === selectedId
            return (
              <li key={c.id} className={`cat-card${on ? ' is-selected' : ''}`} style={{ animationDelay: `${i * 50}ms` }}>
                <button
                  type="button"
                  className="cat-card__main"
                  onClick={() => onSelect(on ? '' : c.id)}
                  aria-pressed={on}
                  title={on ? 'Show all posts' : `Show posts with ${c.name}`}
                >
                  <CatAvatar cat={c} size={64} />
                  <span className="cat-card__name">
                    {c.name}
                    {c.sex !== 'unknown' && (
                      <FontAwesomeIcon icon={c.sex === 'male' ? faMars : faVenus} className={`sex sex--${c.sex}`} />
                    )}
                  </span>
                  <span className="cat-card__meta">{[c.breed, age].filter(Boolean).join(' · ') || 'Mystery cat'}</span>
                  {c.traits.length > 0 && (
                    <span className="cat-card__traits">
                      {c.traits.slice(0, 2).map((t) => (
                        <span key={t} className="chip chip--static">
                          {t}
                        </span>
                      ))}
                      {c.traits.length > 2 && <span className="chip chip--static">+{c.traits.length - 2}</span>}
                    </span>
                  )}
                </button>
                {canEdit && (
                  <div className="cat-card__menu">
                    <Menu
                      label={`Options for ${c.name}`}
                      triggerClassName="icon-btn icon-btn--sm"
                      trigger={<FontAwesomeIcon icon={faEllipsis} />}
                      items={[
                        { label: 'Edit', icon: faPen, onSelect: () => setEditing({ cat: c, key: Date.now() }) },
                        { label: 'Remove', icon: faTrash, onSelect: () => remove(c), danger: true },
                      ]}
                    />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {selected && <CatDetails cat={selected} onClear={() => onSelect('')} />}

      {editing && cats && (
        <CatDialog key={editing.key} open onClose={() => setEditing(null)} cat={editing.cat} allCats={cats} />
      )}
    </section>
  )
}

function CatDetails({ cat, onClear }: { cat: Cat; onClear: () => void }) {
  const age = catAge(cat.birthMonth)
  const lifestyle = LIFESTYLES.find((l) => l.value === cat.lifestyle)?.label
  const facts = [
    cat.breed && { icon: faPaw, label: cat.breed },
    age && { icon: faCakeCandles, label: `${age} old` },
    cat.coat && { icon: faPalette, label: cat.coat },
    cat.eyeColor && { icon: faEye, label: `${cat.eyeColor} eyes` },
    lifestyle && { icon: faHouse, label: lifestyle },
  ].filter(Boolean) as { icon: typeof faPaw; label: string }[]

  return (
    <div className="cat-details" key={cat.id}>
      <CatAvatar cat={cat} size={88} />
      <div className="cat-details__body">
        <div className="cat-details__head">
          <h3>
            {cat.name}
            {cat.sex !== 'unknown' && <FontAwesomeIcon icon={cat.sex === 'male' ? faMars : faVenus} className={`sex sex--${cat.sex}`} />}
          </h3>
          <button type="button" className="icon-btn icon-btn--sm" onClick={onClear} aria-label="Show all posts">
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>
        {facts.length > 0 && (
          <ul className="cat-facts">
            {facts.map((f) => (
              <li key={f.label}>
                <FontAwesomeIcon icon={f.icon} fixedWidth /> {f.label}
              </li>
            ))}
          </ul>
        )}
        {cat.traits.length > 0 && (
          <div className="chips">
            {cat.traits.map((t) => (
              <span key={t} className="chip chip--static">
                {t}
              </span>
            ))}
          </div>
        )}
        {cat.bio && <p className="cat-details__bio">{cat.bio}</p>}
      </div>
    </div>
  )
}

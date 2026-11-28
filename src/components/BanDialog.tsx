import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faBan } from '@fortawesome/free-solid-svg-icons'
import Modal from './Modal'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { banUser, PERMANENT } from '../api/admin'

const HOUR = 3_600_000
const DURATIONS = [
  { label: '1 hour', ms: HOUR },
  { label: '1 day', ms: 24 * HOUR },
  { label: '3 days', ms: 72 * HOUR },
  { label: '1 week', ms: 168 * HOUR },
  { label: '30 days', ms: 720 * HOUR },
  { label: 'Permanent', ms: -1 },
  { label: 'Custom', ms: 0 },
]

interface BanDialogProps {
  open: boolean
  onClose: () => void
  uid: string
  name: string
  defaultReason?: string
  onDone?: () => void
}

export default function BanDialog({ open, onClose, uid, name, defaultReason = '', onDone }: BanDialogProps) {
  const { user } = useAuth()
  const toast = useToast()
  const [choice, setChoice] = useState(1)
  const [customDays, setCustomDays] = useState(14)
  const [reason, setReason] = useState(defaultReason)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    const d = DURATIONS[choice]
    const until = d.ms === -1 ? PERMANENT : new Date(Date.now() + (d.ms || Math.max(1, customDays) * 24 * HOUR))
    setBusy(true)
    try {
      await banUser(user.uid, uid, until, reason)
      toast(`${name} is restricted${d.ms === -1 ? ' permanently' : ` until ${until.toLocaleString()}`}.`, 'success')
      onDone?.()
      onClose()
    } catch {
      toast('Could not restrict this user.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="sm" labelledBy="ban-title" dismissable={!busy}>
      <form onSubmit={submit} className="ban-form">
        <div className="dialog-icon dialog-icon--danger">
          <FontAwesomeIcon icon={faBan} />
        </div>
        <h2 id="ban-title">Restrict {name}</h2>
        <p className="muted">They won’t be able to post, comment or like until the restriction ends.</p>
        <div className="chips" role="radiogroup" aria-label="Duration">
          {DURATIONS.map((d, i) => (
            <button
              type="button"
              key={d.label}
              role="radio"
              aria-checked={choice === i}
              className={`chip${choice === i ? ' is-selected' : ''}`}
              onClick={() => setChoice(i)}
            >
              {d.label}
            </button>
          ))}
        </div>
        {DURATIONS[choice].ms === 0 && (
          <label className="field field--inline">
            <span className="field__label">Days</span>
            <input
              className="input"
              type="number"
              min={1}
              max={3650}
              value={customDays}
              onChange={(e) => setCustomDays(Number(e.target.value))}
            />
          </label>
        )}
        <label className="field">
          <span className="field__label">Reason (shown to the user)</span>
          <textarea className="input" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div className="dialog-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn--danger" disabled={busy}>
            {busy ? 'Saving…' : 'Restrict user'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

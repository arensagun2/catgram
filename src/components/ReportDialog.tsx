import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faFlag } from '@fortawesome/free-solid-svg-icons'
import Modal from './Modal'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { AlreadyReported, submitReport } from '../api/reports'
import { REPORT_REASONS } from '../types'
import type { ReportReason, ReportTarget } from '../types'

interface ReportDialogProps {
  open: boolean
  onClose: () => void
  target: ReportTarget
  title: string
}

export default function ReportDialog({ open, onClose, target, title }: ReportDialogProps) {
  const { user } = useAuth()
  const toast = useToast()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !reason) return
    setBusy(true)
    try {
      await submitReport(user.uid, target, reason, details)
      toast('Thanks. Our admins will review your report.', 'success')
      onClose()
      setReason(null)
      setDetails('')
    } catch (err) {
      toast(err instanceof AlreadyReported ? err.message : 'Could not send the report. Please try again.', 'error')
      if (err instanceof AlreadyReported) onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="sm" labelledBy="report-title" dismissable={!busy}>
      <form className="report" onSubmit={submit}>
        <div className="dialog-icon dialog-icon--warn">
          <FontAwesomeIcon icon={faFlag} />
        </div>
        <h2 id="report-title">{title}</h2>
        <p className="muted">Reports are anonymous. Admins will review it and take action if it breaks the rules.</p>
        <div className="choice-list" role="radiogroup" aria-label="Reason">
          {REPORT_REASONS.map((r) => (
            <label key={r.value} className={`choice${reason === r.value ? ' is-selected' : ''}`}>
              <input
                type="radio"
                name="reason"
                value={r.value}
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
              />
              <span className="choice__dot" />
              {r.label}
            </label>
          ))}
        </div>
        <label className="field">
          <span className="field__label">Anything else? (optional)</span>
          <textarea
            className="input"
            rows={3}
            maxLength={500}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Add details that help admins understand the problem"
          />
        </label>
        <div className="dialog-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn--danger" disabled={!reason || busy}>
            {busy ? 'Sending…' : 'Send report'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

import { Link } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCat } from '@fortawesome/free-solid-svg-icons'

export default function NotFound() {
  return (
    <div className="empty">
      <span className="empty__icon empty__icon--wobble">
        <FontAwesomeIcon icon={faCat} />
      </span>
      <h2>This page wandered off</h2>
      <p className="muted">Cats do that sometimes.</p>
      <Link to="/" className="btn btn--primary">
        Back to the feed
      </Link>
    </div>
  )
}

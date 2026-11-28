import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faBan } from '@fortawesome/free-solid-svg-icons'
import { useAuth } from '../context/AuthContext'
import { PERMANENT } from '../api/admin'

export default function BanBanner() {
  const { restricted, ban } = useAuth()
  if (!restricted || !ban) return null
  const permanent = ban.until.getTime() >= PERMANENT.getTime() - 86_400_000
  return (
    <div className="ban-banner" role="status">
      <FontAwesomeIcon icon={faBan} />
      <p>
        <strong>Your account is restricted{permanent ? '' : ` until ${ban.until.toLocaleString()}`}.</strong> You can still
        browse, but you can’t post, comment or like.
        {ban.reason && <span className="ban-banner__reason"> Reason: {ban.reason}</span>}
      </p>
    </div>
  )
}

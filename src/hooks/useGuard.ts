import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

/**
 * Returns a function that checks the user may like/comment/report.
 * Sends signed-out users to the sign-in page and explains restrictions.
 */
export function useGuard() {
  const { user, profile, restricted, ban } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()

  return useCallback(
    (opts: { allowRestricted?: boolean } = {}): boolean => {
      if (!user) {
        navigate('/signin', { state: { from: location.pathname + location.search } })
        return false
      }
      if (restricted && !opts.allowRestricted) {
        toast(`Your account is restricted until ${ban?.until.toLocaleString()}.`, 'error')
        return false
      }
      if (!profile) {
        toast('Your profile is still loading. Try again in a moment.', 'info')
        return false
      }
      return true
    },
    [user, profile, restricted, ban, navigate, location, toast],
  )
}

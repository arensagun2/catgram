import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons'

export default function SearchBar() {
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const urlQuery = location.pathname === '/' ? params.get('q') ?? '' : ''
  const [value, setValue] = useState(urlQuery)
  const [synced, setSynced] = useState(urlQuery)
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement | null>(null)
  const debounce = useRef(0)

  // Follow the URL when it changes elsewhere (back button, clicking the logo).
  if (urlQuery !== synced) {
    setSynced(urlQuery)
    setValue(urlQuery)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key === '/' && !el.closest('input, textarea, [contenteditable]')) {
        e.preventDefault()
        setOpen(true)
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(debounce.current)
    }
  }, [])

  const go = (q: string, replace: boolean) => {
    const trimmed = q.trim()
    navigate(trimmed ? `/?q=${encodeURIComponent(trimmed)}` : '/', { replace })
  }

  return (
    <form
      className={`search${open || value ? ' is-open' : ''}`}
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        window.clearTimeout(debounce.current)
        go(value, false)
        input.current?.blur()
      }}
    >
      <button
        type="button"
        className="search__toggle icon-btn"
        aria-label="Search"
        onClick={() => {
          setOpen(true)
          requestAnimationFrame(() => input.current?.focus())
        }}
      >
        <FontAwesomeIcon icon={faMagnifyingGlass} />
      </button>
      <label className="search__field">
        <FontAwesomeIcon icon={faMagnifyingGlass} className="search__icon" />
        <input
          ref={input}
          type="search"
          value={value}
          placeholder="Search cats, names, descriptions…"
          aria-label="Search posts"
          enterKeyHint="search"
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            const q = e.target.value
            setValue(q)
            window.clearTimeout(debounce.current)
            // Live results while already on the feed; elsewhere wait for Enter.
            if (location.pathname === '/') debounce.current = window.setTimeout(() => go(q, !!urlQuery), 450)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setValue('')
              input.current?.blur()
            }
          }}
        />
        {value && (
          <button
            type="button"
            className="search__clear"
            aria-label="Clear search"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setValue('')
              window.clearTimeout(debounce.current)
              if (urlQuery) go('', false)
              input.current?.focus()
            }}
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        )}
      </label>
    </form>
  )
}

import { createContext, useCallback, useContext, useState } from 'react'
import type { ReactNode } from 'react'
import Composer from '../components/Composer'
import type { Post } from '../types'

interface ComposerApi {
  /** Opens the composer to create a post, or to edit `post`. */
  openComposer: (post?: Post) => void
}

const ComposerContext = createContext<ComposerApi | null>(null)

export function ComposerProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Post | null>(null)
  const [session, setSession] = useState(0)

  const openComposer = useCallback((post?: Post) => {
    setEditing(post ?? null)
    setSession((n) => n + 1)
    setOpen(true)
  }, [])

  return (
    <ComposerContext.Provider value={{ openComposer }}>
      {children}
      <Composer key={session} open={open} post={editing} onClose={() => setOpen(false)} />
    </ComposerContext.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export function useComposer(): ComposerApi {
  const ctx = useContext(ComposerContext)
  if (!ctx) throw new Error('useComposer must be used inside <ComposerProvider>')
  return ctx
}

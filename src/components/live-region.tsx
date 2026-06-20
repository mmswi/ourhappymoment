'use client'

import { createContext, useCallback, useContext, useState } from 'react'

// Singleton aria-live announcer (mount once in the root layout). Polite by default; assertive for
// errors. Feature code calls announce() to push SR messages (focus moves, RSVP submitted, etc.).
type Announce = (message: string, tone?: 'polite' | 'assertive') => void

const LiveRegionContext = createContext<Announce | null>(null)

export const LiveRegionProvider = ({ children }: { children: React.ReactNode }) => {
  const [polite, setPolite] = useState('')
  const [assertive, setAssertive] = useState('')

  const announce = useCallback<Announce>((message, tone = 'polite') => {
    if (tone === 'assertive') setAssertive(message)
    else setPolite(message)
  }, [])

  return (
    <LiveRegionContext.Provider value={announce}>
      {children}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {polite}
      </div>
      <div aria-live="assertive" aria-atomic="true" className="sr-only">
        {assertive}
      </div>
    </LiveRegionContext.Provider>
  )
}

export const useAnnounce = (): Announce => {
  const announce = useContext(LiveRegionContext)
  if (!announce) throw new Error('useAnnounce must be used within <LiveRegionProvider>')
  return announce
}

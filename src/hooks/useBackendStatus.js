import { useEffect, useState } from 'react'
import { getBackendState, subscribeBackend } from '../checkers/_backend.js'

/**
 * Live view of the backend warm-up (see checkers/_backend.js).
 *
 * Returns { status, elapsed } where status is
 *   'idle' | 'checking' | 'waking' | 'ready' | 'offline'
 * and elapsed is whole seconds since the warm-up started (ticks once a
 * second while waking, so the UI can show a counter).
 */
export function useBackendStatus() {
  const [state, setState] = useState(getBackendState)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => subscribeBackend(setState), [])

  useEffect(() => {
    if (state.status !== 'waking' && state.status !== 'checking') return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [state.status])

  const elapsed = state.startedAt ? Math.max(0, Math.floor((now - state.startedAt) / 1000)) : 0
  return { status: state.status, elapsed }
}

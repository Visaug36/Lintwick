import { useEffect, useRef, useState } from 'react'

// Small notice in the corner that keeps people informed about the compiler
// server after the loading screen is gone:
//   waking  → spinner + seconds counter
//   ready   → "ready" for a few seconds (only if they saw it waking)
//   offline → what still works + a Retry button
export default function WarmupBanner({ status, elapsed, onRetry }) {
  const sawWaking = useRef(false)
  const [showReady, setShowReady] = useState(false)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    if (status === 'waking') { sawWaking.current = true; setHidden(false) }
    if (status === 'ready' && sawWaking.current) {
      setShowReady(true)
      const t = setTimeout(() => setShowReady(false), 3500)
      return () => clearTimeout(t)
    }
    if (status === 'offline') setHidden(false)
  }, [status])

  if (hidden) return null

  if (status === 'waking') {
    return (
      <div className="warmup-banner" role="status">
        <span className="warmup-spinner" aria-hidden="true" />
        <span>
          <strong>Compiler server is waking up</strong> ({elapsed}s). Python, C++, Java and
          Ruby checks will run once it's ready, usually within a minute.
        </span>
      </div>
    )
  }

  if (status === 'ready' && showReady) {
    return (
      <div className="warmup-banner is-ready" role="status">
        <span className="warmup-check" aria-hidden="true">✓</span>
        <span><strong>Compiler server is ready.</strong></span>
      </div>
    )
  }

  if (status === 'offline') {
    return (
      <div className="warmup-banner is-offline" role="status">
        <span className="warmup-warn" aria-hidden="true">!</span>
        <span>
          <strong>Can't reach the compiler server right now.</strong> JavaScript, TypeScript,
          HTML, CSS, JSON, SQL and YAML still work offline.
        </span>
        <button className="warmup-banner-btn" onClick={onRetry}>Retry</button>
        <button
          className="warmup-banner-close"
          onClick={() => setHidden(true)}
          aria-label="Dismiss"
        >×</button>
      </div>
    )
  }

  return null
}

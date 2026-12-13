import { useEffect, useRef, useState } from 'react'

// The short loading screen shown when the page opens and the compiler server
// is asleep. It is deliberately capped (SCREEN_SECONDS): long enough to explain
// the wait and make it feel shorter, never so long that someone is stuck
// staring at it for the full minute. After the cap, or when "Start coding" is
// pressed, it gives way to the small WarmupBanner, which keeps counting until
// the server is ready.
export const SCREEN_SECONDS = 20

const TIPS = [
  'JavaScript, TypeScript, HTML, CSS, JSON, SQL and YAML work right away, no server needed.',
  'Python, C++, Java and Ruby are checked by real compilers on a free server that naps when nobody is using it.',
  'Lintwick shows every syntax error in your code, not just the first one.',
  'Press Ctrl + Enter (⌘ + Enter on a Mac) to check your code straight away.',
  'Click any error card to jump to that line in the editor.',
]
const TIP_SECONDS = 5

export default function WarmupScreen({ elapsed, onDismiss }) {
  const buttonRef = useRef(null)
  const [leaving, setLeaving] = useState(false)

  // Focus the one action so keyboard users can leave with Enter/Space,
  // and let Escape dismiss too.
  useEffect(() => {
    buttonRef.current?.focus()
    const onKey = (e) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (elapsed >= SCREEN_SECONDS) close()
  }, [elapsed])

  function close() {
    setLeaving(true)
    setTimeout(onDismiss, 250) // matches the fade-out in main.css
  }

  const tip = TIPS[Math.floor(elapsed / TIP_SECONDS) % TIPS.length]
  const progress = Math.min(100, (elapsed / SCREEN_SECONDS) * 100)

  return (
    <div
      className={`warmup-screen ${leaving ? 'is-leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="warmup-title"
      aria-describedby="warmup-desc"
    >
      <div className="warmup-card">
        <div className="warmup-anim" aria-hidden="true">
          <span className="warmup-brace">{'{'}</span>
          <span className="warmup-dots"><i /><i /><i /></span>
          <span className="warmup-brace">{'}'}</span>
        </div>

        <h2 id="warmup-title" className="warmup-title">Starting the compiler server…</h2>
        <p id="warmup-desc" className="warmup-sub">
          This can take up to a minute the first time. You can start typing now:
          your Python, C++, Java and Ruby checks will run as soon as it's ready.
        </p>

        <div
          className="warmup-progress"
          role="progressbar"
          aria-label="Loading screen"
          aria-valuemin={0}
          aria-valuemax={SCREEN_SECONDS}
          aria-valuenow={Math.min(elapsed, SCREEN_SECONDS)}
        >
          <span style={{ width: `${progress}%` }} />
        </div>

        <p key={tip} className="warmup-tip" aria-live="polite">{tip}</p>

        <button ref={buttonRef} className="warmup-skip" onClick={close}>
          Start coding
        </button>
      </div>
    </div>
  )
}

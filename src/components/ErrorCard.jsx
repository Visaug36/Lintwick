import { useMemo, useState } from 'react'
import { classifyDiagnostic } from '../lib/errorKind.js'
import { explainDiagnostic } from '../lib/explain.js'
import { suggestFix } from '../lib/autofix.js'

export default function ErrorCard({
  index, diagnostic, code, language,
  beginner = false,
  onJumpTo, onRetry, onApplyFix,
}) {
  const lines      = code.split('\n')
  const lineText   = lines[(diagnostic.line ?? 1) - 1] ?? ''
  const col        = diagnostic.column ?? 0
  // Drop the line's leading indentation from the snippet (unless the error
  // points into it), so deeply nested lines don't push the code off the card.
  const indent     = Math.min(lineText.match(/^\s*/)[0].length, col)
  const before     = lineText.slice(indent, col)
  const token      = lineText.slice(col, col + 1) || ' '
  const after      = lineText.slice(col + 1)
  const num        = String(index + 1).padStart(2, '0')
  const isNetwork  = diagnostic.type === 'Network'
  const { kind, label: kindLabel } = classifyDiagnostic(diagnostic)

  const help = useMemo(() => explainDiagnostic(diagnostic, language), [diagnostic, language])
  const fix  = useMemo(() => suggestFix(diagnostic, language, code), [diagnostic, language, code])

  const [open, setOpen]     = useState(false)
  const [copied, setCopied] = useState(false)
  const showHelp = help && (beginner || open)

  const handleCopy = async (e) => {
    e.stopPropagation() // don't trigger the jump-to
    try {
      await navigator.clipboard.writeText(diagnostic.message)
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    } catch { /* permission denied */ }
  }

  const handleJump = () => {
    if (isNetwork) return // jumping to L1:0 is meaningless for network errors
    onJumpTo?.(diagnostic.line ?? 1, col)
  }

  const handleRetry = (e) => {
    e.stopPropagation()
    onRetry?.()
  }

  const handleFix = (e) => {
    e.stopPropagation()
    onApplyFix?.(fix)
  }

  const toggleHelp = (e) => {
    e.stopPropagation()
    setOpen(o => !o)
  }

  // In beginner mode the headline is the plain-English version, and the
  // compiler's own words move underneath.
  const headline = beginner && help ? help.simple : diagnostic.message

  return (
    // The whole card is clickable with a mouse; for keyboards and screen
    // readers the "Line N" button inside does the same jump, so the card
    // itself isn't a button wrapped around other buttons.
    <article
      className={`error-card kind-${kind}${isNetwork ? ' error-card--network' : ''}`}
      onClick={handleJump}
      role={isNetwork ? 'alert' : undefined}
      aria-label={isNetwork ? `Network error: ${diagnostic.message}` : `Error ${num}: ${headline}`}
    >
      <span className="error-num" aria-hidden="true">{num}</span>
      <div className="error-body">
        <div className="error-meta">
          <span className="error-kind">{kindLabel}</span>
          {!isNetwork && (
            <button
              className="error-loc"
              onClick={e => { e.stopPropagation(); handleJump() }}
              title="Go to this line in the editor"
            >
              Line {diagnostic.line}, col {col + 1}
            </button>
          )}
          {isNetwork && onRetry ? (
            <button
              className="error-retry-btn"
              onClick={handleRetry}
              title="Retry the syntax check"
            >
              ↻ Retry
            </button>
          ) : (
            <button
              className="error-copy-btn"
              onClick={handleCopy}
              title="Copy error message"
            >
              {copied ? '✓ Copied' : 'Copy'}
            </button>
          )}
        </div>
        <p className="error-message">{headline}</p>
        {beginner && help && (
          <p className="error-original">
            <span className="error-original-label">The checker says:</span> {diagnostic.message}
          </p>
        )}
        {!isNetwork && lineText.trim() && (
          <pre className="error-snippet" aria-label="Offending line">
            <span>{before}</span>
            <mark className="error-token">{token}</mark>
            <span>{after}</span>
          </pre>
        )}

        {(help || fix) && (
          <div className="error-actions">
            {help && !beginner && (
              <button
                className="error-help-toggle"
                onClick={toggleHelp}
                aria-expanded={open}
              >
                {open ? 'Hide help' : 'Explain this'}
              </button>
            )}
            {fix && (
              <button
                className="error-fix-btn"
                onClick={handleFix}
                title={fix.label}
              >
                <span className="error-fix-text">Fix it for me</span>
                <span className="error-fix-label">{fix.label}</span>
              </button>
            )}
          </div>
        )}

        {showHelp && (
          <div className="error-help" onClick={e => e.stopPropagation()}>
            <dl className="error-help-list">
              <dt>What it means</dt>
              <dd>{help.what}</dd>
              <dt>Why it happens</dt>
              <dd>{help.why}</dd>
              <dt>How to fix it</dt>
              <dd>{help.fix}</dd>
            </dl>
            {help.before && (
              <div className="error-example">
                <figure>
                  <figcaption>Before</figcaption>
                  <pre>{help.before}</pre>
                </figure>
                <figure>
                  <figcaption>After</figcaption>
                  <pre>{help.after}</pre>
                </figure>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  )
}

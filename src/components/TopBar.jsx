import { LANGUAGES } from '../checkers/index.js'
import { RUNNABLE, isRunnable } from '../runners/index.js'

export default function TopBar({
  language, onLanguageChange,
  errorCount,
  isDark, onToggleTheme,
  beginner, onToggleBeginner,
  onRun, isRunning, onStop,
}) {
  return (
    <header className="topbar">
      <div className="topbar-brand">
        <span className="brand-mark" aria-hidden="true">{'{ }'}</span>
        <h1 className="wordmark">Lintwick</h1>
        <p className="topbar-tagline">find every mistake, learn every fix</p>
      </div>

      <div className="topbar-right">
        <button
          className="beginner-toggle"
          role="switch"
          aria-checked={beginner}
          onClick={onToggleBeginner}
          title="Explain every mistake in plain English"
        >
          <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
          Beginner mode
        </button>

        <div className="lang-select-wrap">
          <select
            className="lang-select"
            value={language}
            onChange={e => onLanguageChange(e.target.value)}
            aria-label="Select language"
          >
            {LANGUAGES.map(l => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>
        </div>

        {errorCount > 0 && (
          <span
            className="error-badge"
            aria-label={`${errorCount} problem${errorCount > 1 ? 's' : ''}`}
          >
            <span className="error-badge-num">{errorCount}</span>
            <span className="error-badge-label">problem{errorCount > 1 ? 's' : ''}</span>
          </span>
        )}

        {isRunnable(language) ? (
          isRunning ? (
            <button className="run-button run-button-stop" onClick={onStop}>
              <span aria-hidden="true">■</span> Stop
            </button>
          ) : (
            <button className="run-button" onClick={onRun}>
              <span aria-hidden="true">▶</span> {RUNNABLE[language].label}
            </button>
          )
        ) : (
          <button
            className="run-button run-button-disabled"
            disabled
            title={RUNNABLE[language]?.reason ?? 'Not runnable'}
          >
            <span aria-hidden="true">▶</span> Run
          </button>
        )}

        <button
          className="theme-toggle"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to day mode' : 'Switch to night mode'}
          title={isDark ? 'Day mode' : 'Night mode'}
        >
          <span aria-hidden="true">{isDark ? '☀' : '☾'}</span>
        </button>
      </div>
    </header>
  )
}

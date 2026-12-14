import { topMistakes } from '../lib/mistakeStats.js'
import { LANGUAGES } from '../checkers/index.js'

const KIND_LABELS = {
  bracket: 'Brackets', indent: 'Indentation', missing: 'Missing symbol',
  string: 'Quotes', syntax: 'Other syntax', warning: 'Warnings',
}

const langLabel = (id) => LANGUAGES.find(l => l.id === id)?.label ?? id

// "My mistakes": a private, in-browser record of what kinds of mistake the
// student makes most, so they know what to watch for.
export default function StatsPane({ stats, onReset }) {
  if (!stats.spotted) {
    return (
      <div className="output-state">
        <p className="output-heading">No mistakes counted yet.</p>
        <p className="output-sub">
          As you write code, Lintwick counts the kinds of mistake you make and the ones you fix,
          so you can see what to watch out for. Mistakes in samples don't count, and nothing
          leaves your browser.
        </p>
      </div>
    )
  }

  const kinds = Object.entries(stats.byKind).sort((a, b) => b[1] - a[1])
  const max = kinds[0]?.[1] ?? 1
  const langs = Object.entries(stats.byLanguage).sort((a, b) => b[1] - a[1])
  const top = topMistakes(stats)

  return (
    <div className="stats">
      <div className="stats-totals">
        <div className="stats-total">
          <span className="stats-num">{stats.spotted}</span>
          <span className="stats-label">mistakes spotted</span>
        </div>
        <div className="stats-total">
          <span className="stats-num">{stats.fixed}</span>
          <span className="stats-label">fixed by you</span>
        </div>
      </div>

      <section className="stats-section" aria-labelledby="stats-kinds">
        <h3 id="stats-kinds" className="stats-heading">By kind</h3>
        <ul className="stats-bars">
          {kinds.map(([kind, n]) => (
            <li key={kind} className={`stats-bar kind-${kind}`}>
              <span className="stats-bar-label">{KIND_LABELS[kind] ?? kind}</span>
              <span className="stats-bar-track" aria-hidden="true">
                <span className="stats-bar-fill" style={{ width: `${Math.max(6, (n / max) * 100)}%` }} />
              </span>
              <span className="stats-bar-num">{n}</span>
            </li>
          ))}
        </ul>
      </section>

      {top.length > 0 && (
        <section className="stats-section" aria-labelledby="stats-top">
          <h3 id="stats-top" className="stats-heading">Your most common</h3>
          <ol className="stats-top">
            {top.map((t, i) => (
              <li key={i}>
                <span className="stats-top-text">{t.label}</span>
                <span className="stats-top-meta">{langLabel(t.language)} · {t.count}×</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {langs.length > 1 && (
        <p className="stats-langs">
          By language: {langs.map(([l, n]) => `${langLabel(l)} ${n}`).join(' · ')}
        </p>
      )}

      <div className="stats-footer">
        <span>Counting since {new Date(stats.since).toLocaleDateString()}. Kept only in this browser.</span>
        <button className="diag-export" onClick={onReset}>Reset</button>
      </div>
    </div>
  )
}

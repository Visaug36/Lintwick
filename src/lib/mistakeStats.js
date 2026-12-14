// "My mistake stats": which kinds of mistake a student makes most, and how
// many they've fixed. Everything stays in this browser (localStorage); nothing
// is sent anywhere.
//
// Counting rules, so the numbers mean something:
//   • A mistake counts once it has sat on screen for a few seconds without the
//     code changing (the app calls recordCheck again with settled: true), or
//     when "Fix it for me" is used on it. A half-typed line doesn't count.
//   • Mistakes in a loaded sample or classic don't count: those aren't yours.
//   • A counted mistake that disappears while the code is still there counts
//     as fixed.
import { classifyDiagnostic } from './errorKind.js'
import { explainDiagnostic } from './explain.js'

export const STATS_KEY = 'si:stats'

export function emptyStats() {
  return { v: 1, since: new Date().toISOString(), spotted: 0, fixed: 0, byKind: {}, byLanguage: {}, common: {} }
}

export function newSession() {
  return { prev: new Set(), counted: new Map(), ignore: new Set(), ignoreNext: false, language: null }
}

// Same message twice is two mistakes (#1, #2). The line number and line text
// are left out on purpose, so adding a line above, or editing the broken line
// without fixing it, doesn't look like a fix plus a new mistake.
function signatures(diagnostics, language) {
  const seen = new Map()
  return diagnostics.map(d => {
    const base = `${language}|${d.message}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return [`${base}#${n}`, d]
  })
}

/**
 * Feed one finished check into the stats. Returns the new stats object
 * (or the same one when nothing changed). `session` is updated in place.
 */
export function recordCheck(stats, session, { language, code, diagnostics, settled = false }) {
  if (session.language !== language) {
    session.prev = new Set(); session.counted = new Map(); session.ignore = new Set()
    session.language = language
  }
  if (!code?.trim()) {
    session.prev = new Set(); session.counted = new Map(); session.ignore = new Set()
    session.ignoreNext = false
    return stats
  }

  const real = (diagnostics ?? []).filter(d => d.type !== 'Network' && d.type !== 'Internal')
  const now = new Map(signatures(real, language))

  // A sample was just loaded. Wait for its first real result (not a
  // "server waking up" notice) and ignore everything in it.
  if (session.ignoreNext && real.length === 0 && (diagnostics ?? []).length > 0) return stats
  if (session.ignoreNext) {
    session.ignore = new Set(now.keys())
    session.ignoreNext = false
    session.prev = new Set(now.keys())
    return stats
  }

  let next = stats
  const bump = () => { if (next === stats) next = structuredClone(stats) }

  for (const [sig, d] of now) {
    if (!settled || session.ignore.has(sig) || session.counted.has(sig)) continue
    bump()
    const { kind } = classifyDiagnostic(d)
    const help = explainDiagnostic(d, language)
    const key = help?.id ?? String(d.message).slice(0, 80)
    next.spotted++
    next.byKind[kind] = (next.byKind[kind] ?? 0) + 1
    next.byLanguage[language] = (next.byLanguage[language] ?? 0) + 1
    const c = next.common[key] ?? { count: 0, language, label: help?.simple ?? String(d.message).slice(0, 80) }
    c.count++
    next.common[key] = c
    session.counted.set(sig, kind)
  }

  for (const sig of [...session.counted.keys()]) {
    if (now.has(sig)) continue
    bump()
    next.fixed++
    session.counted.delete(sig)
  }

  session.prev = new Set(now.keys())
  return next
}

export function topMistakes(stats, n = 3) {
  return Object.values(stats.common).sort((a, b) => b.count - a.count).slice(0, n)
}

export function loadStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY))
    if (raw?.v === 1) return { ...emptyStats(), ...raw }
  } catch { /* blocked storage or bad data */ }
  return emptyStats()
}

export function saveStats(stats) {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)) } catch { /* ignored */ }
}

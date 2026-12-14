// "Fix it for me": one-click fixes for a few simple, unambiguous mistakes.
//
// Each fix is deliberately conservative. When there is any doubt about where
// the fix belongs (a comment on the line, a bracket that may close on a later
// line, …) no fix is offered and the student fixes it by hand with the help
// text. Every fix is applied through the editor, so Ctrl/⌘+Z undoes it.
//
// A fix is { label, changes: [{ line, from, to, insert }] } where line is
// 1-based and from/to are 0-based columns on that line (to defaults to from).

const CLOSE = { '(': ')', '[': ']', '{': '}' }

function lineAt(code, n) { return code.split('\n')[n - 1] }

function endCol(text) { return text.replace(/\s+$/, '').length }

function indentOf(text) { return text.match(/^\s*/)[0].length }

function hasComment(text, marker) {
  // A comment marker outside quotes makes "end of line" ambiguous: skip.
  let quote = null
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue }
    if (text.startsWith(marker, i)) return true
  }
  return false
}

function count(text, ch) { return text.split(ch).length - 1 }

function nextCodeLine(code, n) {
  const lines = code.split('\n')
  for (let i = n; i < lines.length; i++) if (lines[i].trim()) return lines[i]
  return null
}

function prevCodeLine(code, n) {
  const lines = code.split('\n')
  for (let i = n - 2; i >= 0; i--) if (lines[i].trim()) return { line: i + 1, text: lines[i] }
  return null
}

const appendAtEnd = (line, text, insert, label) => {
  const at = endCol(text)
  return { label, changes: [{ line, from: at, to: at, insert }] }
}

const RULES = [
  // Python: missing colon after def / if / for / while / class / …
  {
    langs: ['python'], match: /^expected ':'/,
    fix(d, code) {
      const text = lineAt(code, d.line)
      if (!text || hasComment(text, '#')) return null
      if (!/^\s*(def|class|if|elif|else|for|while|try|except|finally|with)\b/.test(text)) return null
      if (text.trimEnd().endsWith(':')) return null
      return appendAtEnd(d.line, text, ':', `Add ":" at the end of line ${d.line}`)
    },
  },
  // Python: a bracket opened and never closed on a one-line statement
  {
    langs: ['python'], match: /'([(\[{])' was never closed/,
    fix(d, code, m) {
      const open = m[1], close = CLOSE[open]
      const text = lineAt(code, d.line)
      if (!text || hasComment(text, '#')) return null
      if (count(text, open) - count(text, close) !== 1) return null
      if (/[,+\-*/\\(\[{]\s*$/.test(text)) return null       // clearly continues on the next line
      const next = nextCodeLine(code, d.line)
      if (next && indentOf(next) > indentOf(text)) return null // looks like a multi-line call or list
      return appendAtEnd(d.line, text, close, `Add "${close}" at the end of line ${d.line}`)
    },
  },
  // Python 2 style print
  {
    langs: ['python'], match: /Missing parentheses in call to 'print'/,
    fix(d, code) {
      const text = lineAt(code, d.line)
      const m = text?.match(/^(\s*)print\s+(.+?)\s*$/)
      if (!m || hasComment(text, '#')) return null
      return { label: `Turn this into print(...)`, changes: [{ line: d.line, from: 0, to: text.length, insert: `${m[1]}print(${m[2]})` }] }
    },
  },
  // Python / JS / TS: a one-line string with no closing quote
  {
    langs: ['python', 'javascript', 'typescript'], match: /unterminated string literal|Unterminated string constant/i,
    fix(d, code) {
      const text = lineAt(code, d.line)
      const q = text?.[d.column]
      if (q !== '"' && q !== "'") return null
      const rest = text.slice(d.column + 1)
      if (rest.includes(q)) return null
      // Close the string before a trailing ) ; or , that clearly belong to the code
      const tail = rest.match(/[)\];,]*\s*$/)[0]
      const at = d.column + 1 + rest.length - tail.length
      return { label: `Add the closing ${q} on line ${d.line}`, changes: [{ line: d.line, from: at, to: at, insert: q }] }
    },
  },
  // JavaScript / TypeScript: two statements on one line
  {
    langs: ['javascript', 'typescript'], match: /Missing semicolon/,
    fix(d, code) {
      const text = lineAt(code, d.line)
      if (!text || d.column > text.length) return null
      const before = text.slice(0, d.column).replace(/\s+$/, '')
      return { label: `Add ";" on line ${d.line}`, changes: [{ line: d.line, from: before.length, to: before.length, insert: ';' }] }
    },
  },
  // C++: g++ points either at the end of the statement missing its ';', or at
  // the first token of the next statement. Handle both.
  {
    langs: ['cpp'], match: /expected (',' or )?';' before/,
    fix(d, code) {
      const here = lineAt(code, d.line)
      const target = here && d.column >= endCol(here)
        ? { line: d.line, text: here }
        : prevCodeLine(code, d.line)
      if (!target || hasComment(target.text, '//')) return null
      const t = target.text.trimEnd()
      if (/[;{}]$/.test(t) || t.trimStart().startsWith('#')) return null
      return appendAtEnd(target.line, target.text, ';', `Add ";" at the end of line ${target.line}`)
    },
  },
  // Java: javac points at the end of the statement itself
  {
    langs: ['java'], match: /^';' expected/,
    fix(d, code) {
      const text = lineAt(code, d.line)
      if (!text || hasComment(text, '//')) return null
      const t = text.trimEnd()
      if (/[;{}]$/.test(t)) return null
      return appendAtEnd(d.line, text, ';', `Add ";" at the end of line ${d.line}`)
    },
  },
  // Ruby: one missing `end` at the bottom
  {
    langs: ['ruby'], match: /unexpected end-of-input, expecting [`']end'/,
    fix(d, code) {
      const lines = code.split('\n')
      let last = lines.length
      while (last > 1 && !lines[last - 1].trim()) last--
      return { label: 'Add "end" at the bottom', changes: [{ line: last, from: lines[last - 1].length, to: lines[last - 1].length, insert: '\nend' }] }
    },
  },
  // JSON: a comma before } or ]
  {
    langs: ['json'], match: /Expected double-quoted property name/,
    fix(d, code) {
      const lines = code.split('\n')
      // Walk back from the error to the previous non-space character
      let ln = d.line, col = d.column - 1
      while (ln >= 1) {
        const text = lines[ln - 1]
        for (let c = Math.min(col, text.length - 1); c >= 0; c--) {
          if (/\s/.test(text[c])) continue
          if (text[c] !== ',') return null
          const after = code.split('\n')[d.line - 1].slice(d.column).trimStart()
          if (!after.startsWith('}') && !after.startsWith(']')) return null
          return { label: `Remove the extra comma on line ${ln}`, changes: [{ line: ln, from: c, to: c + 1, insert: '' }] }
        }
        ln--
        col = Infinity
      }
      return null
    },
  },
]

/** A safe one-click fix for this diagnostic, or null. */
export function suggestFix(diagnostic, language, code) {
  if (!diagnostic || !code || diagnostic.type === 'Network') return null
  for (const r of RULES) {
    if (!r.langs.includes(language)) continue
    const m = String(diagnostic.message ?? '').match(r.match)
    if (!m) continue
    try {
      const fix = r.fix(diagnostic, code, m)
      if (fix) return fix
    } catch { /* a fix must never break the card */ }
  }
  return null
}

/** Apply a fix to a string (used by tests; the app applies it through the editor). */
export function applyFixToText(code, fix) {
  const lines = code.split('\n')
  // Apply from the bottom up so earlier positions stay valid
  const changes = [...fix.changes].sort((a, b) => b.line - a.line || b.from - a.from)
  for (const c of changes) {
    const text = lines[c.line - 1]
    lines[c.line - 1] = text.slice(0, c.from) + c.insert + text.slice(c.to ?? c.from)
  }
  return lines.join('\n')
}

import { parse } from '@babel/parser'

// Babel's errorRecovery recovers only from a narrow set of errors and throws
// on everything else. To surface MULTIPLE errors per file, we retry: when
// parse throws, record the diagnostic, mask the offending line with whitespace,
// and re-parse. The loop bounds itself with MAX_ERRORS and stops if the error
// location doesn't advance (prevents infinite loops on unrecoverable code).
// Each iteration re-parses source we have deliberately damaged, so late
// iterations find fewer real bugs and more artifacts. Five is well past
// what a student can act on at once.
const MAX_ERRORS = 5

export function check(code) {
  if (!code.trim()) return []
  return runCheck(code, ['jsx'], 'Syntax')
}

export function runCheck(code, plugins, type) {
  const errors = []
  let working = code
  let lastKey = null
  // One diagnostic per line, at most. Re-parsing masked source makes the
  // parser rediscover the same break at shifting columns; those repeats are
  // artifacts of masking, not separate bugs. A genuine second bug on the
  // same line is rare, and losing it is much cheaper than showing five
  // diagnostics for one missing paren.
  const reportedLines = new Set()

  for (let iter = 0; iter < MAX_ERRORS; iter++) {
    try {
      // sourceType 'module' makes this strict by spec, which is what real
      // JavaScript does here — so no strictMode override and no allow*
      // escape hatches. Without them, octal literals, `with`, duplicate
      // parameter names and `delete x` all reported clean.
      //
      // allowAwaitOutsideFunction is not needed to keep top-level await
      // working: modules permit it natively.
      const ast = parse(working, {
        sourceType:    'module',
        plugins,
        errorRecovery: true,
      })
      // Collapse cascade WITHIN this parse iteration only.
      // ast.errors typically contains the parser flailing past one bad token
      // (same message, adjacent positions) — keep just the first.
      // Also drop semantic errors (already-declared identifiers, etc.) —
      // those aren't syntax bugs, and students learning syntax shouldn't
      // see "Identifier 'x' has already been declared" mixed in.
      const iterDiags = (ast.errors ?? [])
        .map(e => toDiag(e, type))
        .filter(d => !isSemanticError(d.message))
      for (const d of collapseCascade(iterDiags)) {
        if (reportedLines.has(d.line)) continue
        reportedLines.add(d.line)
        errors.push(d)
      }
      break
    } catch (err) {
      const diag = toDiag(err, type)
      const key = `${diag.line}:${diag.column}`
      if (key === lastKey) break // no progress → bail
      lastKey = key
      if (!reportedLines.has(diag.line)) {
        reportedLines.add(diag.line)
        errors.push(diag)
      }
      // First try masking ONLY the offending span — that lets the parser
      // potentially find another error later on the same line. Falls back
      // to whole-line masking when the span attempt makes no progress on
      // the next iteration (handled by the `key === lastKey` check above).
      const spanMasked = maskSpan(working, diag.line, diag.column)
      working = spanMasked ?? maskLine(working, diag.line)
      if (working === null) break
    }
  }

  return dedupeExact(errors)
}

// Babel surfaces a few binding/scope errors via errorRecovery that aren't
// syntax issues. Keep them out of student-facing diagnostics.
const SEMANTIC_PATTERNS = [
  /already been declared/i,
  /Cannot find module/i,
  /Cannot redeclare block-scoped/i,
]
function isSemanticError(msg) {
  return SEMANTIC_PATTERNS.some(rx => rx.test(msg))
}

function maskLine(code, lineNum) {
  const lines = code.split('\n')
  if (lineNum < 1 || lineNum > lines.length) return null
  lines[lineNum - 1] = ' '.repeat(lines[lineNum - 1].length)
  return lines.join('\n')
}

// Mask only the offending token's span instead of blanking the whole line.
// Lets the parser still see code BEFORE and AFTER the bad token, so a
// second distinct error on the same line can surface in the next iteration.
//
// Span heuristic: from the error column to the next whitespace, semicolon,
// or closing bracket. Never crosses a newline. Returns null if the span
// would be empty (caller falls back to maskLine to guarantee progress).
function maskSpan(code, lineNum, col) {
  const lines = code.split('\n')
  if (lineNum < 1 || lineNum > lines.length) return null
  const line = lines[lineNum - 1]
  if (col < 0 || col >= line.length) return null

  // Find the end of the bad token. Stop at the first whitespace,
  // statement-end, or closing bracket — whichever comes first.
  let end = col
  while (end < line.length && !/[\s;)\]}]/.test(line[end])) end++
  if (end === col) end = col + 1
  if (end - col >= line.length - col) return null  // would mask whole line; let caller fall back

  lines[lineNum - 1] = line.slice(0, col) + ' '.repeat(end - col) + line.slice(end)
  return lines.join('\n')
}

// Within one parse iteration, Babel's errorRecovery often emits the same
// message at adjacent positions — that's the parser flailing past a single
// bad token. Keep only the first; the rest are noise.
function collapseCascade(diags) {
  const out = []
  let lastMsg = null
  for (const d of diags) {
    if (d.message === lastMsg) continue
    out.push(d)
    lastMsg = d.message
  }
  return out
}

// Across the full result list, drop only literal (line, col, message) repeats.
// Same message at different lines = different bugs; keep both.
function dedupeExact(errors) {
  const seen = new Set()
  return errors.filter(e => {
    const k = `${e.line}:${e.column}:${e.message}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

function toDiag(err, type) {
  const loc = err.loc ?? { line: 1, column: 0 }
  return {
    line:     loc.line   ?? 1,
    column:   loc.column ?? 0,
    severity: 'error',
    message:  (err.message || String(err)).replace(/\s*\(\d+:\d+\)\s*$/, ''),
    type,
  }
}

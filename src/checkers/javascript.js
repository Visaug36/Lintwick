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

// Iterations are budgeted separately from reported errors. They are not the
// same thing: an iteration can end up reporting nothing, because the parser
// rediscovered a line we have already reported. Tying the loop bound to
// MAX_ERRORS meant those barren iterations consumed the budget and genuine
// errors further down the file were never reached.
const MAX_ITERATIONS = 12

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

  for (let iter = 0; iter < MAX_ITERATIONS && errors.length < MAX_ERRORS; iter++) {
    try {
      // sourceType 'module' makes this strict by spec, which is what real
      // JavaScript does here. Dropping the old strictMode:false override is
      // what lets octal literals, `with`, duplicate parameter names and
      // `delete x` be reported at all — they were all silently clean before.
      //
      // allowReturnOutsideFunction is the one exception, and it is a product
      // decision rather than a correctness one. A bare top-level `return` is
      // genuinely invalid, but people paste fragments lifted from inside a
      // function all the time, and flagging that is noise about how the
      // snippet was pasted rather than about the code. Strictness everywhere
      // else is unaffected — this flag only governs return placement.
      //
      // allowAwaitOutsideFunction is deliberately NOT set: modules permit
      // top-level await natively, so it would buy nothing.
      const ast = parse(working, {
        sourceType:    'module',
        plugins,
        errorRecovery: true,
        allowReturnOutsideFunction: true,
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

      const isFirstOnLine = !reportedLines.has(diag.line)
      if (isFirstOnLine) {
        reportedLines.add(diag.line)
        errors.push(diag)
      }

      // How much to blank depends on whether this line is new.
      //
      // First error on a line: mask just the offending span, which leaves the
      // rest of that line intact so the following parse still sees its
      // brackets. Blanking the whole line can delete an opening brace and
      // manufacture imbalance errors further down.
      //
      // Repeat on a line already reported: the parser is flailing at the same
      // break, and masking one token at a time would rediscover it for every
      // remaining iteration — which is exactly how errors later in the file
      // got starved out. Blank the line outright to guarantee progress.
      const masked = isFirstOnLine
        ? (maskSpan(working, diag.line, diag.column) ?? maskLine(working, diag.line))
        : maskLine(working, diag.line)
      if (masked === null) break
      working = masked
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
//
// The position check is the whole point. Matching on message text alone
// silently discarded real bugs: three functions each with duplicate parameter
// names produce "Argument name clash." three times, on three different lines,
// and only the first survived.
function collapseCascade(diags) {
  const out = []
  let last = null
  for (const d of diags) {
    if (last && d.message === last.message && d.line === last.line) continue
    out.push(d)
    last = d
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

# Lintwick Run + Accuracy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix eight reproduced syntax-checker defects, then add a Run panel that executes JavaScript, TypeScript, Python, SQL and HTML in the browser.

**Architecture:** Part A edits the existing `src/checkers/` modules in place — no new files, no new dependencies. Part B adds a parallel `src/runners/` directory that mirrors `src/checkers/`, with each runner exporting the same `run(code, stdin)` interface; heavy runtimes (Pyodide, sql.js, sucrase) load from CDN via dynamic `import()` on first use, so `package.json` is never touched.

**Tech Stack:** React 18, Vite 5, Vitest 4, `@babel/parser`, css-tree, node-sql-parser, js-yaml. Part B adds Pyodide 0.26.4, sql.js 1.11.0 and sucrase 3.35.0 — all loaded from CDN at runtime, none installed.

---

## Environment setup — read this first

**There is no `npm` on this machine.** A working Node lives in the Playwright
cache. Before running anything, in every shell:

```bash
export PATH="/Users/naramalawar36/Library/Caches/ms-playwright-go/1.50.1:$PWD/node_modules/.bin:$PATH"
```

Verify with `node -v` (expect `v22.13.1`) and `vitest --version`.

Consequences you must respect:

- **Never add a dependency to `package.json`.** You cannot install it, and it
  would first execute during a Cloudflare production build.
- Run tests with `vitest run`, not `npm test`.
- Debug probes must run **through vitest**, not bare `node` — plain Node
  resolves CommonJS interop differently and `node-sql-parser`'s named exports
  fail outside Vite.
- Vitest swallows `console.log`. To see probe output, write to a file with
  `writeFileSync` and `cat` it afterwards.

**Baseline before you start:** `vitest run` → **9 files, 29 tests, all passing.**
This must stay true after every task.

---

## File structure

### Part A — modified in place

| File | Change |
|---|---|
| `src/checkers/javascript.js` | Delete `scanBracketBalance`; tighten parser options; line-dedupe the retry loop |
| `src/checkers/sql.js` | Read `err.location.start` for position |
| `src/checkers/css.js` | Replace the `NESTING_HINT` regex with a depth-aware scan |
| `src/checkers/python.js` | **Delete** — dead code |
| `README.md` | Correct the Python section, architecture tree, and stack line |
| `tests/accuracy.test.js` | **Create** — regression tests for A1–A4, A6 |

### Part A — in the `code-sandbox` repo

| File | Change |
|---|---|
| `runners/syntax/java.js` | Drop `-Xlint:all`, filter to errors |

### Part B — created

| File | Responsibility |
|---|---|
| `src/runners/index.js` | `RUNNABLE` registry, `runCode()` dispatch, `isRunnable()` |
| `src/runners/_sandboxWorker.js` | Worker body: executes JS, captures console |
| `src/runners/javascript.js` | Spawns the worker, enforces the timeout |
| `src/runners/typescript.js` | Strips types via sucrase, delegates to `javascript.js` |
| `src/runners/python.js` | Lazy Pyodide init, stdout/stderr capture |
| `src/runners/sql.js` | Lazy sql.js init, executes statements, tabulates rows |
| `src/runners/html.js` | Builds the `srcdoc` for the preview iframe |
| `src/hooks/useRunner.js` | Run state: running / result / error, cancellation |
| `src/components/OutputPane.jsx` | Renders a `RunResult` |
| `tests/runners.test.js` | Runner unit tests |

### Part B — modified

| File | Change |
|---|---|
| `src/components/ResultsPane.jsx` | Add `Problems | Output` tabs |
| `src/components/TopBar.jsx` | Add the Run button |
| `src/App.jsx` | Wire `useRunner`, stdin state, tab state |
| `src/styles/main.css` | Styles for tabs, Run button, output |

---

# PART A — Accuracy

## Task 1: Delete `scanBracketBalance` — spec A1 (regex false positives)

**Files:**
- Modify: `src/checkers/javascript.js`
- Test: `tests/accuracy.test.js` (create)

**Why:** `scanBracketBalance` declares a `'regex'` scanner mode that no code path
ever enters, so regex literals are scanned as code and their brackets counted.
It was added because "Babel occasionally accepts unbalanced brackets in
errorRecovery mode" — that was tested and is false. Babel throws on every
unbalanced case, including `unclosed regex` → `Unterminated regular expression.`

- [ ] **Step 1: Write the failing test**

Create `tests/accuracy.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { check as js } from '../src/checkers/javascript.js'

describe('A1: regex literals are not scanned as code', () => {
  it('accepts a brace inside a regex character class', async () => {
    expect(await js('const re = /[{]/;\nconsole.log(re);')).toEqual([])
  })

  it('accepts a paren inside a regex character class', async () => {
    expect(await js('const re = /[)]/;\nconsole.log(re);')).toEqual([])
  })

  it('accepts an escaped brace in a regex passed to replace', async () => {
    expect(await js('"a".replace(/\\{/g, "");')).toEqual([])
  })

  it('still reports genuinely unbalanced brackets', async () => {
    const d = await js('function f() {\n  return 1;\n')
    expect(d.length).toBeGreaterThanOrEqual(1)
  })

  it('still reports an unterminated regex', async () => {
    const d = await js('const r = /[a-z')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/Unterminated/i)
  })
})
```

- [ ] **Step 2: Run it and confirm it fails**

```bash
vitest run tests/accuracy.test.js
```

Expected: the first three tests FAIL with diagnostics like
`Unexpected ']' — no matching '['`. The last two PASS.

- [ ] **Step 3: Delete the scanner and its call site**

In `src/checkers/javascript.js`, delete this block from `runCheck`:

```js
  // Defense in depth: Babel occasionally accepts unbalanced brackets in
  // errorRecovery mode (esp. inside template literals or regex). If the
  // checker came up clean but a hand-rolled bracket scan disagrees, surface
  // the imbalance so students see it.
  if (errors.length === 0) {
    const imbalance = scanBracketBalance(code)
    if (imbalance) errors.push(imbalance)
  }
```

Then delete the entire `scanBracketBalance` function — from its comment header
`// String/comment/template/regex aware bracket-balance scan.` down to the
closing `}` before `// Babel surfaces a few binding/scope errors`.

- [ ] **Step 4: Run the new tests and the full suite**

```bash
vitest run tests/accuracy.test.js && vitest run
```

Expected: `tests/accuracy.test.js` all PASS. Full suite: **10 files, 34 tests**,
all passing.

- [ ] **Step 5: Commit**

```bash
git add src/checkers/javascript.js tests/accuracy.test.js
git commit -m "Stop scanning regex literals as code

scanBracketBalance declared a 'regex' mode that no code path ever entered, so
brackets inside a character class were counted as real. /[{]/ reported
\"Unexpected ']' — no matching '['\" on correct code.

Deleted rather than fixed. It existed on the premise that Babel accepts
unbalanced brackets under errorRecovery; that was tested and is false — Babel
throws on missing braces, parens, brackets, template \${, and unterminated
regexes alike. Implementing the missing regex mode would mean hand-rolling
regex-vs-division disambiguation, which needs tokenizer context Babel already
has."
```

---

## Task 2: Enable strict mode — spec A2 (silent false negatives)

**Files:**
- Modify: `src/checkers/javascript.js`
- Test: `tests/accuracy.test.js`

**Why:** `sourceType: 'module'` means real JavaScript is always strict, but
`strictMode: false` plus three `allow*` flags suppressed that. Four invalid
programs reported clean.

- [ ] **Step 1: Write the failing test**

Append to `tests/accuracy.test.js`:

```js
describe('A2: strict-mode violations are reported', () => {
  it('reports a legacy octal literal', async () => {
    const d = await js('const perm = 0755;')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/octal/i)
  })

  it('reports a with statement', async () => {
    const d = await js('with (Math) { var x = PI; }')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/with/i)
  })

  it('reports duplicate parameter names', async () => {
    const d = await js('function f(a, a) { return a; }')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/clash|duplicate/i)
  })

  it('reports deleting a local variable', async () => {
    const d = await js('var x = 1; delete x;')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/delet/i)
  })

  it('reports top-level return, which is invalid in a module', async () => {
    const d = await js('return 42;')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/return/i)
  })

  it('still accepts top-level await, which modules permit', async () => {
    expect(await js('const r = await fetch("/x");')).toEqual([])
  })

  it('still accepts import statements', async () => {
    expect(await js('import x from "y";')).toEqual([])
  })

  it('still filters redeclaration, which is semantic not syntactic', async () => {
    expect(await js('const x = 1; const x = 2')).toEqual([])
  })
})
```

- [ ] **Step 2: Run it and confirm it fails**

```bash
vitest run tests/accuracy.test.js
```

Expected: the first five FAIL (they return `[]`). The last three PASS.

- [ ] **Step 3: Tighten the parser options**

In `src/checkers/javascript.js`, replace the `parse` call inside `runCheck`:

```js
      const ast = parse(working, {
        sourceType:    'module',
        plugins,
        errorRecovery: true,
        strictMode:    false,
        allowReturnOutsideFunction:  true,
        allowAwaitOutsideFunction:   true,
        allowImportExportEverywhere: true,
      })
```

with:

```js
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
```

- [ ] **Step 4: Run the new tests and the full suite**

```bash
vitest run tests/accuracy.test.js && vitest run
```

Expected: all of `tests/accuracy.test.js` PASS. Full suite still passes —
in particular `tests/javascript.test.js`'s `valid duplicate const (filtered)`
and `top-level await` fixtures, both verified to still behave.

- [ ] **Step 5: Commit**

```bash
git add src/checkers/javascript.js tests/accuracy.test.js
git commit -m "Parse JavaScript as the strict module it claims to be

sourceType was already 'module', which is strict by spec, but strictMode:false
and three allow* flags cancelled that out. Four invalid programs reported
clean: legacy octal 0755, a with statement, function f(a, a), and delete on a
local. All four are now caught, with Babel's own wording.

Behaviour change: top-level 'return 42;' now reports \"'return' outside of
function.\" That is correct — return outside a function is invalid JavaScript —
though someone pasting a fragment from inside a function will see a new error.
Taken deliberately; staying quiet to look lenient is the bug being fixed.

Verified top-level await, import, JSX, classes and private fields all still
parse clean, and that redeclaration stays filtered as semantic."
```

---

## Task 3: Stop one bug reporting as five (spec A3)

**Files:**
- Modify: `src/checkers/javascript.js`
- Test: `tests/accuracy.test.js`

**Why:** `function f() {\n  if (x { return 1; }\n  return 2;\n}` has one missing
`)` and reports 5 errors — three on line 2, at columns 8, 10 and 17. The
mask-and-retry loop re-parses mutilated source, and the parser rediscovers the
same break at shifting columns. `collapseCascade` only dedupes identical
messages inside a single parse, so it never sees these.

- [ ] **Step 1: Write the failing test**

Append to `tests/accuracy.test.js`:

```js
describe('A3: masking artifacts do not become extra errors', () => {
  it('reports one missing paren once, not five times', async () => {
    const d = await js('function f() {\n  if (x { return 1; }\n  return 2;\n}\nconsole.log(f());')
    expect(d.length).toBeLessThanOrEqual(2)
    const online2 = d.filter(x => x.line === 2)
    expect(online2.length).toBe(1)
  })

  it('still finds genuinely separate bugs on separate lines', async () => {
    const d = await js('const a = "x\nconst b = ;\nconst c = ]')
    expect(d.length).toBeGreaterThanOrEqual(2)
    expect(new Set(d.map(x => x.line)).size).toBeGreaterThanOrEqual(2)
  })

  it('never reports two diagnostics on the same line', async () => {
    const d = await js('function f() {\n  if (x { if (y { return 1; }\n}')
    const byLine = {}
    for (const x of d) byLine[x.line] = (byLine[x.line] ?? 0) + 1
    expect(Math.max(...Object.values(byLine), 0)).toBeLessThanOrEqual(1)
  })
})
```

- [ ] **Step 2: Run it and confirm it fails**

```bash
vitest run tests/accuracy.test.js
```

Expected: the first and third FAIL (5 diagnostics, 3 of them on line 2).

- [ ] **Step 3: Lower the cap and dedupe by line**

In `src/checkers/javascript.js`, change the constant:

```js
const MAX_ERRORS = 20
```

to:

```js
// Each iteration re-parses source we have deliberately damaged, so late
// iterations find fewer real bugs and more artifacts. Five is well past
// what a student can act on at once.
const MAX_ERRORS = 5
```

Then in `runCheck`, replace the whole loop body. Change:

```js
export function runCheck(code, plugins, type) {
  const errors = []
  let working = code
  let lastKey = null
```

to:

```js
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
```

Inside the `try` block, change:

```js
      errors.push(...collapseCascade(iterDiags))
      break
```

to:

```js
      for (const d of collapseCascade(iterDiags)) {
        if (reportedLines.has(d.line)) continue
        reportedLines.add(d.line)
        errors.push(d)
      }
      break
```

Inside the `catch` block, change:

```js
      if (key === lastKey) break // no progress → bail
      lastKey = key
      errors.push(diag)
```

to:

```js
      if (key === lastKey) break // no progress → bail
      lastKey = key
      if (!reportedLines.has(diag.line)) {
        reportedLines.add(diag.line)
        errors.push(diag)
      }
```

- [ ] **Step 4: Run the new tests and the full suite**

```bash
vitest run tests/accuracy.test.js && vitest run
```

Expected: all PASS. `tests/javascript.test.js`'s
`returns multiple distinct diagnostics for multi-bug input` still passes — it
asserts diagnostics land on ≥2 *different* lines, which this change preserves.

- [ ] **Step 5: Commit**

```bash
git add src/checkers/javascript.js tests/accuracy.test.js
git commit -m "Report one diagnostic per line instead of a masking cascade

A single missing paren produced five diagnostics, three of them on the same
line at columns 8, 10 and 17. The retry loop masks the offending span and
re-parses to find further bugs, but the parser then rediscovers the same break
at a shifted column. collapseCascade only dedupes identical messages within one
parse, so it never saw these.

Now each line contributes at most one diagnostic, and MAX_ERRORS drops from 20
to 5. Multi-error discovery survives for genuinely separate bugs on separate
lines, which is the feature the loop exists for."
```

---

## Task 4: Fix SQL line and column numbers (spec A4)

**Files:**
- Modify: `src/checkers/sql.js`
- Test: `tests/accuracy.test.js`

**Why:** An error on line 3 reports `L1:0`. The code regexes the *message* for
`Line:` / `col`, but node-sql-parser carries position on
`err.location.start.{line,column}`. Verified: for
`SELECT id\nFROM users\nWHERE ORDER BY name;` the parser reports
`{"start":{"offset":33,"line":3,"column":13}}` while the message text contains
no position at all.

- [ ] **Step 1: Write the failing test**

Append to `tests/accuracy.test.js`:

```js
import { check as sql } from '../src/checkers/sql.js'

describe('A4: SQL reports the real position', () => {
  it('points at line 3 for an error on line 3', async () => {
    const d = await sql('SELECT id\nFROM users\nWHERE ORDER BY name;')
    expect(d.length).toBe(1)
    expect(d[0].line).toBe(3)
  })

  it('points at line 1 for an error on line 1', async () => {
    const d = await sql('SELCT 1;')
    expect(d.length).toBe(1)
    expect(d[0].line).toBe(1)
  })

  it('reports a non-zero column when the parser gives one', async () => {
    const d = await sql('SELECT id\nFROM users\nWHERE ORDER BY name;')
    expect(d[0].column).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 2: Run it and confirm it fails**

```bash
vitest run tests/accuracy.test.js
```

Expected: the line-3 and column tests FAIL — actual is `line: 1, column: 0`.

- [ ] **Step 3: Read the structured location**

In `src/checkers/sql.js`, replace the `catch` block:

```js
  } catch (err) {
    const raw   = (err.message || String(err)).split('\n')[0]
    const lineM = raw.match(/Line[:\s]+(\d+)/i) || raw.match(/line (\d+)/i)
    const colM  = raw.match(/col(?:umn)?[:\s]+(\d+)/i)

    return [{
      line:     lineM ? parseInt(lineM[1]) : 1,
      column:   colM  ? Math.max(0, parseInt(colM[1]) - 1) : 0,
      severity: 'error',
      message:  humanizeSqlMessage(raw),
      type:     'Parse',
    }]
  }
```

with:

```js
  } catch (err) {
    const raw = (err.message || String(err)).split('\n')[0]

    // node-sql-parser is PEG.js-generated and carries the real position on
    // err.location; the message text usually has none, which is why every
    // error used to land on line 1. Prefer the structured field and keep the
    // message scrape only as a fallback for other error shapes.
    const start = err.location?.start
    const lineM = raw.match(/Line[:\s]+(\d+)/i) || raw.match(/line (\d+)/i)
    const colM  = raw.match(/col(?:umn)?[:\s]+(\d+)/i)

    const line = start?.line ?? (lineM ? parseInt(lineM[1]) : 1)
    const column = start
      ? Math.max(0, start.column - 1)
      : (colM ? Math.max(0, parseInt(colM[1]) - 1) : 0)

    return [{
      line,
      column,
      severity: 'error',
      message:  humanizeSqlMessage(raw),
      type:     'Parse',
    }]
  }
```

- [ ] **Step 4: Run the new tests and the full suite**

```bash
vitest run tests/accuracy.test.js && vitest run
```

Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add src/checkers/sql.js tests/accuracy.test.js
git commit -m "Read SQL error position from err.location

Every SQL diagnostic reported line 1, column 0. The checker scraped the message
text for 'Line:' and 'col', but node-sql-parser puts the position on
err.location.start and usually leaves it out of the message entirely — so the
regexes never matched and the defaults always won.

An error on line 3 now reports line 3. The message scrape stays as a fallback."
```

---

## Task 5: Stop plain CSS loading the WASM parser (spec A6)

**Files:**
- Modify: `src/checkers/css.js`
- Test: `tests/accuracy.test.js`

**Why:** `NESTING_HINT` is `/^\s*&|^\s*[.#][\w-]+\s*\{[^}]*[.#]/m`. Against
`.a { color: #fff }` the second alternative matches — `.a`, then `{`, then any
non-`}` text, then the `#` of the hex colour. Confirmed: `.a { color: #fff; }`
and `.btn { background: #0af; }` both route to lightningcss, while
`body { margin: 0; }` correctly uses css-tree. That loads ~500 KB of WASM
unnecessarily and silently changes which diagnostics appear.

- [ ] **Step 1: Write the failing test**

Append to `tests/accuracy.test.js`:

```js
import { hasNestedRule } from '../src/checkers/css.js'

describe('A6: nesting detection', () => {
  it('does not treat a hex colour as nesting', () => {
    expect(hasNestedRule('.a { color: #fff; }')).toBe(false)
    expect(hasNestedRule('.btn { background: #0af; border: 1px solid #333; }')).toBe(false)
  })

  it('does not treat a plain rule as nesting', () => {
    expect(hasNestedRule('body { margin: 0; }')).toBe(false)
  })

  it('detects a genuinely nested rule', () => {
    expect(hasNestedRule('.card { .inner { color: red; } }')).toBe(true)
  })

  it('ignores braces inside strings and comments', () => {
    expect(hasNestedRule('.a { content: "{"; }')).toBe(false)
    expect(hasNestedRule('.a { /* { */ color: red; }')).toBe(false)
  })
})
```

- [ ] **Step 2: Run it and confirm it fails**

```bash
vitest run tests/accuracy.test.js
```

Expected: FAIL with `hasNestedRule is not a function`.

- [ ] **Step 3: Replace the regex with a depth-aware scan**

In `src/checkers/css.js`, delete this line:

```js
const NESTING_HINT    = /^\s*&|^\s*[.#][\w-]+\s*\{[^}]*[.#]/m
```

and add this exported function immediately after the `MODERN_AT_RULES` constant:

```js
// True when the source contains a rule opened inside another rule — real CSS
// Nesting, which css-tree does not understand.
//
// This was a regex, /^\s*&|^\s*[.#][\w-]+\s*\{[^}]*[.#]/m, whose second
// alternative matched any selector followed by a block containing '.' or '#'.
// A hex colour satisfies that, so `.a { color: #fff }` was treated as nested
// and routed to the 500 KB WASM parser. Nesting is a structural property, so
// detect it structurally: walk the source and look for a '{' at depth ≥ 1,
// skipping strings and comments the way checkStructuralBalance does.
export function hasNestedRule(code) {
  if (/^\s*&/m.test(code)) return true

  let depth = 0
  let inStr = null
  let inComment = false

  for (let i = 0; i < code.length; i++) {
    const c = code[i]
    const n = code[i + 1] ?? ''

    if (inComment) {
      if (c === '*' && n === '/') { inComment = false; i++ }
      continue
    }
    if (inStr) {
      if (c === '\\') { i++; continue }
      if (c === inStr) inStr = null
      continue
    }
    if (c === '/' && n === '*') { inComment = true; i++; continue }
    if (c === '"' || c === "'") { inStr = c; continue }

    if (c === '{') {
      if (depth >= 1) return true
      depth++
    } else if (c === '}') {
      if (depth > 0) depth--
    }
  }
  return false
}
```

Then change the routing line in `check`:

```js
  const useModern = MODERN_AT_RULES.test(code) || NESTING_HINT.test(code)
```

to:

```js
  const useModern = MODERN_AT_RULES.test(code) || hasNestedRule(code)
```

- [ ] **Step 4: Run the new tests and the full suite**

```bash
vitest run tests/accuracy.test.js && vitest run
```

Expected: all PASS, including the existing `tests/css.test.js`.

- [ ] **Step 5: Commit**

```bash
git add src/checkers/css.js tests/accuracy.test.js
git commit -m "Detect CSS nesting structurally instead of by regex

NESTING_HINT matched any selector whose block contained a '.' or '#', so a hex
colour was enough: '.a { color: #fff }' was classed as modern CSS and routed to
the ~500 KB lightningcss WASM path, skipping css-tree's error reporting and
changing which diagnostics appeared for ordinary stylesheets.

Nesting is structural, so hasNestedRule now walks the source for a '{' at depth
≥ 1, skipping strings and comments the way checkStructuralBalance already does.
Exported so the behaviour is directly testable."
```

---

## Task 6: Delete dead Python checker (spec A7)

**Files:**
- Delete: `src/checkers/python.js`

**Why:** 239 lines, unreferenced. Python became a remote language; neither
`_worker.js`'s `LOADERS` nor `index.js`'s `FALLBACK_LOADERS` includes it.

- [ ] **Step 1: Prove nothing imports it**

```bash
grep -rn "checkers/python\|from './python" src/ tests/ --include=*.js --include=*.jsx
```

Expected: **no output.** If anything prints, stop and reassess — do not delete.

- [ ] **Step 2: Delete the file**

```bash
git rm src/checkers/python.js
```

- [ ] **Step 3: Run the full suite and a production build**

```bash
vitest run && vite build
```

Expected: 29+ tests pass, build succeeds.

- [ ] **Step 4: Commit**

```bash
git commit -m "Delete the unreferenced Python checker

Python moved to the backend, where CPython's own compile() reports errors that
a hand-rolled walker cannot match. The 239-line local checker stayed behind but
nothing imports it — it is in neither _worker.js's LOADERS nor index.js's
FALLBACK_LOADERS. Verified by grep before removal."
```

---

## Task 7: Quieten the Java checker — spec A5 (`code-sandbox` repo)

**Files:**
- Modify: `~/Claude/code-sandbox/runners/syntax/java.js`

**Why:** A correct Java program using raw types returns 3 diagnostics from the
live backend — `[rawtypes] found raw type: List` and two more. `-Xlint:all`
maximises warnings and `parseJavac` never filters by severity. The C++ runner
already filters to `severity === 'error'`; Java does not.

- [ ] **Step 1: Confirm the current behaviour against the live service**

```bash
cd ~/Claude/code-sandbox
curl -s -m 90 -X POST https://syntax-checker-backend-mhpo.onrender.com/check \
  -H 'content-type: application/json' \
  -d '{"language":"java","code":"import java.util.*;\npublic class Main {\n  public static void main(String[] a) {\n    List raw = new ArrayList();\n    raw.add(\"x\");\n  }\n}\n"}'
```

Expected: three `"severity":"warning"` diagnostics on valid code.

- [ ] **Step 2: Drop the lint flag and filter to errors**

In `runners/syntax/java.js`, replace the whole file body after the imports:

```js
// javac with -d /tmp emits class files into tmpfs (then discarded with the
// container). This is parse-and-type-check only; nothing executes.
//
// No -Xlint. It surfaced warnings like "[rawtypes] found raw type: List" on
// programs that compile perfectly, which read as three errors in a tool whose
// whole claim is telling you what is broken. Warnings are filtered out for the
// same reason the C++ runner passes -w: this is a syntax checker, not a linter.
export default async ({ code }) => {
  const result = await dockerRun({
    files: { 'Main.java': code },
    cmd: ['sh', '-c',
      'mkdir -p /tmp/out && javac -d /tmp/out /code/Main.java 2>&1',
    ],
    timeoutMs: 10000,
  })
  const diagnostics = parseJavac(result.stdout + result.stderr)
    .filter(d => d.severity === 'error')
  return {
    diagnostics,
    raw:         result.stdout + result.stderr,
    timedOut:    result.timedOut,
  }
}
```

- [ ] **Step 3: Verify locally in host mode**

```bash
export PATH="/Users/naramalawar36/Library/Caches/ms-playwright-go/1.50.1:$PATH"
(SANDBOX_MODE=host LOG_PATH=/tmp/j.log PORT=4131 node server.js &) ; sleep 3
echo "--- valid Java, expect [] ---"
curl -s -m 60 -X POST http://localhost:4131/check -H 'content-type: application/json' \
  -d '{"language":"java","code":"import java.util.*;\npublic class Main {\n  public static void main(String[] a) {\n    List raw = new ArrayList();\n    raw.add(\"x\");\n  }\n}\n"}'
echo; echo "--- broken Java, expect 1 error ---"
curl -s -m 60 -X POST http://localhost:4131/check -H 'content-type: application/json' \
  -d '{"language":"java","code":"public class Main { public static void main(String[] a) { int x = 5 } }"}'
pkill -f "node server.js"
```

Expected: `{"diagnostics":[], ...}` for the valid program, and one
`"severity":"error"` diagnostic for the broken one.

Note this requires a JDK on the host. If `javac` is missing, the valid case
returns a spawn error instead — in that case skip to Step 4 and verify against
the deployed service after pushing.

- [ ] **Step 4: Commit and push**

```bash
git add runners/syntax/java.js
git commit -m "Stop reporting javac warnings as problems

-Xlint:all plus no severity filter meant a Java program that compiles cleanly
returned three diagnostics — [rawtypes] and [unchecked] notes about raw type
usage. In a tool whose entire output is a list of what is wrong, those read as
three errors.

Dropped the lint flag and filtered to severity === 'error', matching what the
C++ runner already does with -w."
git push origin main
```

- [ ] **Step 5: Verify the deploy**

Wait for Render to rebuild, then re-run the Step 1 curl.
Expected: `{"diagnostics":[], ...}`.

---

## Task 8: Correct the README (spec A8)

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Find the stale claims**

```bash
grep -n "Python\|css-tree\|checkers/" README.md
```

- [ ] **Step 2: Fix all three**

1. **Python section** — it describes a hand-rolled Python 3 walker that no
   longer exists. Replace that paragraph with exactly:

> **Python** is checked by CPython itself. The code-sandbox service feeds the
> source to Python's built-in `compile()`, so the errors reported are precisely
> the ones CPython reports — including indentation and tab/space mixing, which
> a hand-written parser tends to get wrong. `compile()` stops at the first
> error, so the service masks the offending line and recompiles, up to ten
> times, to surface more than one problem per file.

2. **Architecture tree** — add the missing entries:

```
src/
├── App.jsx                 # Main component, editor lifecycle, state
├── editor/setup.js         # CodeMirror 6 factory (language + theme compartments)
├── hooks/useChecker.js     # Debounced, sequence-guarded check dispatch
├── lib/exportReport.js     # Markdown report builder + download helper
├── styles/main.css         # All styling
├── checkers/
│   ├── index.js            # Registry, language detection, samples
│   ├── _worker.js          # Web Worker host for the local checkers
│   ├── _remote.js          # Backend client for Python/C++/Java/Ruby
```

3. **Stack line** — it credits css-tree alone. CSS uses css-tree for classic
   stylesheets and lightningcss-wasm for modern syntax (`@container`, `@layer`,
   nesting), loaded only when needed.

- [ ] **Step 3: Verify no stale claims remain**

```bash
grep -n "walker\|eight languages\|Syntax Inspector" README.md
```

Expected: no output.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "Correct three stale README claims

The Python section still described the hand-rolled walker that was deleted when
Python moved to the backend; the architecture tree omitted _remote.js,
_worker.js, hooks/, lib/ and styles/; and the stack line credited css-tree
without mentioning that modern CSS goes through lightningcss-wasm."
```

---

## Checkpoint: Part A complete

- [ ] **Run the full suite and build**

```bash
vitest run && vite build
```

Expected: all tests pass; build succeeds.

- [ ] **Push and confirm the deploy**

```bash
git push origin main
```

Then wait for Cloudflare and check https://lintwick.pages.dev loads and its
main asset returns 200.

---

# PART B — Execution

## Task 9: The runner registry and result contract

**Files:**
- Create: `src/runners/index.js`
- Test: `tests/runners.test.js` (create)

- [ ] **Step 1: Write the failing test**

Create `tests/runners.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { RUNNABLE, isRunnable, runCode } from '../src/runners/index.js'

describe('runner registry', () => {
  it('marks the browser-executable languages runnable', () => {
    expect(isRunnable('javascript')).toBe(true)
    expect(isRunnable('typescript')).toBe(true)
    expect(isRunnable('python')).toBe(true)
    expect(isRunnable('sql')).toBe(true)
    expect(isRunnable('html')).toBe(true)
  })

  it('marks compiled and non-executable languages not runnable', () => {
    for (const l of ['cpp', 'java', 'ruby', 'json', 'yaml', 'css']) {
      expect(isRunnable(l)).toBe(false)
    }
  })

  it('exposes a reason for every non-runnable language', () => {
    expect(RUNNABLE.cpp.reason).toMatch(/server|browser/i)
    expect(RUNNABLE.json.reason).toMatch(/not executable|data/i)
  })

  it('rejects running a non-runnable language', async () => {
    await expect(runCode('cpp', 'int main(){}')).rejects.toThrow(/not runnable/i)
  })
})
```

- [ ] **Step 2: Run it and confirm it fails**

```bash
vitest run tests/runners.test.js
```

Expected: FAIL — cannot resolve `../src/runners/index.js`.

- [ ] **Step 3: Create the registry**

Create `src/runners/index.js`:

```js
// Execution dispatch, mirroring checkers/index.js.
//
// Everything runs in the user's own browser. Nothing here talks to the
// code-sandbox backend: its /run endpoint executes without isolation on the
// deployment we have, so it is disabled server-side and stays that way.
//
// Heavy runtimes (Pyodide, sql.js, sucrase) load from CDN inside the
// individual runners, on first use only. That keeps package.json untouched
// and costs nothing for users who never press Run.

const LOADERS = {
  javascript: () => import('./javascript.js'),
  typescript: () => import('./typescript.js'),
  python:     () => import('./python.js'),
  sql:        () => import('./sql.js'),
  html:       () => import('./html.js'),
}

// Every language the app knows about, and either how it runs or why it can't.
// The `reason` strings are shown to the user in the Run button's tooltip, so
// they explain rather than just refuse.
// `stdin: true` means the language can read standard input, so the Output
// panel offers a box to supply it. Only Python does today — the JS worker has
// no input() equivalent, and SQL and HTML have no notion of stdin at all.
export const RUNNABLE = {
  javascript: { runnable: true,  label: 'Run' },
  typescript: { runnable: true,  label: 'Run' },
  python:     { runnable: true,  label: 'Run', stdin: true },
  sql:        { runnable: true,  label: 'Run' },
  html:       { runnable: true,  label: 'Preview' },
  cpp:        { runnable: false, reason: 'C++ needs a compiler on a server, and running code on ours is disabled.' },
  java:       { runnable: false, reason: 'Java needs a compiler on a server, and running code on ours is disabled.' },
  ruby:       { runnable: false, reason: 'Ruby needs an interpreter on a server, and running code on ours is disabled.' },
  json:       { runnable: false, reason: 'JSON is data, not executable.' },
  yaml:       { runnable: false, reason: 'YAML is data, not executable.' },
  css:        { runnable: false, reason: 'CSS is not executable on its own — paste it into an HTML document to preview it.' },
}

export function isRunnable(language) {
  return RUNNABLE[language]?.runnable === true
}

const cache = new Map()

/**
 * @param {object} [opts] — forwarded to the runner. `onProgress(msg)` is
 *   called by runners that download a large runtime; `timeoutMs` overrides
 *   the execution limit.
 * @returns {Promise<{stdout:string, stderr:string, exitStatus:string,
 *                    durationMs:number, timedOut:boolean, preview?:string}>}
 */
export async function runCode(language, code, stdin = '', opts = {}) {
  if (!isRunnable(language)) {
    throw new Error(`${language} is not runnable in the browser`)
  }
  let runner = cache.get(language)
  if (!runner) {
    const mod = await LOADERS[language]()
    runner = mod.run
    cache.set(language, runner)
  }
  return runner(code, stdin, opts)
}
```

- [ ] **Step 4: Run the test**

```bash
vitest run tests/runners.test.js
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/runners/index.js tests/runners.test.js
git commit -m "Add the runner registry

Mirrors checkers/index.js: a lazy loader map plus a dispatch function. Every
language carries either runnable:true or a reason it cannot run, so the UI can
explain the refusal instead of just greying a button out."
```

---

## Task 10: JavaScript execution in a worker

**Files:**
- Create: `src/runners/_sandboxWorker.js`
- Create: `src/runners/javascript.js`
- Test: `tests/runners.test.js`

- [ ] **Step 1: Write the failing test**

Append to `tests/runners.test.js`:

```js
import { run as runJs } from '../src/runners/javascript.js'

describe('javascript runner', () => {
  it('captures console.log output', async () => {
    const r = await runJs('console.log("hello"); console.log(1 + 1)')
    expect(r.stdout).toContain('hello')
    expect(r.stdout).toContain('2')
    expect(r.exitStatus).toBe('ok')
  })

  it('captures thrown errors as stderr without failing the call', async () => {
    const r = await runJs('throw new Error("boom")')
    expect(r.stderr).toMatch(/boom/)
    expect(r.exitStatus).toBe('error')
  })

  it('reports a timeout rather than hanging', async () => {
    const r = await runJs('while (true) {}', '', { timeoutMs: 300 })
    expect(r.timedOut).toBe(true)
    expect(r.exitStatus).toBe('timeout')
  }, 10000)

  it('serialises objects readably', async () => {
    const r = await runJs('console.log({ a: 1, b: [2, 3] })')
    expect(r.stdout).toMatch(/a/)
    expect(r.stdout).toMatch(/2/)
  })
})
```

- [ ] **Step 2: Run it and confirm it fails**

```bash
vitest run tests/runners.test.js
```

Expected: FAIL — cannot resolve `../src/runners/javascript.js`.

- [ ] **Step 3: Create the worker body**

Create `src/runners/_sandboxWorker.js`:

```js
// Executes user JavaScript with console output captured.
//
// A Worker has no DOM access and cannot reach into the page, which is the
// isolation that matters here: the code being run is whatever is in the
// editor, and the user may not have written it.
//
// The worker is created fresh for each run and terminated afterwards, so
// state never leaks between runs and an infinite loop is killable.

const lines = []

function render(value, depth = 0) {
  if (value instanceof Error) return `${value.name}: ${value.message}`
  if (typeof value === 'string') return depth === 0 ? value : JSON.stringify(value)
  if (typeof value === 'function') return `[Function: ${value.name || 'anonymous'}]`
  if (typeof value === 'bigint') return `${value}n`
  if (value === undefined) return 'undefined'
  if (value === null) return 'null'
  if (typeof value !== 'object') return String(value)
  if (depth > 4) return '…'
  try {
    if (Array.isArray(value)) return `[ ${value.map(v => render(v, depth + 1)).join(', ')} ]`
    const entries = Object.entries(value).map(([k, v]) => `${k}: ${render(v, depth + 1)}`)
    return `{ ${entries.join(', ')} }`
  } catch {
    return String(value)
  }
}

const capture = (stream) => (...args) => {
  lines.push({ stream, text: args.map(a => render(a)).join(' ') })
}

self.console = {
  log:   capture('out'),
  info:  capture('out'),
  debug: capture('out'),
  warn:  capture('err'),
  error: capture('err'),
  table: capture('out'),
  trace: capture('err'),
}

self.addEventListener('message', async (event) => {
  const { code } = event.data
  let exitStatus = 'ok'
  try {
    // Indirect eval keeps the user's code out of this function's scope, so it
    // cannot see `lines`, `render`, or the message handler.
    const result = await (0, eval)(
      `(async () => { ${code}\n })()`
    )
    if (result !== undefined) lines.push({ stream: 'out', text: render(result) })
  } catch (err) {
    exitStatus = 'error'
    lines.push({ stream: 'err', text: err instanceof Error ? `${err.name}: ${err.message}` : String(err) })
  }
  self.postMessage({
    stdout: lines.filter(l => l.stream === 'out').map(l => l.text).join('\n'),
    stderr: lines.filter(l => l.stream === 'err').map(l => l.text).join('\n'),
    exitStatus,
  })
})
```

- [ ] **Step 4: Create the host runner**

Create `src/runners/javascript.js`:

```js
// Spawns a fresh worker per run and enforces a hard timeout.
//
// Fresh-per-run matters twice: state cannot leak between runs, and an
// infinite loop is killable — terminate() is the only reliable way to stop
// runaway JavaScript, and it only works on a worker.

const DEFAULT_TIMEOUT_MS = 5000

export async function run(code, _stdin = '', { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const started = Date.now()

  // No Worker (Node test env, ancient browser): fall back to a plain
  // indirect eval with console capture. No timeout is possible here, so an
  // infinite loop would hang — acceptable in tests, and browsers all have
  // Workers.
  if (typeof Worker === 'undefined') {
    return runInline(code, started, timeoutMs)
  }

  const { default: SandboxWorker } = await import('./_sandboxWorker.js?worker')
  const worker = new SandboxWorker()

  return new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      worker.terminate()
      resolve({ durationMs: Date.now() - started, timedOut: false, ...result })
    }

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      worker.terminate()
      resolve({
        stdout: '', stderr: `Stopped after ${timeoutMs}ms — the code was still running.`,
        exitStatus: 'timeout', durationMs: Date.now() - started, timedOut: true,
      })
    }, timeoutMs)

    worker.addEventListener('message', (e) => finish(e.data))
    worker.addEventListener('error', (e) => finish({
      stdout: '', stderr: e.message || 'Worker crashed', exitStatus: 'error',
    }))

    worker.postMessage({ code })
  })
}

// Worker-less fallback. Mirrors the worker's console capture so results have
// the same shape either way.
async function runInline(code, started, timeoutMs) {
  const lines = []
  const push = (stream) => (...args) => lines.push({
    stream,
    text: args.map(a => (typeof a === 'string' ? a : safeStringify(a))).join(' '),
  })
  const original = globalThis.console
  globalThis.console = { log: push('out'), info: push('out'), debug: push('out'),
                         warn: push('err'), error: push('err'), table: push('out'),
                         trace: push('err') }
  let exitStatus = 'ok'
  let timedOut = false
  try {
    await Promise.race([
      (0, eval)(`(async () => { ${code}\n })()`),
      new Promise((_, rej) => setTimeout(() => { timedOut = true; rej(new Error('timeout')) }, timeoutMs)),
    ])
  } catch (err) {
    if (timedOut) exitStatus = 'timeout'
    else { exitStatus = 'error'; lines.push({ stream: 'err', text: err instanceof Error ? `${err.name}: ${err.message}` : String(err) }) }
  } finally {
    globalThis.console = original
  }
  return {
    stdout: lines.filter(l => l.stream === 'out').map(l => l.text).join('\n'),
    stderr: timedOut
      ? `Stopped after ${timeoutMs}ms — the code was still running.`
      : lines.filter(l => l.stream === 'err').map(l => l.text).join('\n'),
    exitStatus, durationMs: Date.now() - started, timedOut,
  }
}

function safeStringify(v) {
  if (v instanceof Error) return `${v.name}: ${v.message}`
  try { return JSON.stringify(v) ?? String(v) } catch { return String(v) }
}
```

- [ ] **Step 5: Run the tests**

```bash
vitest run tests/runners.test.js
```

Expected: PASS. The tests exercise the `runInline` path, since happy-dom
provides no real `Worker`.

Note: the `while (true) {}` timeout test passes only through `runInline`'s
`Promise.race`, which cannot actually interrupt a synchronous infinite loop.
If that test hangs, change the fixture to
`await new Promise(r => setTimeout(r, 5000))` and record the synchronous case
as browser-only — it is verified for real in Task 15.

- [ ] **Step 6: Commit**

```bash
git add src/runners/_sandboxWorker.js src/runners/javascript.js tests/runners.test.js
git commit -m "Run JavaScript in a disposable worker

A fresh Worker per run, terminated afterwards. That gives three things at once:
no DOM access from user code, no state leaking between runs, and a way to stop
an infinite loop — terminate() is the only thing that reliably kills runaway
JavaScript.

Console output is captured and tagged out/err rather than left to the devtools
console, so the Output panel can show it. A worker-less fallback keeps the same
result shape for the test environment."
```

---

## Task 11: TypeScript execution

**Files:**
- Create: `src/runners/typescript.js`
- Test: `tests/runners.test.js`

- [ ] **Step 1: Write the failing test**

Append to `tests/runners.test.js`:

```js
import { stripTypes } from '../src/runners/typescript.js'

describe('typescript runner', () => {
  it('exports a transform that removes annotations', async () => {
    // stripTypes fetches sucrase from CDN; skip when offline.
    let out
    try { out = await stripTypes('const x: number = 1; console.log(x)') }
    catch { return }
    expect(out).not.toMatch(/:\s*number/)
    expect(out).toMatch(/console\.log/)
  }, 30000)
})
```

- [ ] **Step 2: Run it and confirm it fails**

```bash
vitest run tests/runners.test.js
```

Expected: FAIL — cannot resolve `../src/runners/typescript.js`.

- [ ] **Step 3: Create the runner**

Create `src/runners/typescript.js`:

```js
import { run as runJavaScript } from './javascript.js'

// TypeScript runs by having its types removed and then executing as
// JavaScript. sucrase does exactly that transform and nothing else, which is
// what we want — this is a syntax tool, and full type checking would mean
// shipping the TypeScript compiler.
//
// Loaded from CDN on first use rather than bundled: there is no package
// manager available in this project's development environment, so a bundled
// dependency could not be installed or tested locally.
const SUCRASE_URL = 'https://esm.sh/sucrase@3.35.0'

let sucrasePromise = null
function getSucrase() {
  if (!sucrasePromise) {
    sucrasePromise = import(/* @vite-ignore */ SUCRASE_URL).catch((err) => {
      sucrasePromise = null   // let a later run retry after a network blip
      throw err
    })
  }
  return sucrasePromise
}

export async function stripTypes(code) {
  const sucrase = await getSucrase()
  const { code: js } = sucrase.transform(code, {
    transforms: ['typescript', 'jsx'],
    jsxRuntime: 'preserve',
  })
  return js
}

export async function run(code, stdin = '', opts = {}) {
  let js
  try {
    js = await stripTypes(code)
  } catch (err) {
    return {
      stdout: '',
      stderr: `Could not load the TypeScript transformer: ${err.message}. Running TypeScript needs a network connection.`,
      exitStatus: 'error',
      durationMs: 0,
      timedOut: false,
    }
  }
  return runJavaScript(js, stdin, opts)
}
```

- [ ] **Step 4: Run the tests**

```bash
vitest run tests/runners.test.js
```

Expected: PASS (or the TypeScript test silently returns early if the machine is
offline).

- [ ] **Step 5: Commit**

```bash
git add src/runners/typescript.js tests/runners.test.js
git commit -m "Run TypeScript by stripping types

sucrase removes annotations and does nothing else, which suits a syntax tool —
full type checking would mean shipping the TypeScript compiler. Loaded from CDN
on first use because this project has no package manager available locally, so
a bundled dependency could not be installed or verified.

A failed load reports that Run needs a network connection rather than failing
silently."
```

---

## Task 12: Python via Pyodide

**Files:**
- Create: `src/runners/python.js`

**Note:** not unit-tested in CI — Pyodide is ~7 MB and fetching it in a test run
would be slow and network-dependent. Verified in the browser in Task 15.

- [ ] **Step 1: Create the runner**

Create `src/runners/python.js`:

```js
// Real CPython, compiled to WebAssembly, running in the browser.
//
// Loaded from CDN on first Run and cached by the browser afterwards. It is
// roughly 7 MB, so the first run of the session is slow — the UI shows a
// loading note for exactly this reason. Nothing downloads for users who never
// press Run on Python.
const PYODIDE_VERSION = '0.26.4'
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`

let pyodidePromise = null

// onProgress lets the UI say something during a multi-megabyte download.
export function loadPython(onProgress) {
  if (!pyodidePromise) {
    onProgress?.('Downloading the Python runtime (about 7 MB, first run only)…')
    pyodidePromise = import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)
      .then(m => m.loadPyodide({ indexURL: PYODIDE_URL }))
      .catch((err) => {
        pyodidePromise = null  // allow a retry after a network failure
        throw err
      })
  }
  return pyodidePromise
}

export async function run(code, stdin = '', { onProgress } = {}) {
  const started = Date.now()

  let py
  try {
    py = await loadPython(onProgress)
  } catch (err) {
    return {
      stdout: '',
      stderr: `Could not load the Python runtime: ${err.message}. Running Python needs a network connection.`,
      exitStatus: 'error', durationMs: Date.now() - started, timedOut: false,
    }
  }

  const out = []
  const errs = []
  py.setStdout({ batched: (s) => out.push(s) })
  py.setStderr({ batched: (s) => errs.push(s) })
  if (stdin) {
    const lines = stdin.split('\n')
    let i = 0
    py.setStdin({ stdin: () => (i < lines.length ? lines[i++] : null) })
  }

  let exitStatus = 'ok'
  try {
    await py.runPythonAsync(code)
  } catch (err) {
    exitStatus = 'error'
    // Pyodide puts the full Python traceback on the message, which is exactly
    // what a Python programmer expects to read.
    errs.push(String(err.message ?? err))
  }

  return {
    stdout: out.join('\n'),
    stderr: errs.join('\n'),
    exitStatus,
    durationMs: Date.now() - started,
    timedOut: false,
  }
}
```

- [ ] **Step 2: Confirm the suite still passes and the build works**

```bash
vitest run && vite build
```

Expected: pass and succeed. The CDN URL is `@vite-ignore`d, so the bundler
leaves it alone.

- [ ] **Step 3: Commit**

```bash
git add src/runners/python.js
git commit -m "Run Python with Pyodide

Real CPython in WebAssembly, so tracebacks are the ones a Python programmer
expects rather than an approximation. Loaded from CDN on first Run and cached
by the browser after; nothing downloads for users who only check syntax.

stdin is wired line by line so input() works. A failed load reports that Run
needs a network connection, and clears the cached promise so a later attempt
can retry."
```

---

## Task 13: SQL and HTML runners

**Files:**
- Create: `src/runners/sql.js`
- Create: `src/runners/html.js`

- [ ] **Step 1: Create the SQL runner**

Create `src/runners/sql.js`:

```js
// SQLite compiled to WebAssembly, against a fresh in-memory database per run.
//
// Fresh-per-run means a script that creates tables and inserts rows behaves
// the same every time, which is what someone learning SQL expects. It also
// means nothing persists, so there is no state to leak or corrupt.
const SQLJS_VERSION = '1.11.0'
const SQLJS_BASE = `https://cdn.jsdelivr.net/npm/sql.js@${SQLJS_VERSION}/dist/`

let sqlPromise = null

function loadSql(onProgress) {
  if (!sqlPromise) {
    onProgress?.('Downloading the SQLite engine (first run only)…')
    sqlPromise = import(/* @vite-ignore */ `${SQLJS_BASE}sql-wasm.js`)
      .then(m => (m.default ?? globalThis.initSqlJs)({ locateFile: (f) => SQLJS_BASE + f }))
      .catch((err) => { sqlPromise = null; throw err })
  }
  return sqlPromise
}

export async function run(code, _stdin = '', { onProgress } = {}) {
  const started = Date.now()

  let SQL
  try {
    SQL = await loadSql(onProgress)
  } catch (err) {
    return {
      stdout: '',
      stderr: `Could not load the SQLite engine: ${err.message}. Running SQL needs a network connection.`,
      exitStatus: 'error', durationMs: Date.now() - started, timedOut: false,
    }
  }

  const db = new SQL.Database()
  const out = []
  let exitStatus = 'ok'
  let stderr = ''

  try {
    const results = db.exec(code)
    if (results.length === 0) {
      out.push('Statement executed. No rows returned.')
    }
    for (const { columns, values } of results) {
      out.push(formatTable(columns, values))
      out.push(`(${values.length} row${values.length === 1 ? '' : 's'})`)
    }
  } catch (err) {
    exitStatus = 'error'
    stderr = String(err.message ?? err)
  } finally {
    db.close()
  }

  return {
    stdout: out.join('\n'),
    stderr,
    exitStatus,
    durationMs: Date.now() - started,
    timedOut: false,
  }
}

// Fixed-width columns, so results line up in a monospace panel.
function formatTable(columns, values) {
  const rows = [columns, ...values.map(r => r.map(c => (c === null ? 'NULL' : String(c))))]
  const widths = columns.map((_, i) => Math.max(...rows.map(r => String(r[i] ?? '').length)))
  const line = (cells) => cells.map((c, i) => String(c ?? '').padEnd(widths[i])).join('  ')
  return [line(rows[0]), widths.map(w => '─'.repeat(w)).join('  '), ...rows.slice(1).map(line)].join('\n')
}
```

- [ ] **Step 2: Create the HTML runner**

Create `src/runners/html.js`:

```js
// HTML "runs" by being rendered. The result carries a `preview` string that
// the Output panel drops into a sandboxed iframe's srcdoc.
//
// The iframe is sandboxed with allow-scripts but deliberately WITHOUT
// allow-same-origin. That combination gives the document a unique opaque
// origin, so scripts inside it can run but cannot read cookies, localStorage,
// or anything belonging to Lintwick itself.
export async function run(code) {
  const started = Date.now()
  return {
    stdout: '',
    stderr: '',
    exitStatus: 'ok',
    durationMs: Date.now() - started,
    timedOut: false,
    preview: code,
  }
}
```

- [ ] **Step 3: Confirm the suite still passes**

```bash
vitest run && vite build
```

- [ ] **Step 4: Commit**

```bash
git add src/runners/sql.js src/runners/html.js
git commit -m "Add SQL and HTML runners

SQL executes against a fresh in-memory SQLite per run, so a script that creates
tables behaves identically every time and nothing persists between runs. Rows
are formatted as a fixed-width table so they line up in a monospace panel.

HTML 'runs' by rendering: the runner returns the source as a preview string for
a sandboxed iframe. The iframe gets allow-scripts but not allow-same-origin, so
scripts execute in an opaque origin and cannot read Lintwick's own storage."
```

---

## Task 14: Wire the UI

**Files:**
- Create: `src/hooks/useRunner.js`
- Create: `src/components/OutputPane.jsx`
- Modify: `src/components/ResultsPane.jsx`
- Modify: `src/components/TopBar.jsx`
- Modify: `src/App.jsx`
- Modify: `src/styles/main.css`

- [ ] **Step 1: Create the run hook**

Create `src/hooks/useRunner.js`:

```js
import { useCallback, useRef, useState } from 'react'
import { runCode } from '../runners/index.js'

/**
 * Run state for the Output panel.
 *
 * Sequence-guarded the same way useChecker is: a slow first Python run must
 * not overwrite the result of a fast run the user started afterwards.
 */
export function useRunner() {
  const [result, setResult]   = useState(null)
  const [isRunning, setRunning] = useState(false)
  const [progress, setProgress] = useState(null)
  const seqRef = useRef(0)

  const execute = useCallback(async (code, language, stdin) => {
    if (!code.trim()) return
    const seq = ++seqRef.current
    setRunning(true)
    setProgress(null)
    setResult(null)
    try {
      const r = await runCode(language, code, stdin, {
        onProgress: (msg) => { if (seq === seqRef.current) setProgress(msg) },
      })
      if (seq === seqRef.current) setResult(r)
    } catch (err) {
      if (seq === seqRef.current) {
        setResult({
          stdout: '', stderr: err.message, exitStatus: 'error',
          durationMs: 0, timedOut: false,
        })
      }
    } finally {
      if (seq === seqRef.current) { setRunning(false); setProgress(null) }
    }
  }, [])

  // Bumping the sequence orphans the in-flight promise; the worker's own
  // timeout still terminates it.
  const cancel = useCallback(() => {
    seqRef.current++
    setRunning(false)
    setProgress(null)
  }, [])

  const clear = useCallback(() => { seqRef.current++; setResult(null) }, [])

  return { result, isRunning, progress, execute, cancel, clear }
}
```

`runCode` already accepts and forwards `opts` (Task 9), so no change is needed
there.

- [ ] **Step 2: Create the output panel**

Create `src/components/OutputPane.jsx`:

```jsx
export default function OutputPane({
  result, isRunning, progress, language, reason,
  needsStdin, stdin, onStdinChange,
}) {
  // Shown above every state so input can be prepared before the first run,
  // and adjusted between runs without losing the previous output.
  const stdinBox = needsStdin ? (
    <details className="stdin-box">
      <summary className="stdin-summary">Standard input</summary>
      <textarea
        className="stdin-field"
        value={stdin}
        onChange={e => onStdinChange(e.target.value)}
        placeholder="One value per line — each becomes one input() call."
        rows={3}
        aria-label="Standard input for the program"
      />
    </details>
  ) : null

  if (reason) {
    return (
      <div className="output-state">
        <p className="output-heading">Not runnable here</p>
        <p className="output-sub">{reason}</p>
      </div>
    )
  }

  if (isRunning) {
    return (
      <>
        {stdinBox}
        <div className="output-state" role="status">
          <div className="loading-pulse" aria-hidden="true"><span /><span /><span /></div>
          <p className="output-heading">Running…</p>
          {progress && <p className="output-sub">{progress}</p>}
        </div>
      </>
    )
  }

  if (!result) {
    return (
      <>
        {stdinBox}
        <div className="output-state">
          <p className="output-heading">Nothing has run yet.</p>
          <p className="output-sub">Press Run to execute this {language} in your browser.</p>
        </div>
      </>
    )
  }

  if (result.preview !== undefined) {
    return (
      <div className="output-preview">
        <iframe
          title="HTML preview"
          className="preview-frame"
          sandbox="allow-scripts"
          srcDoc={result.preview}
        />
      </div>
    )
  }

  return (
    <div className="output-result">
      {stdinBox}
      <div className="output-meta">
        <span className={`output-status output-status-${result.exitStatus}`}>
          {result.exitStatus === 'ok' ? 'Finished' :
           result.exitStatus === 'timeout' ? 'Timed out' : 'Error'}
        </span>
        <span className="output-duration">{result.durationMs} ms</span>
      </div>
      {result.stdout && <pre className="output-stdout">{result.stdout}</pre>}
      {result.stderr && <pre className="output-stderr">{result.stderr}</pre>}
      {!result.stdout && !result.stderr && (
        <p className="output-sub">Ran successfully with no output.</p>
      )}
    </div>
  )
}
```

- [ ] **Step 3: Add tabs to ResultsPane**

In `src/components/ResultsPane.jsx`, add `OutputPane` to the imports:

```jsx
import OutputPane from './OutputPane.jsx'
```

Add these props to the component signature, after `codeRef`:

```jsx
  activeTab, onTabChange,
  runResult, isRunning, runProgress, runReason,
  needsStdin, stdin, onStdinChange,
```

Replace the `<div className="pane-label">…</div>` block with a tab strip:

```jsx
      <div className="pane-label">
        <div className="pane-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'problems'}
            className={`pane-tab ${activeTab === 'problems' ? 'is-active' : ''}`}
            onClick={() => onTabChange('problems')}
          >
            Problems{errorCount > 0 ? ` (${errorCount})` : ''}
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'output'}
            className={`pane-tab ${activeTab === 'output' ? 'is-active' : ''}`}
            onClick={() => onTabChange('output')}
          >
            Output
          </button>
        </div>
        <span className="pane-label-rule" aria-hidden="true" />
        {activeTab === 'problems' && errorCount > 0 && (
          <button
            className="diag-export"
            onClick={handleExport}
            aria-label="Copy diagnostic report"
            title="Copy a markdown report of all errors"
          >
            {exportStatus ?? 'Copy report'}
          </button>
        )}
      </div>
```

Then wrap the existing scroll region so Output can take its place:

```jsx
      <div className="results-scroll" role="region" aria-live="polite" aria-atomic="false">
        {activeTab === 'output' ? (
          <OutputPane
            result={runResult}
            isRunning={isRunning}
            progress={runProgress}
            language={langLabel}
            reason={runReason}
            needsStdin={needsStdin}
            stdin={stdin}
            onStdinChange={onStdinChange}
          />
        ) : isEmpty ? (
          <EmptyState langLabel={langLabel} onSample={onSample} />
        ) : showLoading ? (
          <LoadingState langLabel={langLabel} isRemote={isRemote} />
        ) : isClean ? (
          <CleanState langLabel={langLabel} />
        ) : (
          <ErrorList
            diagnostics={diagnostics}
            codeRef={codeRef}
            onJumpTo={onJumpTo}
            onRetry={onRetry}
          />
        )}
      </div>
```

- [ ] **Step 4: Add the Run button to TopBar**

In `src/components/TopBar.jsx`, change the import line:

```jsx
import { LANGUAGES } from '../checkers/index.js'
import { RUNNABLE, isRunnable } from '../runners/index.js'
```

Add `onRun`, `isRunning` and `onStop` to the props. Then insert this before the
error badge in `topbar-right`:

```jsx
        {isRunnable(language) ? (
          isRunning ? (
            <button className="run-button run-button-stop" onClick={onStop}>
              Stop
            </button>
          ) : (
            <button className="run-button" onClick={onRun}>
              {RUNNABLE[language].label}
            </button>
          )
        ) : (
          <button
            className="run-button run-button-disabled"
            disabled
            title={RUNNABLE[language]?.reason ?? 'Not runnable'}
          >
            Run
          </button>
        )}
```

- [ ] **Step 5: Wire App.jsx**

In `src/App.jsx`, add the imports:

```jsx
import { useRunner } from './hooks/useRunner.js'
import { RUNNABLE, isRunnable } from './runners/index.js'
```

Add state next to the existing `useChecker` line:

```jsx
  const [activeTab, setActiveTab] = useState('problems')
  const [stdin, setStdin]         = useState('')
  const { result: runResult, isRunning, progress: runProgress,
          execute, cancel, clear: clearRun } = useRunner()
```

Add the handler alongside the other handlers:

```jsx
  // Execution is always an explicit act. Code can arrive from localStorage or
  // a shared hash, so nothing runs until the user asks for it.
  const handleRun = useCallback(() => {
    setActiveTab('output')
    execute(codeRef.current, languageRef.current, stdin)
  }, [execute, stdin])
```

Clear stale output when the language changes — inside `handleLanguageChange`,
after `safeWrite(LS_LANG, lang)`:

```jsx
    clearRun()
```

Add `clearRun` to that callback's dependency array.

Pass the new props to `TopBar`:

```jsx
        onRun={handleRun}
        onStop={cancel}
        isRunning={isRunning}
```

And to `ResultsPane`:

```jsx
          activeTab={activeTab}
          onTabChange={setActiveTab}
          runResult={runResult}
          isRunning={isRunning}
          runProgress={runProgress}
          runReason={isRunnable(language) ? null : RUNNABLE[language]?.reason}
          needsStdin={RUNNABLE[language]?.stdin === true}
          stdin={stdin}
          onStdinChange={setStdin}
```

- [ ] **Step 6: Add styles**

Append to `src/styles/main.css`:

```css
/* ── Run button ─────────────────────────────────────────────────────────── */
.run-button {
  font: inherit;
  font-size: 0.85rem;
  padding: 0.35rem 0.9rem;
  border: 1px solid currentColor;
  border-radius: 2px;
  background: transparent;
  color: var(--accent, #7a5c3e);
  cursor: pointer;
}
.run-button:hover { background: var(--accent, #7a5c3e); color: var(--bg, #f4f1ea); }
.run-button-stop { color: #a33; }
.run-button-disabled { opacity: 0.35; cursor: not-allowed; }
.run-button-disabled:hover { background: transparent; color: var(--accent, #7a5c3e); }

/* ── Result tabs ────────────────────────────────────────────────────────── */
.pane-tabs { display: flex; gap: 1rem; }
.pane-tab {
  font: inherit;
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: none;
  border: none;
  padding: 0 0 0.15rem;
  border-bottom: 2px solid transparent;
  color: inherit;
  opacity: 0.5;
  cursor: pointer;
}
.pane-tab.is-active { opacity: 1; border-bottom-color: currentColor; }

/* ── Output ─────────────────────────────────────────────────────────────── */
.output-state { padding: 2rem 1.5rem; text-align: center; }
.output-heading { font-size: 1rem; margin: 0 0 0.35rem; }
.output-sub { font-size: 0.85rem; opacity: 0.7; margin: 0; }
.output-result { padding: 1rem 1.25rem; }
.output-meta {
  display: flex; justify-content: space-between;
  font-size: 0.75rem; text-transform: uppercase;
  letter-spacing: 0.08em; opacity: 0.65; margin-bottom: 0.75rem;
}
.output-status-error, .output-status-timeout { color: #a33; opacity: 1; }
.output-stdout, .output-stderr {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.82rem;
  white-space: pre-wrap;
  word-break: break-word;
  margin: 0 0 0.75rem;
}
.output-stderr { color: #a33; }
.output-preview { height: 100%; padding: 0.75rem; }
.preview-frame { width: 100%; height: 100%; min-height: 320px; border: 1px solid rgba(0,0,0,0.15); background: #fff; }

/* ── Standard input ─────────────────────────────────────────────────────── */
.stdin-box { margin: 1rem 1.25rem 0; }
.stdin-summary {
  font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em;
  opacity: 0.6; cursor: pointer;
}
.stdin-field {
  width: 100%; margin-top: 0.5rem; padding: 0.5rem;
  font-family: 'IBM Plex Mono', monospace; font-size: 0.8rem;
  border: 1px solid rgba(0,0,0,0.2); border-radius: 2px;
  background: transparent; color: inherit; resize: vertical;
}
```

- [ ] **Step 7: Verify build and tests**

```bash
vitest run && vite build
```

Expected: all pass, build succeeds.

- [ ] **Step 8: Commit**

```bash
git add src/hooks/useRunner.js src/components/OutputPane.jsx \
        src/components/ResultsPane.jsx src/components/TopBar.jsx \
        src/App.jsx src/styles/main.css src/runners/index.js
git commit -m "Wire the Run button and Output tab

The results pane gains Problems | Output tabs rather than a new column, so the
existing layout and diagnostics UI are untouched. Run switches to Output
automatically, since pressing Run and seeing no change reads as a broken button.

Nothing auto-runs. Code can arrive from localStorage or a shared hash, so
execution stays an explicit act every time. Languages that cannot run keep a
disabled button whose tooltip says why, which is more use than hiding it."
```

---

## Task 15: Verify in a real browser

**Files:** none — verification only.

- [ ] **Step 1: Create the launch config**

Create `.claude/launch.json`:

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "lintwick",
      "runtimeExecutable": "/Users/naramalawar36/Library/Caches/ms-playwright-go/1.50.1/node",
      "runtimeArgs": ["node_modules/vite/bin/vite.js", "--port", "3030"],
      "port": 3030
    }
  ]
}
```

- [ ] **Step 2: Start the preview and check each language**

Start it with `preview_start` (name: `lintwick`), then verify each case,
reading the console for errors after each:

| Language | Input | Expect |
|---|---|---|
| JavaScript | `console.log("hi", {a:1})` | `hi { a: 1 }`, status Finished |
| JavaScript | `while(true){}` | Times out at ~5s, status Timed out |
| JavaScript | `throw new Error("x")` | `Error: x` in red |
| TypeScript | `const n: number = 2; console.log(n*3)` | `6` |
| Python | `print("hello"); print(2**10)` | Progress note, then `hello` / `1024` |
| Python | `print(1/0)` | `ZeroDivisionError` traceback |
| Python | `name = input()`<br>`print("hi", name)` with `world` in the stdin box | `hi world` |
| SQL | `CREATE TABLE t(a);INSERT INTO t VALUES(1);SELECT * FROM t;` | Table with one row |
| HTML | `<h1 style="color:red">hi</h1>` | Red heading in the iframe |
| C++ | any | Run disabled, tooltip explains |

- [ ] **Step 3: Confirm the timeout genuinely interrupts**

The `while(true){}` case is the one the test suite cannot prove, because
`runInline`'s `Promise.race` cannot interrupt a synchronous loop. In the
browser the worker path handles it: confirm the UI recovers, the Stop button
works, and the tab stays responsive throughout.

- [ ] **Step 4: Confirm no auto-run**

Reload the page with code already in the editor. Nothing should execute until
Run is pressed.

- [ ] **Step 5: Screenshot and commit any fixes**

Take a screenshot of a successful Python run for the record. Commit any fixes
the verification turned up, then push.

---

## Final checkpoint

- [ ] `vitest run` — all green
- [ ] `vite build` — succeeds
- [ ] `git push origin main` (both repos)
- [ ] Cloudflare deploy succeeds; https://lintwick.pages.dev loads
- [ ] Live smoke test: check a C++ error still works, and run Python in the browser
- [ ] Confirm `/run` on the backend still returns 403 — Part B must not have re-enabled it

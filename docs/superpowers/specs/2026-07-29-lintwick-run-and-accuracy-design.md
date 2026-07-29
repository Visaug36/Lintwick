# Lintwick: code execution + syntax accuracy

**Date:** 2026-07-29
**Status:** approved, not yet implemented

Two independent pieces of work, specified together because they were requested
together. Part A (accuracy) has no new dependencies and lands first. Part B
(execution) is additive UI and can be reverted without touching Part A.

---

## Background

Lintwick checks syntax in eleven languages. Seven parse in the browser inside a
web worker; Python, C++, Java and Ruby go to the `code-sandbox` backend on
Render, which runs real compilers in parse-only modes.

Two problems motivated this work.

**The checker is wrong in both directions.** It reports errors in correct code
and stays silent on genuinely broken code. Every case below was reproduced
before being written down.

**There is no way to run code.** The backend has always had a `/run` endpoint,
but the frontend never exposed it. That endpoint turned out to execute user code
with no isolation at all — see "Prior work" — so it is now disabled, and
execution has to come from somewhere else.

### Prior work completed before this spec

- `code-sandbox@d245ee2` — `/run` disabled behind `RUN_ENABLED` (default false),
  and hard-refused whenever `SANDBOX_MODE=host`. Closed a live RCE: the Render
  tier has no Docker-in-Docker, so `SANDBOX_MODE=host` bypassed every protection
  in `_dockerRun.js`. Confirmed against production before and after.
- `Lintwick@2dafefb` — retired the duplicate GitHub Pages deploy, which had been
  broken since the repo rename. Cloudflare Pages is now the only deploy path.

---

## Constraint: no package manager

There is no `npm` on the development machine — only a bare `node` binary and
whatever already sits in `node_modules`. Nothing new can be installed or tested
locally, and a dependency added blind to `package.json` would first execute
during a Cloudflare production build.

**Therefore: no new bundled dependencies.** Every runtime Part B needs is loaded
from a CDN at runtime, via dynamic `import()`, only when the user actually
presses Run. Verified reachable as ESM on 2026-07-29:

| Runtime | URL | Size |
|---|---|---|
| Pyodide | `cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.mjs` | 13 KB loader, ~7 MB wasm |
| sql.js | `cdn.jsdelivr.net/npm/sql.js@1.11.0/dist/sql-wasm.js` | 49 KB + 653 KB wasm |
| sucrase | `esm.sh/sucrase@3.35.0` | small, resolves with deps |

This keeps `package.json` untouched and the bundle the size it is today. The
cost is that **Run** requires a network connection for Python, TypeScript and
SQL. **Check** is unaffected and stays fully offline for all seven local
languages — the property that matters most is preserved.

---

## Part A — Syntax accuracy

Each fix below cites a reproduction captured on 2026-07-29.

### A1. Regex literals produce phantom bracket errors

Valid code, wrongly flagged:

| Input | Reported |
|---|---|
| `const re = /[{]/;` | `L1:14 Unexpected ']' — no matching '['` |
| `const re = /[)]/;` | `L1:13 Unexpected ')' — no matching '('` |
| `"a".replace(/\{/g, "")` | `L1:21 Unexpected ')' — no matching '('` |

`scanBracketBalance` in `src/checkers/javascript.js` declares a `'regex'` scanner
mode but no code path ever enters it — a dead branch. Regex literals are scanned
as if they were code, so brackets inside a character class are counted.

**Fix: delete `scanBracketBalance` entirely** (~110 lines) and the
`errors.length === 0` fallback that calls it.

The function existed because "Babel occasionally accepts unbalanced brackets in
errorRecovery mode." That was tested and is false. Babel throws on every case:

| Input | Babel alone |
|---|---|
| missing closing `}` | `Unexpected token (3:0)` |
| missing closing `)` | `Unexpected token, expected "," (1:20)` |
| extra closing `}` | `Unexpected token (2:0)` |
| unclosed `[` | `Unexpected token, expected "," (1:18)` |
| unclosed `${` | `Unexpected token, expected "}" (1:20)` |

Deleting the scanner removes the bug class rather than patching it. Rejected
alternative: implementing the missing regex mode. It requires regex-vs-division
disambiguation, which needs real tokenizer context — reintroducing by hand a
problem Babel has already solved.

### A2. Strict-mode errors pass silently

All four are invalid JavaScript and all four currently report clean:

`const perm = 0755;` · `with (Math) { var x = PI; }` ·
`function f(a, a) {}` · `var x = 1; delete x;`

Cause: `strictMode: false` plus `allowReturnOutsideFunction`,
`allowAwaitOutsideFunction` and `allowImportExportEverywhere`, even though
`sourceType: 'module'` means real JavaScript is always strict here.

**Fix: drop `strictMode: false` and the three `allow*` flags.** With
`sourceType: 'module'` alone, Babel produces:

- `Legacy octal literals are not allowed in strict mode.`
- `'with' in strict mode.`
- `Argument name clash.`
- `Deleting local variable in strict mode.`

Verified not to break legitimate code: top-level `await`, `import`, classes and
ordinary functions all still parse clean. `allowAwaitOutsideFunction` is
redundant because modules permit top-level await natively.

**Accepted behaviour change:** top-level `return 42;` now reports
`'return' outside of function.` This is correct — return outside a function is
invalid JavaScript — but a student pasting a fragment from inside a function
will see a new error. Accepted deliberately; a checker that stays quiet to avoid
looking strict is not doing its job.

### A3. One bug reported as five

`function f() {\n  if (x { return 1; }\n  return 2;\n}` — a single missing `)` —
reports 5 errors, three of them on line 2 at columns 8, 10 and 17.

The mask-and-retry loop blanks the offending span and re-parses to find further
errors. That is worth keeping for genuinely independent bugs, but re-parsing
mutilated source invents cascades. `collapseCascade` only dedupes identical
messages within a single parse iteration, so it never sees these.

**Fix:** require each newly discovered error to be on a **line not already
reported**, and lower `MAX_ERRORS` from 20 to 5. Multi-error discovery survives;
same-line cascades cannot.

Rejected alternative: reporting only the first error. Finding several genuine
independent errors is the product's stated purpose.

### A4. SQL always reports line 1, column 0

`SELECT id\nFROM users\nWHERE ORDER BY name;` — error on line 3 — reports
`L1:0`.

`src/checkers/sql.js` regexes the *message string* for `Line:` / `col`, but
node-sql-parser carries position on `err.location.start.{line,column}`, which
the code never reads.

**Fix:** read `err.location.start` first, keeping the regex as fallback.

Not addressed: node-sql-parser supports a subset of PostgreSQL, so exotic valid
SQL can still false-positive. Spot checks passed (`CREATE INDEX`, window
functions, `ALTER TABLE ADD CONSTRAINT`, `INSERT ... RETURNING`), so this is
recorded as a known limitation rather than fixed speculatively.

### A5. Valid Java reports three errors

A correct program using raw types returns 3 diagnostics from the live backend —
`[rawtypes] found raw type: List` and friends. `runners/syntax/java.js` passes
`-Xlint:all`, and `parseJavac` never filters by severity. The C++ runner already
filters to `severity === 'error'`; Java does not.

**Fix (in the `code-sandbox` repo):** drop `-Xlint:all` and filter to errors,
matching C++.

### A6. CSS routes to the wrong parser

`NESTING_HINT` is `/^\s*&|^\s*[.#][\w-]+\s*\{[^}]*[.#]/m`. Against
`.a { color: #fff }` the second alternative matches — `.a`, then `{`, then any
non-`}` text, then the `#` of the hex colour. Ordinary CSS therefore loads the
~500 KB lightningcss WASM path and skips css-tree's error reporting entirely,
changing which diagnostics appear.

**Fix:** require nesting to be a selector followed by `{`, not merely any `#` or
`.` later in the block.

### A7. Dead code

`src/checkers/python.js` (239 lines) is unreferenced — Python became a remote
language, and neither `_worker.js`'s `LOADERS` nor `index.js`'s
`FALLBACK_LOADERS` includes it. Delete.

### A8. README drift

The Python section still describes the removed hand-rolled walker; the
architecture tree omits `_remote.js`, `_worker.js`, `hooks/`, `lib/` and
`styles/`; the stack line credits css-tree without mentioning lightningcss.

### Testing

Every fix above gets a regression test pinning its exact reproduction. The
existing 29 tests must stay green.

---

## Part B — Execution

### Scope

| Language | Mechanism | Offline |
|---|---|---|
| JavaScript | Web Worker, fresh per run, `terminate()` on timeout | yes |
| TypeScript | sucrase strips types → JavaScript runner | no (CDN) |
| Python | Pyodide (CPython 3.12 in WASM) | no (CDN) |
| SQL | sql.js (SQLite in WASM), in-memory database | no (CDN) |
| HTML | sandboxed `<iframe sandbox="allow-scripts">` preview | yes |
| C++, Java, Ruby | **not runnable** — Run disabled, tooltip explains why | — |
| JSON, YAML, CSS | not executable — Run hidden | — |

C++, Java and Ruby stay check-only. Running them needs a server, and the only
server available cannot isolate execution.

### Module layout

A new `src/runners/` directory mirroring the existing `src/checkers/`, so the
two halves stay symmetrical and separately testable:

```
src/runners/
├── index.js          # RUNNABLE registry + runCode() dispatch
├── _sandboxWorker.js # the worker that executes JS with console capture
├── javascript.js     # spawn worker, collect output, enforce timeout
├── typescript.js     # sucrase transform, delegate to javascript.js
├── python.js         # lazy Pyodide init, stdout/stderr capture
├── sql.js            # lazy sql.js init, run statements, tabulate results
└── html.js           # build a srcdoc for the preview iframe
```

Each runner exports `run(code, stdin) -> Promise<RunResult>`:

```js
{ stdout, stderr, exitStatus, durationMs, timedOut, preview? }
```

`preview` is set only by the HTML runner and carries the `srcdoc` string.

### UI

- A **Run** button in `TopBar`, enabled only for runnable languages.
- `ResultsPane` gains tabs: **Problems | Output**. Existing diagnostics UI is
  untouched and stays the default tab; Output is added alongside.
- Output shows stdout and stderr distinctly, plus exit status and duration.
- A collapsible **stdin** box, shown only for languages that read input.
- While running: a Stop button that terminates the worker.
- First Python or SQL run shows a one-time "downloading runtime…" progress note,
  since a multi-megabyte fetch with no feedback reads as a hang.

### Safety

Execution happens in the user's own browser, so the threat model is a page
running code the user did not write — not server compromise.

- **Never auto-run.** Execution requires an explicit click, every time. Code can
  arrive from `localStorage` or a file, so running on load would execute
  something the user never chose to run.
- **Hard timeout** (default 5s) on every run, enforced by `worker.terminate()`.
- **JS/TS run in a Worker**, which has no DOM access and cannot reach into the
  page.
- **HTML preview is sandboxed** with `allow-scripts` only — no `allow-same-origin`,
  so the preview cannot touch the parent document or its storage.
- No change to any backend endpoint. `/run` stays disabled.

### Testing

Runner-level unit tests for output capture, timeout behaviour, and the
TypeScript→JavaScript transform. Pyodide and sql.js are exercised through the
browser rather than in CI, since fetching them in a test run would be slow and
network-dependent; the plan covers verifying them manually in the dev server.

---

## Out of scope

- Custom domain purchase and DNS wiring.
- Re-enabling backend execution. That needs a host where the Docker sandbox path
  genuinely runs, which is a hosting decision, not a code change.
- Broadening SQL dialect coverage beyond node-sql-parser (see A4).
- Type *checking* for TypeScript. Babel parses TS syntax only; reporting type
  errors would mean shipping the TypeScript compiler.

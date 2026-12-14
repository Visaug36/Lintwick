# Lintwick

**Find every mistake, learn every fix.** A free code checker for students that shows **every** syntax error at once, not just the first one, across eleven languages, and explains each one in plain English.

**Live:** [lintwick.pages.dev](https://lintwick.pages.dev)

![Lintwick by day: a Python mistake explained in plain English](docs/screenshots/after-day.png)

**Languages:** JavaScript · TypeScript · Python · C++ · Java · Ruby · JSON · HTML · CSS · SQL · YAML

---

## What it does

- **Every error at once.** Paste code, upload a file or load a sample. Each problem gets a red underline in the editor and its own card, colour-coded by kind (brackets, indentation, missing symbol, quotes, other syntax). Click a card, or its "Line N" button, to jump to the line.
- **Beginner mode** (on by default). Each card leads with a plain-English sentence, then *what it means*, *why it happens*, *how to fix it* and a before/after example. The compiler's own words stay underneath. Turn it off and an **Explain this** button opens the same help.
- **Fix it for me.** One click fixes the safest common mistakes: a missing colon, semicolon, closing bracket or quote, a Ruby `end`, a JSON trailing comma, Python 2 `print`. It's one undo step, and the code is re-checked straight away.
- **Classic mistakes.** 30 short lessons across all eleven languages. Pick one and the broken code loads with a note on what to look for.
- **My mistakes.** Counts the kinds of mistake you make most and how many you've fixed. A mistake counts once it has stayed on screen for a few seconds, so half-typed lines don't. Samples and classics don't count. Stored only in your browser.
- **Run it.** JavaScript, TypeScript, Python (Pyodide), SQL (SQLite) and HTML run in the browser in the Output tab.
- **Day and night.** *Study Cards* (warm paper, a pastel card per kind of mistake) by day and *Night Shift* (dark editor panels, green accent) by night. Follows your device until you flip it.
- **Works on a phone**, with a one-column layout under 900px.
- **Copy report** puts a Markdown list of every error on the clipboard.

### Before and after (Lintwick 2.0)

| | Before | After |
|---|---|---|
| Day | ![before, day](docs/screenshots/before-day.png) | ![after, day](docs/screenshots/after-day.png) |
| Night | ![before, night](docs/screenshots/before-night.png) | ![after, night](docs/screenshots/after-night.png) |

More in [`docs/screenshots/`](docs/screenshots/), and the full story of the upgrade in [`docs/UPGRADE_LOG.md`](docs/UPGRADE_LOG.md).

### Where each language is checked

| Languages | Checked by | Offline? |
|---|---|---|
| JavaScript, TypeScript, JSON, HTML, CSS, SQL, YAML | Parsers running in your browser (in a Web Worker) | Yes, once the page and that checker have loaded |
| Python, C++, Java, Ruby | The real compilers, in the companion [code-sandbox](https://github.com/Visaug36/code-sandbox) service | No, they need the server |

If a checker can't be downloaded (for example you went offline before using it), Lintwick says so with a Retry button instead of showing "No syntax errors found".

---

## Run it

```bash
npm install
npm run dev          # http://localhost:3030
npm test             # Vitest, all tests
npm run build        # production bundle in dist/
npm run preview      # serve the built bundle
```

The seven in-browser languages need no backend. For Python, C++, Java and Ruby, run [code-sandbox](https://github.com/Visaug36/code-sandbox) locally (it listens on `http://localhost:4000`, the default here), or set `VITE_SANDBOX_URL` at build time to point at a running instance. The site's origin also has to be on that service's CORS allowlist.

### Deployment

The live site is **Cloudflare Pages** at [lintwick.pages.dev](https://lintwick.pages.dev), building from `main` automatically. Every pull request also gets its own preview build. There is no other deploy path.

Because Cloudflare owns the build, `VITE_SANDBOX_URL` is set in the Cloudflare Pages dashboard, not in this repo. Its current value is:

```
VITE_SANDBOX_URL=https://syntax-checker-backend-mhpo.onrender.com
```

Change it there, not here. The backend keeps a CORS allowlist (`DEFAULT_ORIGINS` in code-sandbox's `server.js`), so a new frontend origin has to be added there before it can reach `/check`.

The backend runs on **Render's free tier**, which puts it to sleep after about 15 minutes without traffic and takes about a minute to wake. To hide most of that wait, the page pings `/health` as soon as it opens (`src/checkers/_backend.js`), so the server is usually awake by the time someone checks Python, C++, Java or Ruby. While it wakes, a short loading screen (20 seconds at most, with a **Start coding** button to skip it) and then a small corner notice explain what's happening. Checks sent during the wake-up wait for it instead of timing out, and a request that does time out is retried once.

Everything stays free to run: no paid APIs, no accounts, no tracking. "My mistakes" lives in `localStorage` and never leaves the browser.

---

## How it works

### Architecture

```
src/
├── main.jsx                  # React entry point
├── App.jsx                   # Main component: editor lifecycle, state, wiring
├── _empty-stub.js            # Stands in for Node-only modules (path, fs) in the browser bundle
├── editor/
│   ├── setup.js              # CodeMirror 6 factory (language + theme compartments)
│   └── themes.js             # Day (Study Cards) and night (Night Shift) syntax colours
├── hooks/
│   ├── useChecker.js         # Debounced, sequence-guarded syntax checks
│   ├── useRunner.js          # Run button / Output panel state
│   └── useBackendStatus.js   # Live status of the compiler-server warm-up
├── checkers/                 # "What's wrong with this code?" (syntax checking)
│   ├── index.js              # Registry, language detection, worker bridge
│   ├── samples.js            # Broken sample snippets per language
│   ├── classics.js           # "Classic mistakes": 30 short lessons, each with its broken code
│   ├── _worker.js            # Web Worker host for the in-browser checkers
│   ├── _backend.js           # Backend URL + page-load warm-up of the compiler server
│   ├── _remote.js            # /check client for Python, C++, Java, Ruby
│   ├── javascript.js         # @babel/parser with retry-based multi-error loop
│   ├── typescript.js         # Same loop with typescript + jsx plugins
│   └── json.js, html.js, css.js, sql.js, yaml.js
├── runners/                  # "Run this code" (Output panel), all in the browser
│   ├── index.js              # Registry: which languages can run, and why not
│   ├── _sandboxWorker.js     # Isolated Worker that runs JS and captures console output
│   ├── javascript.js, typescript.js
│   ├── python.js             # Pyodide (CPython in WebAssembly), loaded from CDN on first run
│   ├── sql.js                # sql.js (SQLite in WebAssembly), loaded on first run
│   └── html.js               # Sandboxed iframe preview
├── components/
│   ├── TopBar.jsx            # Logo, Beginner mode switch, language picker, Run, theme toggle
│   ├── EditorPane.jsx        # Editor, Clear, Upload, Classic mistakes picker
│   ├── ResultsPane.jsx       # Problems / Output / My mistakes tabs, lesson card, empty and clean states
│   ├── ErrorCard.jsx         # One card per error: plain-English help, Fix it for me
│   ├── StatsPane.jsx         # "My mistakes": what you get wrong most, and how many you fixed
│   ├── OutputPane.jsx        # Program output and stdin box
│   ├── WarmupScreen.jsx      # Short loading screen while the compiler server wakes
│   ├── WarmupBanner.jsx      # Corner notice: waking / ready / can't reach
│   └── Footer.jsx
├── lib/
│   ├── errorKind.js          # Sorts each error into a kind (brackets, indentation, …) for its card colour
│   ├── explain.js            # Compiler message → what it means, why it happens, how to fix it, before/after
│   ├── autofix.js            # Safe one-click fixes for the most common mistakes
│   ├── mistakeStats.js       # Counting rules for "My mistakes" (kept in localStorage only)
│   └── exportReport.js       # Markdown report builder + download helper
└── styles/
    └── main.css              # All styling; day and night are two sets of CSS variables
```

Tests live in `tests/` (Vitest + happy-dom): `npm test`.

Each checker exports one function:

```js
check(code: string) => Diagnostic[]
// { line, column, severity, message, type }[]
```

The app runs the active checker on every keystroke (debounced 450 ms), pushes results into CodeMirror via `@codemirror/lint`, and renders the same results as cards.

### Beginner help

Every finished check flows through three small, pure modules in `src/lib/`, each with its own tests:

1. **`explain.js`** matches the checker's message (per language) against a catalogue of 61 known errors, each with a headline, *what*, *why*, *how to fix* and a before/after. Anything unmatched falls back to help for its kind (brackets, indentation, missing symbol, quotes). Every message in the tests was collected from the real checkers and compilers.
2. **`autofix.js`** offers a fix only when it can't make the code worse, for example adding a colon only after a block keyword. Each fix was run back through the real compilers to confirm the error goes away. The editor applies it as one undoable change.
3. **`mistakeStats.js`** decides what counts in *My mistakes*: a mistake counts once the check has finished and the code has been still for 4 seconds, or when *Fix it for me* is used on it. Mistakes are matched by message, so editing the broken line without fixing it isn't a fake fix. A counted mistake that disappears counts as fixed.

### The multi-error trick

Most JS parsers (acorn, Espree) stop at the first syntax error — so the UI would only ever show one problem at a time. `@babel/parser` has `errorRecovery: true`, but in practice it still throws on most real-world errors.

Fix in [`src/checkers/javascript.js`](src/checkers/javascript.js):

1. Try to parse.
2. If Babel throws, record the error, **mask the offending token** with whitespace, try again.
3. Repeat up to 5 times, bailing if the error location stops advancing.
4. Report at most **one diagnostic per line**.

Step 4 matters more than it sounds. Re-parsing source we have deliberately
damaged makes the parser rediscover the same break at shifting columns, so a
single missing `)` used to produce five diagnostics — three of them on the same
line. Capping at one per line keeps genuinely separate bugs while discarding
the artifacts of masking.

Result: three bugs on three lines → three distinct cards. The same loop powers
the TypeScript checker.

The parse itself is deliberately strict: `sourceType: 'module'` with no
`strictMode` override, because modules are strict by spec. Without that,
`0755`, `with (…)`, `function f(a, a)` and `delete x` all parsed clean.

There is exactly one exception. `allowReturnOutsideFunction` is on, so a
top-level `return` is accepted even though a real module would reject it —
people paste fragments lifted from inside a function constantly, and flagging
that reports on how the snippet was pasted rather than on the code. The flag
governs return placement only; nothing else is loosened.

### Python

**Python** is checked by CPython itself. The code-sandbox service feeds the source to Python's built-in `compile()`, so the errors reported are precisely the ones CPython reports — including indentation and tab/space mixing, which a hand-written parser tends to get wrong. `compile()` stops at the first error, so the service masks the offending line and recompiles, up to ten times, to surface more than one problem per file.

### Editor

CodeMirror 6 with `Compartment` reconfiguration so language and theme swap without rebuilding the editor state. A React `useRef` holds the `{ view, setLanguage, setTheme, setCode, pushDiagnostics }` handle so imperative updates don't collide with React's render cycle.

---

## Tests

`npm test` runs Vitest with happy-dom: the checkers against real broken code, the warm-up and retry logic, the explanations, fixes, classics and stats, and the error-card UI. GitHub Actions runs the same tests on every pull request into `main`.

When updating dependencies, use npm 10 (what Cloudflare and CI use) and finish with `rm -rf node_modules && npm ci && npm test && npm run build`. A lockfile written by npm 11 breaks `npm ci` under npm 10.

---

## Stack

Vite · React 18 · CodeMirror 6 · `@babel/parser` · `@codemirror/lint` · `css-tree` (classic CSS) · `lightningcss-wasm` (modern CSS — `@container`, `@layer`, nesting — loaded on demand) · `node-sql-parser` · `js-yaml`

---

Made by [Naram](https://github.com/Visaug36).

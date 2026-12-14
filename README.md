# Lintwick

A web app that surfaces **every** syntax error in a snippet of code — not just the first — across eleven languages.

Paste code, upload a file, or load a sample. Errors appear as red squigglies in the editor and as editorial numbered cards on the right. JavaScript, TypeScript, JSON, HTML, CSS, SQL and YAML are parsed entirely in the browser and keep working offline. Python, C++, Java and Ruby are checked by the companion code-sandbox service, so those four need a network connection.

**Languages:** JavaScript · TypeScript · Python · C++ · Java · Ruby · JSON · HTML · CSS · SQL · YAML

---

## Run it

The seven in-browser languages need no backend. Python, C++, Java and Ruby are checked by real compilers in the companion code-sandbox service (github.com/Visaug36/code-sandbox): set VITE_SANDBOX_URL at build time to point at your deployment, and add the site's origin to that service's CORS allowlist.

```bash
npm install
npm run dev          # http://localhost:3030
```

Build for production:

```bash
npm run build
npm run preview
```

The frontend is a static bundle. Set the VITE_SANDBOX_URL build variable to point the Python, C++, Java and Ruby checkers at a running code-sandbox instance; without it they fall back to http://localhost:4000.

### Deployment

The live site is **Cloudflare Pages** at [lintwick.pages.dev](https://lintwick.pages.dev), building from `main` automatically. It is the only deploy path — a second GitHub Pages workflow was removed once the repo rename broke it.

Because Cloudflare owns the build, `VITE_SANDBOX_URL` is configured in the Cloudflare Pages dashboard rather than anywhere in this repo. Its current value is:

```
VITE_SANDBOX_URL=https://syntax-checker-backend-mhpo.onrender.com
```

Change it there, not here. The backend also keeps a CORS allowlist, so a new frontend origin has to be added to `DEFAULT_ORIGINS` in code-sandbox's `server.js` before it can reach `/check`.

The backend runs on Render's free tier, which puts it to sleep after about 15 minutes without traffic and takes about a minute to wake it. To hide most of that wait, the page pings `/health` as soon as it opens (`src/checkers/_backend.js`), so the server is usually awake by the time someone checks Python, C++, Java or Ruby. While it wakes, a short loading screen (20 seconds at most, with a **Start coding** button to skip it) and then a small corner notice explain what's happening. Checks sent during the wake-up wait for it instead of timing out, and a request that does time out is retried once.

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

## Features

- Live checking on every keystroke (debounced)
- **Beginner mode** (on by default): each error card leads with a plain-English sentence, then what it means, why it happens, how to fix it, and a before/after example. The original compiler message stays underneath. With it off, an "Explain this" button opens the same help
- **Fix it for me**: one click fixes the safest common mistakes (missing colon, semicolon, closing bracket or quote, Ruby `end`, JSON trailing comma, Python 2 `print`). It's one undo step, and the code is re-checked straight away
- **Classic mistakes**: 30 short lessons across all 11 languages. Pick one and the broken code loads with a note on what to look for
- **My mistakes**: counts the kinds of mistake you make most and how many you've fixed. A mistake counts once it has stayed on screen for a few seconds, so half-typed lines don't. Samples and classics don't count. Stored only in this browser
- `⌘↵` / `Ctrl↵` force-check
- Day and night looks: **Study Cards** (warm paper, a pastel card per kind of mistake) by day, **Night Shift** (dark code-editor panels, green accent) by night. Follows the device's light/dark setting until you flip it
- Shared links from older versions still resolve: a `#s=` hash carrying base64 language + code is decoded on load. Nothing in the UI produces one any more — the Share button was retired — so this is inbound compatibility only
- Auto-detect language on paste or file upload (extension + content heuristics)
- Every error card is colour-coded by kind (brackets, indentation, missing symbol, quotes, other syntax) so beginners can tell problems apart at a glance
- Fonts: Lexend for reading, JetBrains Mono for code (ligatures off, so `=>` looks exactly as typed)

---

## Stack

Vite · React 18 · CodeMirror 6 · `@babel/parser` · `@codemirror/lint` · `css-tree` (classic CSS) · `lightningcss-wasm` (modern CSS — `@container`, `@layer`, nesting — loaded on demand) · `node-sql-parser` · `js-yaml`

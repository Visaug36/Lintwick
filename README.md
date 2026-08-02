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

Note that the backend runs on Render's free tier and sleeps when idle, so the first check of a compiled language after a quiet spell can take up to ~50s and may surface a timeout before the retry succeeds.

---

## How it works

### Architecture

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
│   ├── javascript.js       # @babel/parser with retry-based multi-error loop
│   ├── typescript.js       # Same loop with typescript+jsx plugins
│   ├── json.js, html.js, css.js, sql.js, yaml.js
└── components/ErrorCard.jsx
```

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
- `⌘↵` / `Ctrl↵` force-check
- Dark / light theme (swaps CodeMirror's `oneDark` under the hood)
- Shared links from older versions still resolve: a `#s=` hash carrying base64 language + code is decoded on load. Nothing in the UI produces one any more — the Share button was retired — so this is inbound compatibility only
- Auto-detect language on paste or file upload (extension + content heuristics)
- Editorial design: Fraunces / IBM Plex Sans / IBM Plex Mono, warm cream paper in light mode, SVG grain overlay, hairline rules, staggered load-in animations

---

## Stack

Vite · React 18 · CodeMirror 6 · `@babel/parser` · `@codemirror/lint` · `css-tree` (classic CSS) · `lightningcss-wasm` (modern CSS — `@container`, `@layer`, nesting — loaded on demand) · `node-sql-parser` · `js-yaml`

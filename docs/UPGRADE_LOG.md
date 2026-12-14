# Lintwick 2.0 upgrade log

A running record of the Lintwick 2.0 upgrade: each phase, the commands run and
why, the decisions made, and the problems hit. Covers both repositories:

- **Frontend:** `Visaug36/Lintwick` (React + Vite, deployed on Cloudflare Pages from `main`)
- **Backend:** `Visaug36/code-sandbox` (Express + real compilers, deployed on Render's free tier)

---

## Phase 0: Recon (Dec 13, 2026)

Goal: understand the project as it is before changing anything.

| Command | Why |
|---|---|
| `git clone https://github.com/Visaug36/Lintwick.git` | Get the frontend |
| `git clone https://github.com/Visaug36/code-sandbox.git` | Get the backend |
| `npm install` (frontend) | Install dependencies from the lockfile |
| `npm test` | Baseline: **11 test files, 75 tests, all passing** |
| `npm run dev` | Confirm the dev server starts (it serves on port 3030) |
| `npm audit` / `npm outdated` (both repos) | Find vulnerable and outdated packages |

Findings:

1. **Cold start bug.** `src/checkers/_remote.js` waited 45 seconds for `/check` and
   then gave up. Network errors and 5xx answers were retried once, but a *timeout*
   was not. Render's free tier takes about a minute to wake a sleeping server, so
   the first Python/C++/Java/Ruby check after a quiet spell always failed.
2. **The backend already had `GET /health`**, which is a cheap way to wake it.
3. **README:** the folders it listed (`checkers/`, `editor/`, `lib/`, `styles/`)
   do exist, but it left out `runners/`, `useRunner`, most components and the
   whole Run / Output feature.
4. **Dependencies:** frontend `npm audit` showed 13 warnings (1 low, 4 moderate,
   8 high); only `js-yaml` and `source-map-js` were in code that ships to users.
   Backend showed 3 (`qs` moderate, `body-parser` high, `proxy-addr` critical),
   all inside Express 4.
5. Render's last backend deploy was **July 29, 2026**.

---

## Phase 1: Fix what's broken (Dec 13, 2026)

Branch: `phase-1-fixes` in both repos.

### 1.1 Cold start: decision

Options considered (all free):

| Option | Notes |
|---|---|
| A. GitHub Actions cron pings `/health` every 10 min, 24/7 | Uses ~744 of Render's 750 free instance hours a month, almost no spare. GitHub disables scheduled workflows after 60 days without repo activity, and cron runs can be late. |
| B. Warm up on page load | No extra hours. A very quick first check can still wait. |
| C. Mix: B + daytime-only cron | Covers study hours, about 500 hours a month. |
| Move to another host | Ruled out: Hugging Face stopped allowing new free Docker Spaces (mid-2026); the other free hosts that don't sleep need a credit card. |

**Naram picked B (warm up on page load)**, and asked for a small notice that it
takes about a minute, some little animations, and a loading screen of about
20 seconds so the wait feels shorter, but not a full one-minute screen.

### 1.2 Cold start: what was built

- **`src/checkers/_backend.js` (new).** Holds the backend URL (moved out of
  `_remote.js`) and the warm-up. On page load it pings `/health` every few
  seconds until the server answers with its real JSON (`{ ok: true }`), giving up
  after 100 seconds. Status: `idle → checking → waking → ready` (or `offline`).
  A reply within 1.5 s means the server was already awake, so nothing is shown.
  Render's HTML holding page is not counted as "awake". If the browser is
  offline, it skips the warm-up.
- **`src/checkers/_remote.js`.** Before sending `/check`, waits for any warm-up in
  flight, so a check never races a sleeping server. **Timeouts are now retried
  once**, like network errors. A successful check marks the server as ready.
  Friendlier timeout message.
- **`src/hooks/useBackendStatus.js` (new).** React hook exposing the status and a
  seconds counter.
- **`src/components/WarmupScreen.jsx` (new).** The loading screen: animated
  `{ • • • }` braces, "Starting the compiler server… this can take up to a minute
  the first time", a progress bar, a tip that changes every 5 seconds, and a
  **Start coding** button. It closes itself after **20 seconds** (or on the
  button, or Escape) and hands over to the banner. Focus goes to the button for
  keyboard users; `prefers-reduced-motion` turns the animations off. It is not
  shown when pointing at a local dev backend.
- **`src/components/WarmupBanner.jsx` (new).** Small corner notice: "Compiler
  server is waking up (27s)…" with a spinner, then "ready ✓" for a few seconds,
  or "Can't reach the compiler server… JavaScript, TypeScript, HTML, CSS, JSON,
  SQL and YAML still work offline" with a **Retry** button.
- **`ResultsPane.jsx`.** The loading state for Python/C++/Java/Ruby now says
  "Starting the compiler server…" with the seconds so far while it wakes
  (the old copy said "about 30 seconds", which was wrong).
- **`main.css`.** Styles for the above, built on the existing colour variables so
  light and dark mode both work. Mobile: the banner spans the screen width.

### 1.3 Tests added

- `tests/backend.test.js`: fast server goes straight to ready (no screen flash),
  slow server reports waking then ready, Render holding page not counted, gives
  up as offline, one shared warm-up for many callers, checks wait for the
  warm-up, offline browser skips it.
- `tests/warmup-ui.test.js`: renders the screen and banner in happy-dom; checks
  the copy, Start coding, the 20-second cap, Escape, the seconds counter, the
  ready message, silence when already awake, and Retry.
- `tests/remote.test.js`: new test that a timeout is retried.

Result: **13 files, 92 tests, all passing** (was 75).

### 1.4 README

Rewrote the architecture tree to match the real code (`runners/`, all hooks,
all components, the new warm-up files) and replaced the cold-start note with a
description of the new behaviour.

### 1.5 Dependencies: frontend

| Command | Why / result |
|---|---|
| `npm audit fix` | **Crashed** with npm 10 (`Cannot read properties of null (reading 'edgesOut')`, an npm bug). |
| `npx npm@11 update` | Worked, but the lockfile it wrote **failed `npm ci` under npm 10** (missing esbuild 0.28 entries). Cloudflare installs with `npm ci`, so this would have broken the live build. Reverted. |
| `npm install js-yaml@^4.3.3 happy-dom@^20.14.6` | Targeted upgrades with npm 10. |
| `npm update @babel/parser @codemirror/* lightningcss-wasm source-map-js postcss nanoid browserslist …` | In-range updates of the rest. |
| `rm -rf node_modules && npm ci && npm test && npm run build` | Proves a clean install the way Cloudflare does it still works. |

Updated: `js-yaml` 4.1.1 → 4.3.3 (fixes 2 high CPU-exhaustion advisories, ships
to users), `source-map-js` → 1.3.0, all `@codemirror/*` packages to their latest
6.x, `@babel/parser` 7.29.x, `lightningcss-wasm` 1.33, `happy-dom` 20.14.6, plus
transitive `postcss`, `nanoid`, `browserslist`, `ws`.

Audit: **13 warnings → 5**, and none of the 5 is in code that ships to users:

- `esbuild` (via Vite 5): affects the **dev server only**. The fix is Vite 8, a
  major upgrade; left for a separate decision.
- `vitest` / `@vitest/mocker` 4.1.5: test runner only. `vitest@4.1.12` makes
  npm 10 crash (same `edgesOut` bug), so it stays for now.
- `happy-dom` < 21: test environment only. `happy-dom@21` also triggers the npm 10
  crash.

Kept on purpose: React 18 (19 is a major change), Vite 5, `css-tree` 2,
`node-sql-parser` 4.

### 1.6 Dependencies and fixes: backend (`code-sandbox`)

| Change | Why |
|---|---|
| `npm install express@^4.22.3` | Pulls patched `qs`, `body-parser`, `proxy-addr`: **3 warnings → 0**. |
| `Dockerfile`: `node:20-bookworm-slim` → `node:22-bookworm-slim` | Node 20 reached end of life in April 2026; Node 22 is supported (LTS) until April 2027. |
| `runners/syntax/_parsers.js`: Ruby regex accepts the `ruby: <file>:<line>: … (SyntaxError)` format | Found while smoke-testing: with Ruby 3.3+ a missing `end` came back with **zero** diagnostics. Render's image (Debian bookworm, Ruby 3.1) prints the older format, so production wasn't affected yet, but any newer Ruby would silently hide errors. |
| `test/parsers.test.js` + `"test": "node --test"` | Tests for both Ruby formats and clean code. |

Smoke test, run locally in host mode: `GET /health` → `{"ok":true,…}`;
`POST /check` returns the right diagnostics for broken Python and Ruby, with the
CORS header for `http://localhost:3030`.

Merging the backend PR makes Render rebuild the image, which also picks up the
current Debian packages, including the Ruby security fixes Render flagged on
Nov 20, 2026.

### 1.7 Problems hit

- npm 10's `edgesOut` crash on `npm audit fix` / `npm update` / some installs (see 1.5).
- npm 11 lockfiles are not `npm ci`-compatible with npm 10 here; stayed on npm 10.
- This work session could not reach `lintwick.pages.dev` or the Render URL
  (network policy), and no browser was available for screenshots, so the UI was
  checked with component tests instead. Render's log API was unavailable at the time.

---

## Phase 2: New look (Dec 14, 2026)

Branch: `phase-2-restyle` (built on `phase-1-fixes`, which was not merged yet).

### 2.1 Three directions

Drawn as a design canvas with a mockup of the main screen, palettes for light
and dark, and fonts for each:

| Direction | Idea | Fonts |
|---|---|---|
| 1. Study Cards | Soft pastel card per kind of mistake, rounded, friendly | Lexend + JetBrains Mono |
| 2. Night Shift | Dark code-editor panels, green accent, coloured error chips | Space Grotesk + JetBrains Mono |
| 3. Red Pen Notebook | Squared paper, red-pen circles, handwritten teacher notes | Inter + Caveat + Fira Code |

**Naram picked "1 and 2, day and night"**: Study Cards is the light (day)
theme and Night Shift is the dark (night) theme.

Decision made on the way: one font set for both modes (Lexend for reading,
JetBrains Mono for code), so switching theme doesn't change the shape of the
text under the student's eyes. Night Shift keeps its own character through
colours, tighter corners, mono error chips and uppercase tabs.

### 2.2 What changed

- **`src/styles/main.css`, rewritten.** Day and night are two sets of CSS
  variables (`:root` and `[data-theme="dark"]`): colours, radii, shadows. One
  layout, one set of class names. Day: warm paper `#FBF8F3`, white panels with
  20px corners, indigo accent `#4B4BC8`, whole cards in pastel. Night: `#0A0E14`
  / `#0D1117` / `#161B22` panels with 12px corners, green accent `#7EE787`,
  dark cards with a coloured chip. The phase 1 warm-up screen and banner now use
  the same variables.
- **`src/lib/errorKind.js` (new).** Sorts each error into a kind from its
  message: brackets, indentation, missing symbol, quotes, other syntax, warning,
  connection. Each kind has its own colour pair. Tests: `tests/errorKind.test.js`.
- **`ErrorCard.jsx`.** Shows the kind ("BRACKETS", "INDENTATION"…) instead of
  the parser's internal type, colours the card by kind, and trims the line's
  leading indentation from the code snippet so nested lines stay on the card.
- **`TopBar.jsx`.** New brand mark `{ }`, tagline "find every mistake, learn
  every fix", language picker as a pill, "N problems" badge, Run as the main
  button, ☾ / ☀ toggle labelled "night mode" / "day mode".
- **`src/editor/themes.js` (new).** Syntax colours for day and night (replaces
  CodeMirror's One Dark, which was removed from `package.json`).
  `@lezer/highlight` is now a direct dependency (it was already installed as part
  of CodeMirror).
- **`setup.js`.** Bigger code font (14.5px), wavy underlines on errors, colours
  from the CSS variables.
- **`App.jsx`.** With no saved choice, the app follows the device's light/dark
  setting; a choice is saved only when the toggle is pressed. The browser's
  `theme-color` follows the mode.
- **Code ligatures off**, so `=>`, `!=` and `**` look exactly as typed.
- **Icon.** New `public/icon.svg` (white braces with a coral dot on indigo) and
  regenerated `favicon.png`, `icon-32/180/192/512.png` with a small Pillow
  script. `index.html` and `manifest.webmanifest` use the new colours, fonts and
  description.
- **Copy.** "Your code", "Ready when you are.", "Your Python looks good.", "Made by".
- **Phone layout.** Under 900px the page scrolls as one column; the language
  picker gets its own row and Run stretches to fill the next.

### 2.3 Accessibility checks

Contrast was computed for every text/background pair in both themes (WCAG):
all body text, labels and card text are 4.7:1 or higher (most 5.5–9:1); line
numbers were darkened to pass. Real `<button>`s throughout, 40px+ controls,
visible focus ring in the accent colour, cards still keyboard-reachable
(Enter jumps to the line), animations off under `prefers-reduced-motion`.

### 2.4 Screenshots

A headless Chromium from the `@sparticuz/chromium` npm package (Playwright's
own browser download was blocked in this environment) driven by
`puppeteer-core`, outside the repo, against `npm run dev` plus a local
code-sandbox in host mode. Saved in `docs/screenshots/`:

- `before-day.png`, `before-night.png`: the old editorial look (from `main`)
- `after-day.png`, `after-night.png`: day with the Python sample, night with the JavaScript sample
- `after-phone-day.png`, `after-phone-night.png`: 390×844
- `warmup-screen-day.png`: the phase 1 loading screen in the new style (mocked sleeping server)

### 2.5 Results

`npm test`: 14 files, 99 tests pass. `npm run build` passes. A clean `npm ci`
with npm 10 works.

## Phase 3: Beginner features (Dec 14, 2026)

Naram picked all five ideas. Everything runs in the browser, so it works
offline for the in-browser languages and costs nothing to host.

### 3.1 What was built

- **Plain-English explanations** (`src/lib/explain.js`). 61 entries matched to
  the real messages each checker gives (Python, C++, Java, Ruby, JS/TS, JSON,
  HTML, CSS, SQL, YAML), plus fallbacks by kind for anything unmatched. Each
  gives a one-line headline, what it means, why it happens, how to fix it and
  a before/after. Every message the tests feed in was collected from the real
  checkers, including the live compilers on the backend.
- **Beginner mode** switch in the top bar, on by default and remembered. On:
  the card headline is the plain sentence, help is open, the compiler's own
  words sit underneath ("The checker says:"). Off: the old card plus an
  "Explain this" button.
- **Fix it for me** (`src/lib/autofix.js`). Only fixes that can't make things
  worse: Python missing colon (block keywords only), Python unclosed bracket on
  a one-line statement, Python 2 `print`, unterminated string (Python/JS/TS),
  JS missing semicolon, C++ and Java missing `;`, Ruby missing `end`, JSON
  trailing comma. Applied as one undoable edit, then re-checked. Each fix was
  run back through the real compilers to confirm the error goes away.
- **Classic mistakes** (`src/checkers/classics.js`): 30 lessons over 11
  languages, in a picker under the editor. Loading one shows a short lesson
  card above the errors. Every classic was checked to make sure its checker
  really catches it and the explanation matches.
- **My mistakes** tab (`src/lib/mistakeStats.js`, `StatsPane.jsx`): mistakes
  spotted and fixed, bars by kind, your three most common, by language, and a
  Reset button. Kept in `localStorage` only.

### 3.2 Counting rules for My mistakes

The first version counted a mistake once it survived two checks. That never
fired while typing: a check only runs when the code changes, and the remote
cache hands back the same result object, so React didn't see a change. Now:

- A mistake counts once a check has finished and the code has been still for
  4 seconds (any keystroke cancels it), or when "Fix it for me" is used on it.
- A counted mistake that disappears while code is still there counts as fixed.
- Mistakes are matched by message, not line, so editing the broken line
  without fixing it, or adding lines above it, isn't a fake fix.
- Samples, classics and "server waking up" notices never count.

Confirmed in the app: typing a broken Python function, then using Fix it for
me, shows 4 spotted and 2 fixed.

### 3.3 Phone layout

On a 390px screen the Beginner switch now shares a row with the language
picker, and the three result tabs fit on one line with "Copy report" below.

### 3.4 Screenshots

Same setup as phase 2. Added to `docs/screenshots/`: `beginner-mode-day.png`
(a classic loaded, help open, Fix button), `explain-night.png` (Beginner mode
off, Explain this opened), `my-mistakes-day.png`, `beginner-phone-day.png`.

### 3.5 Results

`npm test`: 18 files, 213 tests pass. `npm run build` passes (the existing
"chunk larger than 500 kB" notice is unchanged). A clean `npm ci` with npm 10
works. No new dependencies, no new services, no dashboard changes.

## Phase 4: Polish and README (Dec 14, 2026)

### 4.1 Checks

- **Accessibility:** ran axe-core on day and night, desktop and phone, with
  the Problems, Output and My mistakes tabs open. It found 5 kinds of issue;
  all are fixed and the same run now reports none.
  - The error card was a button with buttons inside it. The card is now a
    plain card (still clickable with a mouse), and its "Line N, col M" is a
    real button that jumps to the line, so keyboards and screen readers get
    one clear control.
  - The editor had no name for screen readers; it is now "Code editor".
  - Three buttons and links had a spoken name that didn't match their visible
    text (Copy report, Copy, @Visaug36). Fixed.
- **Console:** no errors or warnings in any of those views.
- **Offline:** found a real bug. If the connection dropped before a
  language's checker had loaded, the app showed "No syntax errors found" for
  broken code. Now it shows "Couldn't load the JavaScript checker. Check your
  connection, then press Retry." and Retry works once back online. The page
  also retries the download instead of remembering the failure. These notices
  don't underline line 1 and never count in My mistakes.

### 4.2 Other polish

- Language names in messages: "Your JavaScript looks good" (was
  "Javascript"), likewise TypeScript, JSON, HTML, CSS, SQL, YAML.
- Bracket examples in the help now use the bracket the student actually
  typed: an unclosed `[` shows `nums = [1, 2, 3` → `nums = [1, 2, 3]`.
- The JavaScript sample's first line said "Three distinct errors" while five
  cards appeared (one missing `{` causes errors on several lines). It now says
  so.
- "Fix it for me" no longer breaks mid-phrase on a phone.
- Link previews: `og:` and Twitter tags plus a 1200×630 `public/og-image.png`,
  so a shared link shows a card on WhatsApp, Discord or LinkedIn.
- `package.json` is now `lintwick` version `2.0.0`.

### 4.3 README and manual steps

- README rewritten: what it does for students, before/after table, where each
  language is checked and whether it works offline, running and deploying,
  how the beginner help works, tests.
- `docs/MANUAL_STEPS.md`: merge order, the base-branch catch when merging
  stacked pull requests, which dashboards need nothing, one optional free
  Render setting (Health Check Path `/health`), and a quick check.

### 4.4 Screenshots

`after-day.png`, `after-night.png`, `after-phone-day.png`,
`after-phone-night.png` retaken with the final design, plus
`offline-night.png` (the new connection notice).

### 4.5 Results

`npm test`: 19 files, 218 tests pass. `npm run build` passes. A clean `npm ci`
with npm 10 works. No new dependencies, no new services, no dashboard changes.

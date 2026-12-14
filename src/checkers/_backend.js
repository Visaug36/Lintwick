// Shared connection to the code-sandbox backend (Python, C++, Java, Ruby).
//
// Two jobs live here:
//   1. Resolve the backend's base URL (used by _remote.js for /check).
//   2. Warm the backend up as soon as the page opens.
//
// Why warm up: the backend runs on Render's free tier, which puts the server
// to sleep after ~15 minutes without traffic and takes about a minute to wake
// it again. Before this module, the first Python/C++/Java/Ruby check after a
// quiet spell was what woke the server, and it usually timed out on the way.
// Now the page pings /health the moment it loads, so the server is usually
// awake (or well on its way) by the time someone has typed their code.
//
// Status flow:
//   idle ──startWarmup()──▶ checking ──fast reply──▶ ready
//                              │
//                              └─slow/failing──▶ waking ──reply──▶ ready
//                                                   └─gave up──▶ offline
//
// The UI subscribes to status changes to show the "waking up" screen/banner.

// ── Base URL ────────────────────────────────────────────────────────────────
// Resolution order:
//   1. ?backend=<url> URL param   — runtime override, useful for QA / forks
//   2. VITE_SANDBOX_URL build env — set in the Cloudflare Pages dashboard
//   3. localhost:4000              — dev default (matches code-sandbox `npm start`)
export function resolveBaseUrl() {
  if (typeof window !== 'undefined') {
    const fromQuery = new URLSearchParams(window.location.search).get('backend')
    if (fromQuery) return fromQuery.replace(/\/$/, '')
  }
  return (import.meta.env.VITE_SANDBOX_URL || 'http://localhost:4000').replace(/\/$/, '')
}
export const BASE_URL = resolveBaseUrl()

// True when pointing at a local dev backend. The UI skips the full-screen
// loading screen in that case: a local server either answers instantly or
// isn't running at all, and neither is worth a 20-second screen.
export const IS_LOCAL_BACKEND = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(BASE_URL)

// ── Timings ─────────────────────────────────────────────────────────────────
export const WARMUP = {
  FAST_MS:        1_500,  // a reply this quick means it was already awake: show nothing
  ATTEMPT_MS:    10_000,  // per-ping timeout
  POLL_GAP_MS:    3_000,  // pause between pings while it wakes
  GIVE_UP_MS:   100_000,  // Render quotes ~1 min; leave headroom before calling it offline
}

// ── State ───────────────────────────────────────────────────────────────────
let state = { status: 'idle', startedAt: null, readyAt: null }
let warmupPromise = null
const listeners = new Set()

function setState(patch) {
  state = { ...state, ...patch }
  for (const fn of listeners) fn(state)
}

export function getBackendState() { return state }

export function subscribeBackend(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// Exposed for tests only.
export function _resetBackendForTests() {
  state = { status: 'idle', startedAt: null, readyAt: null }
  warmupPromise = null
  listeners.clear()
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

async function pingOnce() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), WARMUP.ATTEMPT_MS)
  try {
    const res = await fetch(`${BASE_URL}/health`, { signal: controller.signal, cache: 'no-store' })
    if (!res.ok) return false
    // While Render is spinning up it can answer with its own HTML holding page.
    // Only the backend's real JSON counts as "awake".
    const body = await res.json().catch(() => null)
    return body?.ok === true
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Start waking the backend. Safe to call many times: every caller shares one
 * warm-up. Resolves to 'ready' or 'offline'.
 */
export function startWarmup() {
  if (warmupPromise) return warmupPromise
  if (state.status === 'ready') return Promise.resolve('ready')

  // No network at all: don't pretend to wake anything.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setState({ status: 'offline' })
    return Promise.resolve('offline')
  }

  const startedAt = Date.now()
  setState({ status: 'checking', startedAt })

  // If the first ping hasn't come back within FAST_MS, tell the UI the server
  // is waking. A fast reply settles to 'ready' before this fires, so a warm
  // server never flashes the waking screen.
  const wakingTimer = setTimeout(() => {
    if (state.status === 'checking') setState({ status: 'waking' })
  }, WARMUP.FAST_MS)

  warmupPromise = (async () => {
    while (Date.now() - startedAt < WARMUP.GIVE_UP_MS) {
      const attemptStarted = Date.now()
      if (await pingOnce()) {
        clearTimeout(wakingTimer)
        setState({ status: 'ready', readyAt: Date.now() })
        return 'ready'
      }
      // A failed ping that returned quickly would otherwise spin; space them out.
      if (state.status === 'checking') setState({ status: 'waking' })
      const spent = Date.now() - attemptStarted
      await sleep(Math.max(0, WARMUP.POLL_GAP_MS - spent))
    }
    clearTimeout(wakingTimer)
    setState({ status: 'offline' })
    return 'offline'
  })().finally(() => { warmupPromise = null })

  return warmupPromise
}

/**
 * Called before a /check request. If a warm-up is in flight, wait for it so
 * the check doesn't race a sleeping server and time out. Returns immediately
 * when the server is already known to be awake or no warm-up has started.
 */
export async function waitForBackend() {
  if (warmupPromise) return warmupPromise
  return state.status
}

/** Mark the backend as awake (e.g. after a successful /check). */
export function markBackendReady() {
  if (state.status !== 'ready') setState({ status: 'ready', readyAt: Date.now() })
}

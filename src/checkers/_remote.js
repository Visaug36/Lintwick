// Backend-driven syntax checking for compiled languages (Python, C++, Java,
// Ruby) where browser-only parsers can't match real compiler error messages.
//
// The backend URL and the page-load warm-up live in ./_backend.js. Before each
// request we wait for any warm-up in flight, so a check never races a server
// that is still waking up on Render's free tier.
import { BASE_URL, waitForBackend, markBackendReady } from './_backend.js'

const cache = new Map() // code → diagnostics, capped to ~64 entries

const REQUEST_TIMEOUT_MS = 45_000  // long enough for Render cold start
const RETRY_DELAY_MS     = 1_500   // single retry on transient network failure

export const REMOTE_LANGUAGES = ['cpp', 'java', 'ruby', 'python']

export async function checkRemote(language, code) {
  if (!code.trim()) return []

  const cacheKey = `${language}:${code}`
  if (cache.has(cacheKey)) return cache.get(cacheKey)

  await waitForBackend()
  const result = await fetchWithRetry(language, code)
  if (result.diagnostics) {
    markBackendReady()
    if (cache.size > 64) cache.delete(cache.keys().next().value)
    cache.set(cacheKey, result.diagnostics)
  }
  return result.diagnostics ?? result.error
}

async function fetchWithRetry(language, code) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

      const res = await fetch(`${BASE_URL}/check`, {
        method:  'POST',
        headers: { 'content-type': 'application/json' },
        body:    JSON.stringify({ language, code }),
        signal:  controller.signal,
      })
      clearTimeout(timer)

      // Rate limited — surface the retry-after time, do NOT auto-retry
      if (res.status === 429) {
        const data = await res.json().catch(() => ({}))
        return {
          error: [{
            line: 1, column: 0, severity: 'error',
            message: data.hint || 'Rate limited — slow down a bit and try again.',
            type: 'Network',
          }],
        }
      }

      if (!res.ok) {
        // 5xx — try once more after a beat
        if (res.status >= 500 && attempt === 1) {
          await sleep(RETRY_DELAY_MS)
          continue
        }
        return {
          error: [{
            line: 1, column: 0, severity: 'error',
            message: `Sandbox unreachable (HTTP ${res.status}). The backend may be sleeping — retry in a few seconds.`,
            type: 'Network',
          }],
        }
      }

      const { diagnostics = [] } = await res.json()
      return { diagnostics }
    } catch (err) {
      // Network error or timeout — retry once. A timeout usually means the
      // server was still waking up, and the second attempt is the one that
      // lands. (Before Lintwick 2.0 timeouts were never retried, which is why
      // the first check after a quiet spell always failed.)
      if (attempt === 1) {
        await sleep(RETRY_DELAY_MS)
        continue
      }
      const isTimeout = err.name === 'AbortError'
      return {
        error: [{
          line: 1, column: 0, severity: 'error',
          message: isTimeout
            ? 'The compiler server is taking longer than usual to answer. It may still be waking up — press Retry in a few seconds.'
            : `Cannot reach syntax server: ${err.message}. Working offline — try refreshing.`,
          type: 'Network',
        }],
      }
    }
  }
  return { error: [{ line: 1, column: 0, severity: 'error', message: 'Unknown network error', type: 'Network' }] }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

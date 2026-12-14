import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  startWarmup, waitForBackend, getBackendState, subscribeBackend,
  markBackendReady, WARMUP, _resetBackendForTests,
} from '../src/checkers/_backend.js'

// The warm-up pings /health on page load so Render's sleeping free-tier
// server is awake before the first Python/C++/Java/Ruby check. These tests
// shrink the timings so the whole state machine runs in milliseconds.

const ORIGINAL = { ...WARMUP }
let originalFetch

const healthy = () => ({ ok: true, status: 200, json: async () => ({ ok: true }) })
const holdingPage = () => ({ ok: true, status: 200, json: async () => { throw new Error('html') } })

beforeEach(() => {
  _resetBackendForTests()
  originalFetch = globalThis.fetch
  Object.assign(WARMUP, { FAST_MS: 30, ATTEMPT_MS: 200, POLL_GAP_MS: 10, GIVE_UP_MS: 300 })
})

afterEach(() => {
  globalThis.fetch = originalFetch
  Object.assign(WARMUP, ORIGINAL)
  vi.restoreAllMocks()
})

describe('backend warm-up', () => {
  it('pings /health and goes straight to ready when the server is awake', async () => {
    const seen = []
    subscribeBackend(s => seen.push(s.status))
    globalThis.fetch = vi.fn(async (url) => {
      expect(url).toMatch(/\/health$/)
      return healthy()
    })

    expect(await startWarmup()).toBe('ready')
    expect(getBackendState().status).toBe('ready')
    expect(seen).not.toContain('waking') // a warm server never flashes the screen
  })

  it('reports waking while the server is slow, then ready', async () => {
    const seen = []
    subscribeBackend(s => seen.push(s.status))
    let calls = 0
    globalThis.fetch = vi.fn(async () => {
      calls++
      if (calls < 3) throw new TypeError('Failed to fetch')
      return healthy()
    })

    expect(await startWarmup()).toBe('ready')
    expect(seen).toContain('waking')
    expect(seen.at(-1)).toBe('ready')
    expect(calls).toBe(3)
  })

  it("doesn't count Render's HTML holding page as awake", async () => {
    let calls = 0
    globalThis.fetch = vi.fn(async () => (++calls < 2 ? holdingPage() : healthy()))
    expect(await startWarmup()).toBe('ready')
    expect(calls).toBe(2)
  })

  it('gives up and reports offline when the server never answers', async () => {
    globalThis.fetch = vi.fn(async () => { throw new TypeError('Failed to fetch') })
    expect(await startWarmup()).toBe('offline')
    expect(getBackendState().status).toBe('offline')
  })

  it('shares one warm-up between callers', async () => {
    globalThis.fetch = vi.fn(async () => healthy())
    const [a, b] = await Promise.all([startWarmup(), startWarmup()])
    expect(a).toBe('ready')
    expect(b).toBe('ready')
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
  })

  it('waitForBackend waits for a warm-up in flight', async () => {
    let release
    globalThis.fetch = vi.fn(() => new Promise(r => { release = () => r(healthy()) }))
    startWarmup()
    const waiting = waitForBackend()
    let settled = false
    waiting.then(() => { settled = true })
    await new Promise(r => setTimeout(r, 20))
    expect(settled).toBe(false)
    release()
    expect(await waiting).toBe('ready')
  })

  it('skips the warm-up when the browser is offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    globalThis.fetch = vi.fn()
    expect(await startWarmup()).toBe('offline')
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('markBackendReady flips the status after a successful check', () => {
    markBackendReady()
    expect(getBackendState().status).toBe('ready')
  })
})

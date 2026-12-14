import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createElement as h, act } from 'react'
import { createRoot } from 'react-dom/client'
import WarmupScreen, { SCREEN_SECONDS } from '../src/components/WarmupScreen.jsx'
import WarmupBanner from '../src/components/WarmupBanner.jsx'

// Render the warm-up UI in happy-dom and check what a student would see.
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let container, root
beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
})

const render = (el) => act(() => root.render(el))

describe('WarmupScreen', () => {
  it('explains the wait and offers a way out', () => {
    render(h(WarmupScreen, { elapsed: 3, onDismiss: () => {} }))
    const text = container.textContent
    expect(text).toContain('Starting the compiler server')
    expect(text).toContain('up to a minute the first time')
    expect(container.querySelector('[role="dialog"]')).not.toBeNull()
    expect(container.querySelector('.warmup-skip').textContent).toBe('Start coding')
  })

  it('dismisses when "Start coding" is pressed', () => {
    vi.useFakeTimers()
    const onDismiss = vi.fn()
    render(h(WarmupScreen, { elapsed: 2, onDismiss }))
    act(() => container.querySelector('.warmup-skip').click())
    act(() => vi.advanceTimersByTime(300))
    expect(onDismiss).toHaveBeenCalled()
  })

  it(`closes itself after ${SCREEN_SECONDS} seconds, not the full minute`, () => {
    vi.useFakeTimers()
    const onDismiss = vi.fn()
    render(h(WarmupScreen, { elapsed: SCREEN_SECONDS, onDismiss }))
    act(() => vi.advanceTimersByTime(300))
    expect(onDismiss).toHaveBeenCalled()
    expect(SCREEN_SECONDS).toBeLessThanOrEqual(20)
  })

  it('dismisses on Escape', () => {
    vi.useFakeTimers()
    const onDismiss = vi.fn()
    render(h(WarmupScreen, { elapsed: 1, onDismiss }))
    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    act(() => vi.advanceTimersByTime(300))
    expect(onDismiss).toHaveBeenCalled()
  })
})

describe('WarmupBanner', () => {
  it('counts seconds while the server wakes', () => {
    render(h(WarmupBanner, { status: 'waking', elapsed: 27, onRetry: () => {} }))
    expect(container.textContent).toContain('waking up')
    expect(container.textContent).toContain('27s')
  })

  it('says it is ready after a wake-up', () => {
    render(h(WarmupBanner, { status: 'waking', elapsed: 40, onRetry: () => {} }))
    render(h(WarmupBanner, { status: 'ready', elapsed: 41, onRetry: () => {} }))
    expect(container.textContent).toContain('ready')
  })

  it('stays silent when the server was already awake', () => {
    render(h(WarmupBanner, { status: 'ready', elapsed: 0, onRetry: () => {} }))
    expect(container.textContent).toBe('')
  })

  it('offers Retry when the server cannot be reached', () => {
    const onRetry = vi.fn()
    render(h(WarmupBanner, { status: 'offline', elapsed: 100, onRetry }))
    expect(container.textContent).toContain('still work offline')
    act(() => container.querySelector('.warmup-banner-btn').click())
    expect(onRetry).toHaveBeenCalled()
  })
})

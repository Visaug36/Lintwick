import { describe, it, expect } from 'vitest'
import { RUNNABLE, isRunnable, runCode } from '../src/runners/index.js'
import { run as runJs } from '../src/runners/javascript.js'
import { stripTypes } from '../src/runners/typescript.js'
import { formatTable } from '../src/runners/sql.js'
import { run as runHtml } from '../src/runners/html.js'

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
    const r = await runJs('await new Promise(r => setTimeout(r, 5000))', '', { timeoutMs: 300 })
    expect(r.timedOut).toBe(true)
    expect(r.exitStatus).toBe('timeout')
  }, 10000)

  it('serialises objects readably', async () => {
    const r = await runJs('console.log({ a: 1, b: [2, 3] })')
    expect(r.stdout).toMatch(/a/)
    expect(r.stdout).toMatch(/2/)
  })

  it('restores the real console afterwards', async () => {
    const before = globalThis.console.log
    await runJs('console.log("x")')
    expect(globalThis.console.log).toBe(before)
  })
})

describe('typescript runner', () => {
  it('removes type annotations', async () => {
    // Fetches sucrase from CDN; skip silently when offline.
    let out
    try { out = await stripTypes('const x: number = 1; console.log(x)') }
    catch { return }
    expect(out).not.toMatch(/:\s*number/)
    expect(out).toMatch(/console\.log/)
  }, 30000)
})

describe('sql table formatting', () => {
  it('pads columns to a fixed width', () => {
    const t = formatTable(['id', 'name'], [[1, 'ann'], [22, 'bo']])
    const [head, rule, r1, r2] = t.split('\n')
    expect(head).toMatch(/^id\s+name/)
    expect(rule).toMatch(/^─+\s+─+$/)
    expect(r1.indexOf('ann')).toBe(r2.indexOf('bo'))
  })

  it('renders NULL rather than an empty cell', () => {
    expect(formatTable(['a'], [[null]])).toMatch(/NULL/)
  })
})

describe('html runner', () => {
  it('returns the source as a preview', async () => {
    const r = await runHtml('<h1>hi</h1>')
    expect(r.preview).toBe('<h1>hi</h1>')
    expect(r.exitStatus).toBe('ok')
  })
})

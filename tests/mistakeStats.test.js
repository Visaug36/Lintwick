import { describe, it, expect } from 'vitest'
import { emptyStats, newSession, recordCheck, topMistakes } from '../src/lib/mistakeStats.js'

const colon = { line: 1, column: 15, message: "expected ':'", severity: 'error', type: 'Syntax' }
const indent = { line: 2, column: 0, message: 'unexpected indent', severity: 'error', type: 'Syntax' }
const code = 'def greet(name)\n    print(name)\n'

function run(checks, language = 'python') {
  let stats = emptyStats()
  const session = newSession()
  for (const c of checks) {
    if (c === 'sample') { session.ignoreNext = true; continue }
    if (c === 'settle') { stats = recordCheck(stats, session, { language, code: session.lastCode, diagnostics: session.lastDs, settled: true }); continue }
    session.lastCode = c.code ?? code; session.lastDs = c.ds
    stats = recordCheck(stats, session, { language, code: session.lastCode, diagnostics: c.ds })
  }
  return stats
}

describe('mistake stats', () => {
  it('counts a mistake only once it has settled on screen', () => {
    expect(run([{ ds: [colon] }]).spotted).toBe(0)
    const s = run([{ ds: [colon] }, 'settle'])
    expect(s.spotted).toBe(1)
    expect(s.byKind.missing).toBe(1)
    expect(s.byLanguage.python).toBe(1)
  })

  it('counts each mistake once while it stays', () => {
    expect(run([{ ds: [colon] }, 'settle', { ds: [colon] }, 'settle', { ds: [colon] }, 'settle']).spotted).toBe(1)
  })

  it('counts a fix when a counted mistake disappears', () => {
    const s = run([{ ds: [colon] }, 'settle', { ds: [], code: 'def greet(name):\n    print(name)\n' }])
    expect(s.fixed).toBe(1)
  })

  it("doesn't count a mistake that only flashed by", () => {
    const s = run([{ ds: [colon] }, { ds: [] }])
    expect(s.spotted).toBe(0)
    expect(s.fixed).toBe(0)
  })

  it('waits for a real result before ignoring a sample (not a "waking up" notice)', () => {
    const net = { ...colon, type: 'Network', message: 'Starting' }
    const s = run(['sample', { ds: [net] }, { ds: [colon] }, 'settle'])
    expect(s.spotted).toBe(0)
  })

  it('editing the broken line without fixing it is not a fix', () => {
    const s = run([{ ds: [colon] }, 'settle', { ds: [colon], code: 'def greet(name, age)\n    print(name)\n' }, 'settle'])
    expect(s.spotted).toBe(1)
    expect(s.fixed).toBe(0)
  })

  it("ignores mistakes in a loaded sample or classic", () => {
    const s = run(['sample', { ds: [colon, indent] }, 'settle', { ds: [colon, indent] }, 'settle'])
    expect(s.spotted).toBe(0)
  })

  it('does not count clearing the editor as fixing', () => {
    const s = run([{ ds: [colon] }, 'settle', { ds: [], code: '' }])
    expect(s.fixed).toBe(0)
  })

  it('ignores connection problems', () => {
    const net = { ...colon, type: 'Network', message: 'Cannot reach' }
    expect(run([{ ds: [net] }, 'settle']).spotted).toBe(0)
  })

  it('lists the most common mistakes in plain English', () => {
    const s = run([{ ds: [colon, indent] }, 'settle'])
    const top = topMistakes(s)
    expect(top).toHaveLength(2)
    expect(top.map(t => t.label)).toContain('Add a colon (:) at the end of this line.')
  })

  it('leaves the original stats untouched', () => {
    const before = emptyStats()
    const session = newSession()
    recordCheck(before, session, { language: 'python', code, diagnostics: [colon] })
    recordCheck(before, session, { language: 'python', code, diagnostics: [colon], settled: true })
    expect(before.spotted).toBe(0)
  })
})

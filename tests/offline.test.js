import { describe, it, expect } from 'vitest'
import { checkerUnavailable } from '../src/checkers/index.js'
import { classifyDiagnostic } from '../src/lib/errorKind.js'
import { explainDiagnostic } from '../src/lib/explain.js'
import { emptyStats, newSession, recordCheck } from '../src/lib/mistakeStats.js'

describe('a checker that could not be downloaded', () => {
  const [d] = checkerUnavailable('javascript')

  it('says so, using the language name people know', () => {
    expect(d.message).toMatch(/Couldn't load the JavaScript checker/)
    expect(d.message).toMatch(/connection/)
  })

  it('shows as a network problem, not "no errors" and not a code mistake', () => {
    expect(d.type).toBe('Network')
    expect(classifyDiagnostic(d).kind).toBe('network')
    expect(explainDiagnostic(d, 'javascript')).toBeNull()
  })

  it('never counts in My mistakes', () => {
    const session = newSession()
    let s = emptyStats()
    s = recordCheck(s, session, { language: 'javascript', code: 'f(', diagnostics: [d] })
    s = recordCheck(s, session, { language: 'javascript', code: 'f(', diagnostics: [d], settled: true })
    expect(s.spotted).toBe(0)
  })
})

import { describe, it, expect } from 'vitest'
import { check as js } from '../src/checkers/javascript.js'

describe('A1: regex literals are not scanned as code', () => {
  it('accepts a brace inside a regex character class', async () => {
    expect(await js('const re = /[{]/;\nconsole.log(re);')).toEqual([])
  })

  it('accepts a paren inside a regex character class', async () => {
    expect(await js('const re = /[)]/;\nconsole.log(re);')).toEqual([])
  })

  it('accepts an escaped brace in a regex passed to replace', async () => {
    expect(await js('"a".replace(/\\{/g, "");')).toEqual([])
  })

  it('still reports genuinely unbalanced brackets', async () => {
    const d = await js('function f() {\n  return 1;\n')
    expect(d.length).toBeGreaterThanOrEqual(1)
  })

  it('still reports an unterminated regex', async () => {
    const d = await js('const r = /[a-z')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/Unterminated/i)
  })
})

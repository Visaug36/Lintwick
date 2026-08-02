import { describe, it, expect } from 'vitest'
import { check as js } from '../src/checkers/javascript.js'
import { check as sql } from '../src/checkers/sql.js'
import { hasNestedRule } from '../src/checkers/css.js'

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

describe('A2: strict-mode violations are reported', () => {
  it('reports a legacy octal literal', async () => {
    const d = await js('const perm = 0755;')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/octal/i)
  })

  it('reports a with statement', async () => {
    const d = await js('with (Math) { var x = PI; }')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/with/i)
  })

  it('reports duplicate parameter names', async () => {
    const d = await js('function f(a, a) { return a; }')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/clash|duplicate/i)
  })

  it('reports deleting a local variable', async () => {
    const d = await js('var x = 1; delete x;')
    expect(d.length).toBeGreaterThanOrEqual(1)
    expect(d[0].message).toMatch(/delet/i)
  })

  // Deliberately NOT reported, despite being invalid in a real module.
  // People paste fragments lifted from inside a function constantly, and
  // flagging that says something about how the snippet was pasted rather
  // than about the code. This is the single strictness exception; the tests
  // above pin that everything else stayed strict.
  it('accepts top-level return, so pasted fragments are not flagged', async () => {
    expect(await js('return 42;')).toEqual([])
    expect(await js('const x = 1;\nif (x) {\n  return x * 2;\n}')).toEqual([])
  })

  it('still accepts top-level await, which modules permit', async () => {
    expect(await js('const r = await fetch("/x");')).toEqual([])
  })

  it('still accepts import statements', async () => {
    expect(await js('import x from "y";')).toEqual([])
  })

  it('still filters redeclaration, which is semantic not syntactic', async () => {
    expect(await js('const x = 1; const x = 2')).toEqual([])
  })
})

describe('A3: masking artifacts do not become extra errors', () => {
  it('reports one missing paren once, not five times', async () => {
    const d = await js('function f() {\n  if (x { return 1; }\n  return 2;\n}\nconsole.log(f());')
    expect(d.length).toBeLessThanOrEqual(2)
    const online2 = d.filter(x => x.line === 2)
    expect(online2.length).toBe(1)
  })

  it('still finds genuinely separate bugs on separate lines', async () => {
    const d = await js('const a = "x\nconst b = ;\nconst c = ]')
    expect(d.length).toBeGreaterThanOrEqual(2)
    expect(new Set(d.map(x => x.line)).size).toBeGreaterThanOrEqual(2)
  })

  it('never reports two diagnostics on the same line', async () => {
    const d = await js('function f() {\n  if (x { if (y { return 1; }\n}')
    expect(d.length).toBeGreaterThanOrEqual(1)  // an empty result must not pass
    const byLine = {}
    for (const x of d) byLine[x.line] = (byLine[x.line] ?? 0) + 1
    expect(Math.max(...Object.values(byLine))).toBeLessThanOrEqual(1)
  })

  // Regression: suppressing a repeat diagnostic must not also consume an
  // iteration. Masking one token at a time let the parser rediscover the same
  // bracket for every remaining iteration, starving out real errors below it.
  it('still finds errors below a bracket error that repeats', async () => {
    const d = await js('function f() {\n  if (x { return 1; }\n}\nconst y = ;\nconst z = ;')
    const lines = d.map(x => x.line)
    expect(lines).toContain(2)
    expect(lines.some(l => l >= 4)).toBe(true)
  })

  it('reports the same message on genuinely different lines', async () => {
    const d = await js('function f(a,a){}\nfunction g(b,b){}\nfunction h(c,c){}\n')
    expect(new Set(d.map(x => x.line)).size).toBeGreaterThanOrEqual(2)
  })
})

describe('A4: SQL reports the real position', () => {
  it('points at line 3 for an error on line 3', async () => {
    const d = await sql('SELECT id\nFROM users\nWHERE ORDER BY name;')
    expect(d.length).toBe(1)
    expect(d[0].line).toBe(3)
  })

  // Asserting line 1 alone proves nothing — the old code defaulted everything
  // to line 1. Pin the column too, which the old code always reported as 0.
  it('points at line 1 with a real column for an error on line 1', async () => {
    const d = await sql('SELCT 1;')
    expect(d.length).toBe(1)
    expect(d[0].line).toBe(1)
    expect(d[0].column).toBeGreaterThan(0)
  })

  it('reports a non-zero column when the parser gives one', async () => {
    const d = await sql('SELECT id\nFROM users\nWHERE ORDER BY name;')
    expect(d[0].column).toBeGreaterThan(0)
  })
})

describe('A6: nesting detection', () => {
  it('does not treat a hex colour as nesting', () => {
    expect(hasNestedRule('.a { color: #fff; }')).toBe(false)
    expect(hasNestedRule('.btn { background: #0af; border: 1px solid #333; }')).toBe(false)
  })

  it('does not treat a plain rule as nesting', () => {
    expect(hasNestedRule('body { margin: 0; }')).toBe(false)
  })

  it('detects a genuinely nested rule', () => {
    expect(hasNestedRule('.card { .inner { color: red; } }')).toBe(true)
  })

  it('ignores braces inside strings and comments', () => {
    expect(hasNestedRule('.a { content: "{"; }')).toBe(false)
    expect(hasNestedRule('.a { /* { */ color: red; }')).toBe(false)
  })

  // Conditional at-rules contain rules by design. Detecting nesting purely by
  // brace depth classes every stylesheet using @media as "modern", which is a
  // wider over-trigger than the hex-colour bug this replaced.
  it('does not treat an at-rule wrapping rules as nesting', () => {
    expect(hasNestedRule('@media screen { .a { color: red; } }')).toBe(false)
    expect(hasNestedRule('@supports (display:grid) { .a { display: grid; } }')).toBe(false)
    expect(hasNestedRule('@keyframes spin { from { opacity: 0; } to { opacity: 1; } }')).toBe(false)
    expect(hasNestedRule('@media (max-width:600px){ .a{color:red} .b{color:blue} }')).toBe(false)
  })

  it('does not let a statement at-rule offset the following selector', () => {
    expect(hasNestedRule('@import url("x.css");\n.a { color: red; }')).toBe(false)
  })

  it('still detects real nesting inside an at-rule', () => {
    expect(hasNestedRule('@media screen { .a { .b { color: red; } } }')).toBe(true)
  })

  // A comment sits in the prelude unless comments are blanked first, which
  // made the at-rule read as a selector and its child rule read as nesting.
  it('is not confused by a comment before an at-rule', () => {
    expect(hasNestedRule('/* Layout */\n@media screen { .a { color: red; } }')).toBe(false)
    expect(hasNestedRule('@charset "utf-8";\n/* c */\n@media screen { .a { color: red } }')).toBe(false)
  })

  it('ignores an ampersand mentioned inside a comment', () => {
    expect(hasNestedRule('/*\n& is the nesting selector\n*/\n.a { color: red; }')).toBe(false)
  })

  it('detects an at-rule nested inside a style rule', () => {
    expect(hasNestedRule('.card { @media print { display: none; } }')).toBe(true)
    expect(hasNestedRule('.a { @supports (display:grid) { display: grid; } }')).toBe(true)
  })

  it('ignores a brace inside an attribute selector string', () => {
    expect(hasNestedRule('[data-x="{"] { color: red; }')).toBe(false)
  })

  it('detects an ampersand rule nested in a block', () => {
    expect(hasNestedRule('.btn { color: red; &:hover { color: blue; } }')).toBe(true)
  })
})

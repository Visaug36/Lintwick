import { describe, it, expect } from 'vitest'
import { classifyDiagnostic } from '../src/lib/errorKind.js'

const kind = (message, extra = {}) => classifyDiagnostic({ message, severity: 'error', type: 'Syntax', ...extra }).kind

describe('classifyDiagnostic', () => {
  it('spots indentation problems (Python)', () => {
    expect(kind('unindent does not match any outer indentation level')).toBe('indent')
    expect(kind('unexpected indent')).toBe('indent')
    expect(kind('expected an indented block after function definition on line 1')).toBe('indent')
  })

  it('spots bracket problems across languages', () => {
    expect(kind("'(' was never closed")).toBe('bracket')
    expect(kind("closing parenthesis ']' does not match opening parenthesis '('")).toBe('bracket')
    expect(kind("Unexpected token, expected \"}\" (4:2)")).toBe('bracket')
    expect(kind("syntax error, unexpected end-of-input, expecting `end'")).toBe('bracket')
    expect(kind('Unexpected token, expected "{" (14:4)')).toBe('bracket')
  })

  it('spots missing punctuation', () => {
    expect(kind("expected ':'")).toBe('missing')
    expect(kind("expected ';' before 'return'")).toBe('missing')
    expect(kind("Missing semicolon. (3:10)")).toBe('missing')
    expect(kind("';' expected")).toBe('missing')
  })

  it('spots unfinished strings', () => {
    expect(kind('Unterminated string constant. (5:10)')).toBe('string')
    expect(kind('unterminated string literal (detected at line 2)')).toBe('string')
    expect(kind('missing terminating " character')).toBe('string')
  })

  it('keeps network and warning cards apart', () => {
    expect(kind('Cannot reach syntax server', { type: 'Network' })).toBe('network')
    expect(kind('unused variable', { severity: 'warning' })).toBe('warning')
  })

  it('falls back to plain syntax', () => {
    expect(kind('invalid syntax')).toBe('syntax')
    expect(classifyDiagnostic(undefined).kind).toBe('syntax')
  })

  it('gives every kind a readable label', () => {
    expect(classifyDiagnostic({ message: 'unexpected indent' }).label).toBe('Indentation')
  })
})

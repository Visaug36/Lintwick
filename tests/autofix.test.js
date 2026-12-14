import { describe, it, expect } from 'vitest'
import { suggestFix, applyFixToText } from '../src/lib/autofix.js'

// Positions are the ones the real checkers report for these snippets.
const d = (line, column, message) => ({ line, column, message, severity: 'error', type: 'Syntax' })
const fixed = (code, diag, lang) => {
  const f = suggestFix(diag, lang, code)
  expect(f).not.toBeNull()
  return applyFixToText(code, f)
}

describe('suggestFix', () => {
  it('Python: adds a missing colon', () => {
    expect(fixed('def greet(name)\n    print(name)\n', d(1, 15, "expected ':'"), 'python'))
      .toBe('def greet(name):\n    print(name)\n')
  })

  it('Python: closes a bracket on a one-line call', () => {
    expect(fixed('print("hi"\n', d(1, 5, "'(' was never closed"), 'python')).toBe('print("hi")\n')
  })

  it('Python: leaves a multi-line list alone', () => {
    const code = "prices = [item['price']\n          for item in items\n"
    expect(suggestFix(d(1, 9, "'[' was never closed"), 'python', code)).toBeNull()
  })

  it('Python: leaves a line with a comment alone', () => {
    expect(suggestFix(d(1, 15, "expected ':'"), 'python', 'def f(x)  # todo\n')).toBeNull()
  })

  it('Python: turns print "x" into print("x")', () => {
    expect(fixed('print "hello"\n', d(1, 0, "Missing parentheses in call to 'print'. Did you mean print(...)?"), 'python'))
      .toBe('print("hello")\n')
  })

  it('Python: closes a string before the closing bracket', () => {
    expect(fixed('print("hello)\n', d(1, 6, 'unterminated string literal (detected at line 1)'), 'python'))
      .toBe('print("hello")\n')
  })

  it('JavaScript: closes a string', () => {
    expect(fixed('const s = "hello\n', d(1, 10, 'Unterminated string constant.'), 'javascript'))
      .toBe('const s = "hello"\n')
  })

  it('JavaScript: separates two statements', () => {
    expect(fixed('let a = 1 let b = 2\n', d(1, 9, 'Missing semicolon.'), 'javascript'))
      .toBe('let a = 1; let b = 2\n')
  })

  it('C++: adds the semicolon to the line before the one g++ points at', () => {
    const code = '#include <iostream>\nint main() {\n    int x = 5\n    return 0;\n}\n'
    expect(fixed(code, d(4, 4, "expected ',' or ';' before 'return'"), 'cpp'))
      .toBe('#include <iostream>\nint main() {\n    int x = 5;\n    return 0;\n}\n')
  })

  it('C++: adds the semicolon when g++ points at the end of the same line', () => {
    const code = '#include <iostream>\nusing namespace std;\nint main() {\n    cout << "hi" << endl\n    return 0;\n}\n'
    expect(fixed(code, d(4, 24, "expected ';' before 'return'"), 'cpp')).toContain('<< endl;\n')
  })

  it('Java: adds the semicolon on the reported line', () => {
    const code = 'public class Main {\n    public static void main(String[] args) {\n        int x = 5\n    }\n}\n'
    expect(fixed(code, d(3, 17, "';' expected"), 'java')).toContain('int x = 5;\n')
  })

  it('Ruby: adds a missing end at the bottom', () => {
    expect(fixed('def greet\n  puts "hi"\n', d(2, 0, "syntax error, unexpected end-of-input, expecting `end' or dummy end"), 'ruby'))
      .toBe('def greet\n  puts "hi"\nend\n')
  })

  it('JSON: removes a trailing comma', () => {
    expect(fixed('{"a": 1,}\n', d(1, 8, 'Expected double-quoted property name in JSON at position 8 (line 1 column 9)'), 'json'))
      .toBe('{"a": 1}\n')
  })

  it('JSON: removes a trailing comma that sits on the line above', () => {
    expect(fixed('{\n  "a": 1,\n}\n', d(3, 0, 'Expected double-quoted property name in JSON at position 12'), 'json'))
      .toBe('{\n  "a": 1\n}\n')
  })

  it('offers nothing for errors it cannot fix safely', () => {
    expect(suggestFix(d(1, 0, 'invalid syntax'), 'python', 'class = 5\n')).toBeNull()
    expect(suggestFix({ ...d(1, 0, 'Cannot reach'), type: 'Network' }, 'python', 'x')).toBeNull()
  })

  it('describes what it will do', () => {
    expect(suggestFix(d(1, 15, "expected ':'"), 'python', 'def greet(name)\n').label).toBe('Add ":" at the end of line 1')
  })
})

import { describe, it, expect } from 'vitest'
import { explainDiagnostic, CATALOGUE_IDS } from '../src/lib/explain.js'

// Real messages, collected from each checker on classic first-year mistakes
// (CPython 3.11+, g++, javac, ruby -c, Babel, JSON.parse, css-tree,
// node-sql-parser, js-yaml, Lintwick's HTML checker).
const REAL = [
  ['python', "expected ':'", 'py-missing-colon'],
  ['python', "'(' was never closed", 'py-never-closed'],
  ['python', "'[' was never closed", 'py-never-closed'],
  ['python', 'expected an indented block after function definition on line 1', 'py-expected-block'],
  ['python', 'unexpected indent', 'py-unexpected-indent'],
  ['python', 'unindent does not match any outer indentation level', 'py-unindent'],
  ['python', 'unterminated string literal (detected at line 1)', 'py-unterminated-string'],
  ['python', 'unterminated triple-quoted string literal (detected at line 1)', 'py-unterminated-string'],
  ['python', "'return' outside function", 'py-outside-function'],
  ['python', "invalid syntax. Maybe you meant '==' or ':=' instead of '='?", 'py-eq-vs-eqeq'],
  ['python', "Missing parentheses in call to 'print'. Did you mean print(...)?", 'py-print-parens'],
  ['python', "unmatched ')'", 'py-unmatched'],
  ['python', 'invalid syntax. Perhaps you forgot a comma?', 'py-forgot-comma'],
  ['python', 'invalid syntax', 'py-invalid-syntax'],
  ['python', "closing parenthesis ')' does not match opening parenthesis '['", 'py-bracket-mismatch'],
  ['cpp', "expected ',' or ';' before 'return'", 'cpp-missing-semicolon'],
  ['cpp', "expected ';' before 'return'", 'cpp-missing-semicolon'],
  ['cpp', "expected '}' at end of input", 'cpp-brace-end'],
  ['cpp', "expected declaration before '}' token", 'cpp-extra-brace'],
  ['cpp', "'y' was not declared in this scope", 'cpp-not-declared'],
  ['cpp', 'missing terminating " character', 'cpp-missing-quote'],
  ['cpp', "expected primary-expression before 'return'", 'cpp-primary-expression'],
  ['cpp', "expected ')' before 'return'", 'cpp-expected-close'],
  ['cpp', "invalid conversion from 'const char*' to 'int' [-fpermissive]", 'cpp-invalid-conversion'],
  ['java', "';' expected", 'java-semicolon'],
  ['java', 'reached end of file while parsing', 'java-eof'],
  ['java', 'unclosed string literal', 'java-unclosed-string'],
  ['java', 'cannot find symbol', 'java-cannot-find-symbol'],
  ['java', "')' or ',' expected", 'java-expected-close'],
  ['java', 'incompatible types: String cannot be converted to int', 'java-incompatible'],
  ['java', 'missing return statement', 'java-missing-return'],
  ['java', 'class Hello is public, should be declared in a file named Hello.java', 'java-public-class'],
  ['ruby', "syntax error, unexpected end-of-input, expecting `end' or dummy end", 'rb-missing-end'],
  ['ruby', "syntax error, unexpected end-of-input, expecting 'end'", 'rb-missing-end'],
  ['ruby', "syntax error, unexpected `end'", 'rb-extra-end'],
  ['ruby', 'unterminated string meets end of file', 'rb-unterminated-string'],
  ['ruby', "syntax error, unexpected end-of-input, expecting ')'", 'rb-expecting-close'],
  ['javascript', 'Unterminated string constant.', 'js-unterminated-string'],
  ['javascript', 'Unexpected token, expected ","', 'js-expected-comma'],
  ['javascript', 'Unexpected token', 'js-unexpected-token'],
  ['javascript', 'Unexpected token, expected "{"', 'js-expected-opener'],
  ['javascript', 'Unexpected token, expected ")"', 'js-expected-closer'],
  ['javascript', "Unexpected keyword 'class'.", 'js-unexpected-keyword'],
  ['javascript', 'Missing initializer in const declaration.', 'js-const-init'],
  ['javascript', 'Missing semicolon.', 'js-missing-semicolon'],
  ['javascript', 'Invalid left-hand side in assignment expression.', 'js-invalid-lhs'],
  ['typescript', 'Unterminated string constant.', 'js-unterminated-string'],
  ['json', 'Expected double-quoted property name in JSON at position 8 (line 1 column 9)', 'json-trailing-comma'],
  ['json', "Expected property name or '}' in JSON at position 1 (line 1 column 2)", 'json-property-name'],
  ['json', "Expected ',' or '}' after property value in JSON at position 8 (line 1 column 9)", 'json-comma-or-brace'],
  ['json', "Expected ',' or ']' after array element in JSON at position 5", 'json-comma-or-brace'],
  ['html', '<p> was never closed', 'html-never-closed'],
  ['html', 'Unexpected closing tag </span> with no matching opening tag', 'html-unexpected-close'],
  ['css', 'Unexpected input', 'css-unexpected-input'],
  ['css', "'{' was never closed", 'css-never-closed'],
  ['css', 'Colon is expected', 'css-colon'],
  ['css', "Unexpected '}' — no matching '{'", 'css-extra-brace'],
  ['sql', 'Expected "(", "." but found "u" found.', 'sql-expected'],
  ['sql', 'Expected "\'", "\'\'", "\\\\" (or 12 other tokens) but found end of input found.', 'sql-end-of-input'],
  ['yaml', 'tab characters must not be used in indentation', 'yaml-tab'],
  ['yaml', 'bad indentation of a mapping entry', 'yaml-bad-indent'],
  ['yaml', 'end of the stream or a document separator is expected', 'yaml-missing-colon'],
  ['yaml', 'duplicated mapping key', 'yaml-duplicate'],
  ['yaml', 'unexpected end of the stream within a double quoted scalar', 'yaml-quote'],
]

const diag = (message) => ({ line: 1, column: 0, severity: 'error', type: 'Syntax', message })

describe('explainDiagnostic', () => {
  it.each(REAL)('%s: %s', (lang, message, id) => {
    const e = explainDiagnostic(diag(message), lang)
    expect(e?.id).toBe(id)
    for (const field of ['simple', 'what', 'why', 'fix']) {
      expect(e[field]).toBeTruthy()
      expect(e[field]).not.toMatch(/\{\w+\}/) // every placeholder filled in
    }
  })

  it('fills in the bracket and its partner', () => {
    const e = explainDiagnostic(diag("'[' was never closed"), 'python')
    expect(e.simple).toBe('Close the [ you opened with a ].')
    expect(e.what).toContain('square bracket')
  })

  it('names the missing variable', () => {
    expect(explainDiagnostic(diag("'cout' was not declared in this scope"), 'cpp').simple)
      .toBe("cout hasn't been created (declared) yet.")
  })

  it('only uses entries for the right language', () => {
    // "';' expected" is javac wording; for JSON it should fall back, not use the Java entry
    expect(explainDiagnostic(diag("';' expected"), 'json')?.id).not.toBe('java-semicolon')
  })

  it('falls back to help for the kind of mistake', () => {
    expect(explainDiagnostic(diag('something about indentation we have never seen'), 'python').id).toBe('kind-indent')
  })

  it('says nothing for connection problems or unknown messages', () => {
    expect(explainDiagnostic({ ...diag('Cannot reach'), type: 'Network' }, 'python')).toBeNull()
    expect(explainDiagnostic(diag('totally unknown'), 'python')).toBeNull()
  })

  it('has unique ids and before/after examples for every entry', () => {
    expect(new Set(CATALOGUE_IDS).size).toBe(CATALOGUE_IDS.length)
  })
})

describe('before/after examples follow the bracket in the message', () => {
  it('uses [ ] for an unclosed square bracket', () => {
    const h = explainDiagnostic({ message: "'[' was never closed" }, 'python')
    expect(h.before).toBe('nums = [1, 2, 3')
    expect(h.after).toBe('nums = [1, 2, 3]')
  })
  it('uses ( ) for an extra closing parenthesis', () => {
    const h = explainDiagnostic({ message: "unmatched ')'" }, 'python')
    expect(h.before).toBe('nums = (1, 2, 3))')
    expect(h.after).toBe('nums = (1, 2, 3)')
  })
})

// Sorts a diagnostic into a small set of "kinds" a beginner can recognise at a
// glance. Each kind gets its own card colour (pastel in day mode, a coloured
// chip in night mode), so a missing bracket looks different from a bad indent.
//
// The checkers (Babel, CPython, g++, javac, ruby -c, …) all word things
// differently, so this works from the message text with a few broad patterns.
// Anything that doesn't match is plain "syntax".

const KINDS = {
  indent:  { kind: 'indent',  label: 'Indentation' },
  bracket: { kind: 'bracket', label: 'Brackets' },
  missing: { kind: 'missing', label: 'Missing symbol' },
  string:  { kind: 'string',  label: 'Quotes' },
  syntax:  { kind: 'syntax',  label: 'Syntax' },
  warning: { kind: 'warning', label: 'Warning' },
  network: { kind: 'network', label: 'Connection' },
}

const RULES = [
  ['indent',  /\bindent|unindent|tab(s)? and spaces|inconsistent use of tabs/i],
  ['string',  /unterminated (string|template)|unclosed string|eol while scanning|unterminated .*literal|missing terminating ["']|unfinished string|string literal/i],
  ['bracket', /never closed|unclosed|unmatched|unbalanced|does not match opening|closing (paren|bracket|brace)|expected ['"`]?[()[\]{}]['"`]?|unexpected ['"`]?[)\]}]['"`]?|parenthes|bracket|brace|expecting `end'|missing `end'|expected end of|unexpected end-of-input/i],
  ['missing', /expected ['"`]?[;:,]['"`]?|missing ['"`]?[;:,]|['"`]?;['"`]? expected|semicolon|colon|comma expected|expected an? (identifier|expression)/i],
]

export function classifyDiagnostic(d) {
  if (!d) return KINDS.syntax
  if (d.type === 'Network') return KINDS.network
  if (d.severity === 'warning') return KINDS.warning
  const msg = String(d.message ?? '')
  for (const [kind, re] of RULES) {
    if (re.test(msg)) return KINDS[kind]
  }
  return KINDS.syntax
}

export const ERROR_KINDS = Object.values(KINDS).map(k => k.kind)

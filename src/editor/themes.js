// Editor colour themes for Lintwick 2.0's two looks:
//   day   — "Study Cards": warm paper, soft ink, indigo accent
//   night — "Night Shift": dark code-editor panels, green accent
//
// Layout (gutters, padding, fonts) lives in setup.js and main.css and reads the
// CSS variables, so these only set syntax colours and the editor's own
// light/dark flag (used by CodeMirror for its tooltips and panels).
import { EditorView } from '@codemirror/view'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'

const dayHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword], color: '#4B4BC8', fontWeight: '600' },
  { tag: [t.definition(t.function(t.variableName)), t.function(t.variableName), t.function(t.propertyName)], color: '#9A3A26' },
  { tag: [t.string, t.special(t.string), t.regexp], color: '#1D6658' },
  { tag: [t.number, t.bool, t.null, t.atom], color: '#8A5A00' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#7A7684', fontStyle: 'italic' },
  { tag: [t.typeName, t.className, t.namespace], color: '#5641A6' },
  { tag: [t.tagName], color: '#9A3A26' },
  { tag: [t.attributeName, t.propertyName], color: '#5641A6' },
  { tag: [t.operator, t.punctuation, t.bracket], color: '#4A4856' },
  { tag: t.invalid, color: '#C2412A' },
])

const nightHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword], color: '#FF7B72' },
  { tag: [t.definition(t.function(t.variableName)), t.function(t.variableName), t.function(t.propertyName)], color: '#D2A8FF' },
  { tag: [t.string, t.special(t.string), t.regexp], color: '#A5D6FF' },
  { tag: [t.number, t.bool, t.null, t.atom], color: '#79C0FF' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#8B98A8', fontStyle: 'italic' },
  { tag: [t.typeName, t.className, t.namespace], color: '#FFA657' },
  { tag: [t.tagName], color: '#7EE787' },
  { tag: [t.attributeName, t.propertyName], color: '#79C0FF' },
  { tag: [t.operator, t.punctuation, t.bracket], color: '#C9D1D9' },
  { tag: t.invalid, color: '#FF7B72' },
])

export const dayTheme = [
  EditorView.theme({}, { dark: false }),
  syntaxHighlighting(dayHighlight),
]

export const nightTheme = [
  EditorView.theme({}, { dark: true }),
  syntaxHighlighting(nightHighlight),
]

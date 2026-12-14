// Plain-English help for error messages: what the error means, why it usually
// happens, how to fix it, and a tiny before/after example.
//
// This is a local, rule-based catalogue (no AI, works offline). Each entry
// matches the real wording that one of Lintwick's checkers produces: CPython,
// g++, javac, `ruby -c`, Babel, JSON.parse, css-tree, node-sql-parser, js-yaml
// and Lintwick's own HTML checker. The patterns were written against messages
// collected from those tools (see tests/explain.test.js).
//
// Text can use {1}, {2}… for the regex's capture groups, and {close} for the
// closing partner of the bracket captured in group 1.
import { classifyDiagnostic } from './errorKind.js'

const PAIRS = { '(': ')', '[': ']', '{': '}', ')': '(', ']': '[', '}': '{' }
const NAMES = { '(': 'round bracket', ')': 'round bracket', '[': 'square bracket', ']': 'square bracket', '{': 'curly brace', '}': 'curly brace' }

const ALL = '*'

const ENTRIES = [
  // ── Python ────────────────────────────────────────────────────────────────
  {
    id: 'py-missing-colon', langs: ['python'], match: /^expected ':'/,
    simple: 'Add a colon (:) at the end of this line.',
    what: 'Lines that start a block, such as def, if, elif, else, for, while, class, try and with, must end with a colon.',
    why: 'The colon tells Python that an indented block comes next. It is easy to forget, especially after a closing bracket.',
    fix: 'Type : at the very end of the line, after any closing bracket.',
    before: 'def greet(name)\n    print(name)',
    after: 'def greet(name):\n    print(name)',
  },
  {
    id: 'py-never-closed', langs: ['python'], match: /'([(\[{])' was never closed/,
    simple: 'Close the {1} you opened with a {close}.',
    what: 'You opened a {name} {1} but never closed it with {close}.',
    why: 'Long function calls and lists that span several lines make it easy to lose track of brackets.',
    fix: 'Add {close} where the call or list should end. Count the opening and closing brackets on the line: they should match.',
    before: 'nums = {1}1, 2, 3',
    after: 'nums = {1}1, 2, 3{close}',
  },
  {
    id: 'py-unmatched', langs: ['python'], match: /unmatched '([)\]}])'/,
    simple: 'There is an extra {1} with nothing to close.',
    what: 'Python found a closing {1} but no opening {close} for it.',
    why: 'Usually one bracket too many was typed, or the opening one was deleted.',
    fix: 'Remove the extra {1}, or add the missing {close} where it should start.',
    before: 'nums = {close}1, 2, 3{1}{1}',
    after: 'nums = {close}1, 2, 3{1}',
  },
  {
    id: 'py-bracket-mismatch', langs: ['python'], match: /closing parenthesis '(.)' does not match opening parenthesis '(.)'/,
    simple: 'The brackets don\'t match: {2} is closed with {1}.',
    what: 'Every bracket must be closed by its own partner: ( with ), [ with ], { with }.',
    why: 'Mixing up ] and ) is common when lists sit inside function calls.',
    fix: 'Change the closing bracket so it matches the one it closes.',
    before: 'print([1, 2, 3)',
    after: 'print([1, 2, 3])',
  },
  {
    id: 'py-expected-block', langs: ['python'], match: /expected an indented block/,
    simple: 'Indent the lines that belong inside this block.',
    what: 'After a line ending in a colon, Python needs at least one indented line underneath.',
    why: 'The body of the function, if or loop was not indented, or it is empty.',
    fix: 'Indent the body by 4 spaces. If it should be empty for now, write pass.',
    before: 'def f():\nprint(1)',
    after: 'def f():\n    print(1)',
  },
  {
    id: 'py-unexpected-indent', langs: ['python'], match: /unexpected indent/,
    simple: 'This line is indented when it shouldn\'t be.',
    what: 'The line starts further to the right than Python expects.',
    why: 'Often an extra space or tab, or a line pasted from somewhere else. It can also appear right after another mistake on the line above.',
    fix: 'Line it up with the lines around it. Fix any error on the line above first.',
    before: 'x = 1\n    y = 2',
    after: 'x = 1\ny = 2',
  },
  {
    id: 'py-unindent', langs: ['python'], match: /unindent does not match any outer indentation level/,
    simple: 'This line doesn\'t line up with the lines above it.',
    what: 'When a block ends, the next line must line up exactly with an earlier level of indentation.',
    why: 'A line was moved left by the wrong number of spaces, or spaces and tabs were mixed.',
    fix: 'Use 4 spaces per level and line the line up with the block it belongs to.',
    before: 'def f():\n    x = 1\n  return x',
    after: 'def f():\n    x = 1\n    return x',
  },
  {
    id: 'py-tabs', langs: ['python'], match: /inconsistent use of tabs and spaces/,
    simple: 'Don\'t mix tabs and spaces for indentation.',
    what: 'Some lines are indented with tabs and others with spaces.',
    why: 'Code copied from different places, or an editor that inserts tabs.',
    fix: 'Re-indent the block with spaces only (4 per level).',
    before: '\tx = 1\n    y = 2',
    after: '    x = 1\n    y = 2',
  },
  {
    id: 'py-unterminated-string', langs: ['python'], match: /unterminated (triple-quoted )?string literal/,
    simple: 'This text (string) is missing its closing quote.',
    what: 'A string starts with a quote but never ends with the same quote.',
    why: 'The closing quote was forgotten, or a different kind of quote was used to close it.',
    fix: 'Add the same quote at the end of the text: "..." or \'...\'.',
    before: 'print("hello)',
    after: 'print("hello")',
  },
  {
    id: 'py-eq-vs-eqeq', langs: ['python'], match: /Maybe you meant '==' or ':='/,
    simple: 'Use == to compare, not =.',
    what: 'A single = stores a value in a variable. To check if two things are equal, use ==.',
    why: 'In maths = means "is equal to", so it is natural to type it inside an if.',
    fix: 'Change = to == in the condition.',
    before: 'if x = 3:',
    after: 'if x == 3:',
  },
  {
    id: 'py-print-parens', langs: ['python'], match: /Missing parentheses in call to 'print'/,
    simple: 'In Python 3, print needs round brackets.',
    what: 'print is a function, so what you print goes inside ( ).',
    why: 'Old Python 2 tutorials write print "hello" without brackets.',
    fix: 'Put round brackets around what you want to print.',
    before: 'print "hello"',
    after: 'print("hello")',
  },
  {
    id: 'py-forgot-comma', langs: ['python'], match: /forgot a comma/,
    simple: 'Put a comma between the items.',
    what: 'Items in a list, tuple or function call must be separated by commas.',
    why: 'A comma was skipped while typing several values.',
    fix: 'Add a comma between each pair of items.',
    before: 'nums = [1, 2 3]',
    after: 'nums = [1, 2, 3]',
  },
  {
    id: 'py-eof', langs: ['python'], match: /unexpected EOF/i,
    simple: 'The code ends before something was finished.',
    what: 'Python reached the end of the file while it was still waiting for something, usually a closing bracket or a block.',
    why: 'A bracket or quote was opened and never closed.',
    fix: 'Look for an unclosed ( [ { or quote near the end of the code.',
    before: 'print(len(items)',
    after: 'print(len(items))',
  },
  {
    id: 'py-outside-function', langs: ['python'], match: /'(return|yield)' outside function/,
    simple: 'This {1} is not inside a function.',
    what: 'Python only allows {1} inside a def block, and this line isn\'t indented under one.',
    why: 'The line under def lost its indentation, so Python thinks the function already ended.',
    fix: 'Indent the line so it sits inside the function, under its def line.',
    before: 'def area(r):\nreturn 3.14 * r * r',
    after: 'def area(r):\n    return 3.14 * r * r',
  },
  {
    id: 'py-invalid-syntax', langs: ['python'], match: /^invalid syntax\.?$/,
    simple: 'Python can\'t read this line.',
    what: 'Something on this line breaks Python\'s grammar rules.',
    why: 'Common causes: a misspelled keyword, using a keyword like class or print as a variable name, else or elif without an if above it, or a missing operator.',
    fix: 'Check the spelling of keywords, the variable names, and that every else has an if above it at the same indentation.',
    before: 'class = 5',
    after: 'level = 5',
  },

  // ── C++ ───────────────────────────────────────────────────────────────────
  {
    id: 'cpp-missing-semicolon', langs: ['cpp'], match: /expected (',' or )?';' before/,
    simple: 'Add a semicolon (;) at the end of the statement before this.',
    what: 'In C++ every statement ends with a semicolon. The compiler noticed the missing one only when it reached the next line.',
    why: 'Forgetting ; is the most common C++ mistake. The error points at the line after the real problem.',
    fix: 'Look at the end of the line above the one shown and add ;.',
    before: 'int x = 5\nreturn 0;',
    after: 'int x = 5;\nreturn 0;',
  },
  {
    id: 'cpp-not-declared', langs: ['cpp'], match: /'([\w:]+)' was not declared in this scope/,
    simple: '{1} hasn\'t been created (declared) yet.',
    what: 'You used the name {1}, but C++ doesn\'t know it at this point.',
    why: 'Common causes: a typo or wrong capital letter, the variable is declared later or inside another block, or a missing #include or using namespace std; (for cout, cin, endl, string, vector).',
    fix: 'Declare it first (for example int {1} = 0;), fix the spelling, or add the missing #include and using namespace std;.',
    before: '#include <iostream>\nint main() {\n    cout << "hi";\n}',
    after: '#include <iostream>\nusing namespace std;\nint main() {\n    cout << "hi";\n}',
  },
  {
    id: 'cpp-brace-end', langs: ['cpp'], match: /expected '}' at end of input/,
    simple: 'A closing } is missing somewhere.',
    what: 'The file ended while a { was still open.',
    why: 'A function, if, or loop body was opened with { and never closed.',
    fix: 'Add } where the block should end. Lining up each } under its opening line helps you spot the missing one.',
    before: 'if (x > 2) {\n    x++;\nreturn 0;',
    after: 'if (x > 2) {\n    x++;\n}\nreturn 0;',
  },
  {
    id: 'cpp-extra-brace', langs: ['cpp'], match: /expected declaration before '}' token/,
    simple: 'There is an extra } here.',
    what: 'This } doesn\'t close anything, so C++ expected new code instead.',
    why: 'One closing brace too many, often after moving code around.',
    fix: 'Delete the extra }, or find the { that is missing for it.',
    before: 'int main() {\n    return 0;\n}\n}',
    after: 'int main() {\n    return 0;\n}',
  },
  {
    id: 'cpp-missing-quote', langs: ['cpp'], match: /missing terminating (["']) character/,
    simple: 'This text is missing its closing {1}.',
    what: 'A string or character starts with {1} but never ends with one.',
    why: 'The closing quote was forgotten, so everything after it looks like text to the compiler.',
    fix: 'Add {1} at the end of the text, before the ; or ).',
    before: 'cout << "hi;',
    after: 'cout << "hi";',
  },
  {
    id: 'cpp-expected-close', langs: ['cpp'], match: /expected '([)\]}])' before/,
    simple: 'A closing {1} is missing.',
    what: 'The compiler expected {1} to close something before this point.',
    why: 'A bracket opened in a condition or function call was not closed.',
    fix: 'Add {1} where the condition or call ends.',
    before: 'if (x > 2 {',
    after: 'if (x > 2) {',
  },
  {
    id: 'cpp-primary-expression', langs: ['cpp'], match: /expected primary-expression before/,
    simple: 'Something is missing before this point.',
    what: 'C++ expected a value or expression (a number, a variable, a call) here.',
    why: 'Usually a side effect of another mistake just above, like an unclosed quote or bracket, or an operator with nothing after it.',
    fix: 'Fix the errors above this one first, then check this line again.',
    before: 'int y = x + ;',
    after: 'int y = x + 1;',
  },
  {
    id: 'cpp-invalid-conversion', langs: ['cpp'], match: /invalid conversion from '(.+?)' to '(.+?)'/,
    simple: 'You\'re putting a {1} into a {2}.',
    what: 'The value has the wrong type for the variable it is stored in.',
    why: 'For example putting text ("hello") into an int.',
    fix: 'Use a variable of the right type (like string for text), or a value of the right type.',
    before: 'int x = "hello";',
    after: 'string x = "hello";',
  },

  // ── Java ──────────────────────────────────────────────────────────────────
  {
    id: 'java-semicolon', langs: ['java'], match: /';' expected/,
    simple: 'Add a semicolon (;) at the end of this line.',
    what: 'In Java every statement ends with a semicolon.',
    why: 'It is easy to forget, especially at the end of long lines.',
    fix: 'Type ; at the end of the statement.',
    before: 'int x = 5',
    after: 'int x = 5;',
  },
  {
    id: 'java-eof', langs: ['java'], match: /reached end of file while parsing/,
    simple: 'A closing } is missing at the end.',
    what: 'The file ended while a { (class, method or block) was still open.',
    why: 'Each class and method needs its own closing }. One was forgotten.',
    fix: 'Add } at the end. Count your { and }: they should match.',
    before: 'public class Main {\n    public static void main(String[] args) {\n    }',
    after: 'public class Main {\n    public static void main(String[] args) {\n    }\n}',
  },
  {
    id: 'java-unclosed-string', langs: ['java'], match: /unclosed (string|character) literal/,
    simple: 'This text is missing its closing quote.',
    what: 'A string starts with " but never ends with one.',
    why: 'The closing quote was forgotten before ) or ;.',
    fix: 'Add " at the end of the text.',
    before: 'System.out.println("hi);',
    after: 'System.out.println("hi");',
  },
  {
    id: 'java-cannot-find-symbol', langs: ['java'], match: /cannot find symbol/,
    simple: 'Java doesn\'t know this name.',
    what: 'You used a variable, method or class name that Java can\'t find.',
    why: 'Common causes: a typo, the wrong capital letter (Java is case-sensitive: String, not string), a variable that was never declared, or a missing import.',
    fix: 'Check the spelling and capitals, declare the variable first, or add the import.',
    before: 'public static void main(string[] args)',
    after: 'public static void main(String[] args)',
  },
  {
    id: 'java-expected-close', langs: ['java'], match: /'([)\]}])'( or ',')? expected/,
    simple: 'A closing {1} is missing.',
    what: 'Java expected {1} to finish the call or expression here.',
    why: 'A bracket was opened but not closed, often in a println.',
    fix: 'Add {1} before the ;.',
    before: 'System.out.println("hi";',
    after: 'System.out.println("hi");',
  },
  {
    id: 'java-incompatible', langs: ['java'], match: /incompatible types: (.+?) cannot be converted to (.+)/,
    simple: 'A {1} can\'t go into a {2}.',
    what: 'The value has a different type from the variable it is stored in.',
    why: 'For example storing text in an int, or a decimal in an int.',
    fix: 'Change the variable\'s type, or convert the value (Integer.parseInt for text that holds a number).',
    before: 'int x = "5";',
    after: 'int x = Integer.parseInt("5");',
  },
  {
    id: 'java-missing-return', langs: ['java'], match: /missing return statement/,
    simple: 'This method must return a value.',
    what: 'The method says it returns something (like int), but some path through it doesn\'t return anything.',
    why: 'A return was forgotten, or only some branches of an if return.',
    fix: 'Add a return with a value at the end of the method, or change its type to void.',
    before: 'static int f() {\n}',
    after: 'static int f() {\n    return 0;\n}',
  },
  {
    id: 'java-public-class', langs: ['java'], match: /class (\w+) is public, should be declared in a file named/,
    simple: 'Name your public class Main.',
    what: 'Java requires a public class to live in a file with the same name.',
    why: 'Lintwick checks your code as Main.java, so the public class must be called Main.',
    fix: 'Rename the class to Main, or remove the word public.',
    before: 'public class Hello {',
    after: 'public class Main {',
  },

  // ── Ruby ──────────────────────────────────────────────────────────────────
  {
    id: 'rb-missing-end', langs: ['ruby'], match: /expecting [`']end'/,
    simple: 'An end is missing.',
    what: 'Every def, if, while, do and class in Ruby needs a matching end.',
    why: 'One end was forgotten. The error appears at the bottom because Ruby only notices when the file runs out.',
    fix: 'Add end where the block should finish. Indenting each block makes the missing one easy to spot.',
    before: 'def greet\n  puts "hi"',
    after: 'def greet\n  puts "hi"\nend',
  },
  {
    id: 'rb-extra-end', langs: ['ruby'], match: /unexpected [`']end'/,
    simple: 'There is an extra end here.',
    what: 'This end doesn\'t close any open block.',
    why: 'One end too many, or a block opener (def, if, do) was deleted.',
    fix: 'Delete the extra end.',
    before: 'def greet\n  puts "hi"\nend\nend',
    after: 'def greet\n  puts "hi"\nend',
  },
  {
    id: 'rb-unterminated-string', langs: ['ruby'], match: /unterminated string/,
    simple: 'This text is missing its closing quote.',
    what: 'A string starts with a quote but never ends.',
    why: 'The closing quote was forgotten.',
    fix: 'Add the matching quote at the end of the text.',
    before: 'puts "hello',
    after: 'puts "hello"',
  },
  {
    id: 'rb-expecting-close', langs: ['ruby'], match: /expecting '([)\]}])'/,
    simple: 'A closing {1} is missing.',
    what: 'Ruby reached the end while waiting for {1}.',
    why: 'A bracket was opened and never closed.',
    fix: 'Add {1} where the call or list should end.',
    before: 'puts(1 + 2',
    after: 'puts(1 + 2)',
  },

  // ── JavaScript / TypeScript ───────────────────────────────────────────────
  {
    id: 'js-unterminated-string', langs: ['javascript', 'typescript'], match: /Unterminated (string constant|template)/,
    simple: 'This text (string) is missing its closing quote.',
    what: 'A string starts with a quote but never ends with the same quote.',
    why: 'The closing quote was forgotten, or a different kind of quote was used to close it.',
    fix: 'Add the same quote at the end of the text.',
    before: 'const name = "Alice',
    after: 'const name = "Alice"',
  },
  {
    id: 'js-missing-semicolon', langs: ['javascript', 'typescript'], match: /Missing semicolon/,
    simple: 'Two statements are stuck together on one line.',
    what: 'JavaScript found the start of a new statement where it expected the old one to end.',
    why: 'Two statements were written on one line without a ; between them, or something is missing in between.',
    fix: 'Put a ; between them, or move the second statement to its own line.',
    before: 'let a = 1 let b = 2',
    after: 'let a = 1; let b = 2',
  },
  {
    id: 'js-expected-comma', langs: ['javascript', 'typescript'], match: /Unexpected token, expected ","/,
    simple: 'A comma or a closing bracket is missing here.',
    what: 'JavaScript was in the middle of a list (arguments, array items or object properties) and expected a , or a closing bracket.',
    why: 'Either a comma between two items was skipped, or a ) ] } was never closed on the line above.',
    fix: 'Add the missing comma between items, or close the bracket on the line before.',
    before: 'console.log("hi"\nconst o = { a: 1 b: 2 }',
    after: 'console.log("hi")\nconst o = { a: 1, b: 2 }',
  },
  {
    id: 'js-expected-closer', langs: ['javascript', 'typescript'], match: /Unexpected token, expected "([)\]}])"/,
    simple: 'A closing {1} is missing.',
    what: 'JavaScript expected {1} here to finish what was opened earlier.',
    why: 'A bracket was opened but not closed.',
    fix: 'Add {1} where the call, list or block should end.',
    before: 'if (x > 2 {',
    after: 'if (x > 2) {',
  },
  {
    id: 'js-expected-opener', langs: ['javascript', 'typescript'], match: /Unexpected token, expected "([({[])"/,
    simple: 'An opening {1} is missing.',
    what: 'JavaScript expected {1} to start a block or list here.',
    why: 'A function, class method, if or loop body needs { at the start.',
    fix: 'Add {1} where the block begins.',
    before: 'constructor(name)\n  this.name = name\n}',
    after: 'constructor(name) {\n  this.name = name\n}',
  },
  {
    id: 'js-unexpected-keyword', langs: ['javascript', 'typescript'], match: /Unexpected keyword '(\w+)'/,
    simple: '{1} is a reserved word: pick another name.',
    what: 'Words like class, return, new and function have special meaning, so they can\'t be used as names.',
    why: 'It is natural to name a variable after what it holds, like class.',
    fix: 'Rename it, for example to className or myClass.',
    before: 'const class = 1',
    after: 'const className = 1',
  },
  {
    id: 'js-const-init', langs: ['javascript', 'typescript'], match: /Missing initializer in const declaration/,
    simple: 'A const needs a value straight away.',
    what: 'const creates a value that can never change, so it must be given one when it is created.',
    why: 'The = and value were left out.',
    fix: 'Give it a value, or use let if it will be set later.',
    before: 'const x',
    after: 'const x = 0',
  },
  {
    id: 'js-invalid-lhs', langs: ['javascript', 'typescript'], match: /Invalid left-hand side in assignment/,
    simple: 'You can only store a value in a variable.',
    what: 'The thing on the left of = isn\'t something that can hold a value.',
    why: 'Often = was typed where === (compare) was meant, or the sides are swapped.',
    fix: 'Put the variable on the left, or use === to compare.',
    before: 'if (x + 1 = 2)',
    after: 'if (x + 1 === 2)',
  },
  {
    id: 'js-unexpected-token', langs: ['javascript', 'typescript'], match: /^Unexpected token\.?(\s*\(\d+:\d+\))?$/,
    simple: 'Something here doesn\'t belong, or something before it is missing.',
    what: 'JavaScript found a character it didn\'t expect at this point.',
    why: 'Common causes: an extra or missing bracket, an operator with nothing after it (like x ** ;), or a typo.',
    fix: 'Check that every ( [ { has a partner, and that nothing is missing just before this point.',
    before: 'const double = x => x ** ;',
    after: 'const double = x => x ** 2;',
  },

  // ── JSON ──────────────────────────────────────────────────────────────────
  {
    id: 'json-trailing-comma', langs: ['json'], match: /Expected double-quoted property name/,
    simple: 'Remove the comma before the closing }.',
    what: 'JSON doesn\'t allow a comma after the last item.',
    why: 'JavaScript allows trailing commas, but JSON is stricter.',
    fix: 'Delete the last comma before } or ].',
    before: '{"a": 1,}',
    after: '{"a": 1}',
  },
  {
    id: 'json-property-name', langs: ['json'], match: /Expected property name or '}'/,
    simple: 'Keys must be in "double quotes".',
    what: 'In JSON every key is text in double quotes. Single quotes, bare words and comments aren\'t allowed.',
    why: 'JSON looks like a JavaScript object, but its rules are stricter.',
    fix: 'Put the key in double quotes and remove any comments.',
    before: "{'a': 1, b: 2}",
    after: '{"a": 1, "b": 2}',
  },
  {
    id: 'json-comma-or-brace', langs: ['json'], match: /Expected ',' or '[}\]]' after (property value|array element)/,
    simple: 'A comma or a closing bracket is missing.',
    what: 'After each value, JSON expects a comma (more items follow) or a closing } or ].',
    why: 'A comma between two items was left out, or the object or list was never closed.',
    fix: 'Add a comma between items, or close the object or list.',
    before: '{"a": 1 "b": 2}',
    after: '{"a": 1, "b": 2}',
  },
  {
    id: 'json-unexpected-end', langs: ['json'], match: /Unexpected end of JSON input/,
    simple: 'The JSON stops before it is finished.',
    what: 'A bracket or quote was opened but the text ended first.',
    why: 'The closing } or ] was cut off or forgotten.',
    fix: 'Add the missing closing brackets at the end.',
    before: '{"a": [1, 2',
    after: '{"a": [1, 2]}',
  },

  // ── HTML ──────────────────────────────────────────────────────────────────
  {
    id: 'html-never-closed', langs: ['html'], match: /<(\w+)> was never closed/,
    simple: 'Close the <{1}> tag with </{1}>.',
    what: 'You opened a <{1}> element but didn\'t close it.',
    why: 'Closing tags get lost when elements are nested, especially when the inner one is closed after the outer one.',
    fix: 'Add </{1}> where the element should end. Close inner tags before outer ones.',
    before: '<div><p>hi</div>',
    after: '<div><p>hi</p></div>',
  },
  {
    id: 'html-unexpected-close', langs: ['html'], match: /Unexpected closing tag <\/(\w+)>/,
    simple: 'This </{1}> doesn\'t close anything.',
    what: 'There is a closing tag with no matching opening tag, or tags are closed in the wrong order.',
    why: 'Tags must close in the reverse order they opened: last opened, first closed.',
    fix: 'Remove the extra </{1}>, or reorder the closing tags.',
    before: '<p><b>hi</p></b>',
    after: '<p><b>hi</b></p>',
  },

  // ── CSS ───────────────────────────────────────────────────────────────────
  {
    id: 'css-never-closed', langs: ['css'], match: /'\{' was never closed/,
    simple: 'Close this rule with }.',
    what: 'A rule opened with { never got its closing }.',
    why: 'The } was forgotten at the end of the rule.',
    fix: 'Add } after the last property of the rule.',
    before: 'p { color: red;',
    after: 'p { color: red; }',
  },
  {
    id: 'css-colon', langs: ['css'], match: /Colon is expected/,
    simple: 'Put a colon between the property and its value.',
    what: 'Each CSS line is property: value;.',
    why: 'The colon was skipped.',
    fix: 'Add : after the property name.',
    before: 'p { color red; }',
    after: 'p { color: red; }',
  },
  {
    id: 'css-extra-brace', langs: ['css'], match: /Unexpected '\}'/,
    simple: 'There is an extra } here.',
    what: 'This } doesn\'t close any rule.',
    why: 'One closing brace too many.',
    fix: 'Delete the extra }.',
    before: 'p { color: red; } }',
    after: 'p { color: red; }',
  },
  {
    id: 'css-unexpected-input', langs: ['css'], match: /Unexpected input/,
    simple: 'Check the line above for a missing semicolon (;).',
    what: 'CSS found something it didn\'t expect, usually because the previous property didn\'t end with ;.',
    why: 'Without ;, two properties run together into one.',
    fix: 'End every property with ;.',
    before: 'p { color: red\n  margin: 0; }',
    after: 'p { color: red;\n  margin: 0; }',
  },

  // ── SQL ───────────────────────────────────────────────────────────────────
  {
    id: 'sql-end-of-input', langs: ['sql'], match: /but (found )?end of input/,
    simple: 'The query stops before it is finished.',
    what: 'The query ended while something was still open, often a quote or bracket.',
    why: 'A closing \' or ) was forgotten, or the query was cut short (for example WHERE with no condition).',
    fix: 'Close every quote and bracket, and finish the last clause.',
    before: "SELECT * FROM users WHERE name = 'bob;",
    after: "SELECT * FROM users WHERE name = 'bob';",
  },
  {
    id: 'sql-expected', langs: ['sql'], match: /^Expected .+ but .+ found/,
    simple: 'Something in the query is misspelled or in the wrong place.',
    what: 'The SQL reader got lost at this point.',
    why: 'Common causes: a misspelled keyword (SELEC), a comma before FROM, a missing comma between columns, or WHERE with no condition.',
    fix: 'Check keyword spelling, put commas only between columns, and finish each clause.',
    before: 'SELECT name, FROM users;',
    after: 'SELECT name FROM users;',
  },

  // ── YAML ──────────────────────────────────────────────────────────────────
  {
    id: 'yaml-tab', langs: ['yaml'], match: /tab characters must not be used/,
    simple: 'Use spaces, not tabs, to indent YAML.',
    what: 'YAML only allows spaces for indentation.',
    why: 'The Tab key was used, or code was pasted with tabs.',
    fix: 'Replace each tab with 2 spaces.',
    before: 'a:\n\tb: 1',
    after: 'a:\n  b: 1',
  },
  {
    id: 'yaml-bad-indent', langs: ['yaml'], match: /bad indentation/,
    simple: 'This line doesn\'t line up with its neighbours.',
    what: 'In YAML, items at the same level must start in exactly the same column.',
    why: 'One space too many or too few.',
    fix: 'Line it up with the items above it.',
    before: 'a:\n  b: 1\n c: 2',
    after: 'a:\n  b: 1\n  c: 2',
  },
  {
    id: 'yaml-duplicate', langs: ['yaml'], match: /duplicated mapping key/,
    simple: 'This key appears twice.',
    what: 'Each key can only appear once at the same level.',
    why: 'The same setting was added twice, maybe after copying.',
    fix: 'Remove one of them, or rename it.',
    before: 'a: 1\na: 2',
    after: 'a: 1\nb: 2',
  },
  {
    id: 'yaml-quote', langs: ['yaml'], match: /within a (double|single) quoted scalar/,
    simple: 'This text is missing its closing quote.',
    what: 'A quoted value never ends with its closing quote.',
    why: 'The closing quote was forgotten.',
    fix: 'Add the matching quote at the end of the value.',
    before: 'a: "hi',
    after: 'a: "hi"',
  },
  {
    id: 'yaml-missing-colon', langs: ['yaml'], match: /end of the stream or a document separator is expected/,
    simple: 'A line is missing its colon (key: value).',
    what: 'Every YAML entry is key: value, with a colon and a space.',
    why: 'The colon was left out, so YAML can\'t tell the key from the value.',
    fix: 'Add ": " between the key and the value on the line above.',
    before: 'name Alice',
    after: 'name: Alice',
  },
]

// Fallbacks by kind, when no specific entry matches
const BY_KIND = {
  bracket: {
    id: 'kind-bracket',
    simple: 'A bracket is missing, extra, or doesn\'t match.',
    what: 'Every ( [ { must be closed by its own partner ) ] }, in the right order.',
    why: 'Brackets get lost in long lines and nested calls.',
    fix: 'Count the opening and closing brackets around this line and add or remove the odd one out.',
  },
  indent: {
    id: 'kind-indent',
    simple: 'The indentation (spaces at the start) is off.',
    what: 'The number of spaces at the start of this line doesn\'t fit with the lines around it.',
    why: 'An extra or missing space, or tabs mixed with spaces.',
    fix: 'Use the same number of spaces for every line in a block (4 is common).',
  },
  missing: {
    id: 'kind-missing',
    simple: 'A symbol is missing here.',
    what: 'The language expected a punctuation mark, such as ; : or , at this point.',
    why: 'Small symbols are the easiest things to forget.',
    fix: 'Add the symbol named in the message where the line ends or where two items meet.',
  },
  string: {
    id: 'kind-string',
    simple: 'Some text is missing its closing quote.',
    what: 'A string started with a quote but never ended.',
    why: 'The closing quote was forgotten.',
    fix: 'Add the same quote at the end of the text.',
  },
}

function fill(text, m) {
  if (!text) return text
  const open = m?.[1]
  return text
    .replace(/\{close\}/g, PAIRS[open] ?? '')
    .replace(/\{name\}/g, NAMES[open] ?? 'bracket')
    .replace(/\{(\d)\}/g, (_, i) => m?.[+i] ?? '')
}

/**
 * Plain-English help for one diagnostic, or null when there is nothing useful
 * to say (network problems, internal errors, unknown messages of no known kind).
 */
export function explainDiagnostic(diagnostic, language) {
  if (!diagnostic || diagnostic.type === 'Network' || diagnostic.type === 'Internal') return null
  const message = String(diagnostic.message ?? '')
  for (const e of ENTRIES) {
    if (e.langs !== ALL && !e.langs.includes(language)) continue
    const m = message.match(e.match)
    if (!m) continue
    return {
      id: e.id,
      simple: fill(e.simple, m),
      what: fill(e.what, m),
      why: fill(e.why, m),
      fix: fill(e.fix, m),
      before: fill(e.before, m),
      after: fill(e.after, m),
    }
  }
  const { kind } = classifyDiagnostic(diagnostic)
  const k = BY_KIND[kind]
  return k ? { ...k } : null
}

export const CATALOGUE_IDS = ENTRIES.map(e => e.id)

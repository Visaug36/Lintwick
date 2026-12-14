// Classic first-year mistakes, a few per language, to load and learn from.
// Each one has a short lesson that is shown above the error cards while it is
// loaded. Unlike SAMPLES (several bugs at once), each classic is ONE mistake,
// so the student sees exactly what that mistake looks like to the checker.

export const CLASSICS = {
  python: [
    {
      id: 'py-colon', title: 'Forgot the colon',
      lesson: 'Lines that start a block (def, if, for, while, class) end with a colon.',
      code: 'def greet(name)\n    print("Hello, " + name)\n\ngreet("Naram")\n',
    },
    {
      id: 'py-indent', title: 'Wrong indentation',
      lesson: 'Python uses indentation to know which lines belong together. Use 4 spaces per level.',
      code: 'def total(prices):\n    result = 0\n    for p in prices:\n        result += p\n  return result\n',
    },
    {
      id: 'py-eq', title: '= instead of ==',
      lesson: '= stores a value. == compares two values.',
      code: 'age = 18\nif age = 18:\n    print("Just turned 18!")\n',
    },
    {
      id: 'py-bracket', title: 'Unclosed bracket',
      lesson: 'Every ( needs a ). Count them when a line has calls inside calls.',
      code: 'name = input("Your name: ")\nprint("Hi " + name.upper()\n',
    },
    {
      id: 'py-quote', title: 'Missing quote',
      lesson: 'Text (a string) starts and ends with the same kind of quote.',
      code: 'message = "Welcome to AUST\nprint(message)\n',
    },
  ],
  cpp: [
    {
      id: 'cpp-semicolon', title: 'Missing semicolon',
      lesson: 'Every C++ statement ends with ;. The error often points at the next line.',
      code: '#include <iostream>\nusing namespace std;\n\nint main() {\n    int x = 5\n    cout << x << endl;\n    return 0;\n}\n',
    },
    {
      id: 'cpp-namespace', title: 'Forgot using namespace std',
      lesson: 'cout, cin and endl live in std. Write std::cout, or add using namespace std;.',
      code: '#include <iostream>\n\nint main() {\n    cout << "Hello" << endl;\n    return 0;\n}\n',
    },
    {
      id: 'cpp-brace', title: 'Missing closing brace',
      lesson: 'Every { needs a }. Line each } up under the line that opened it.',
      code: '#include <iostream>\nusing namespace std;\n\nint main() {\n    int n = 3;\n    if (n > 2) {\n        cout << "big" << endl;\n    return 0;\n}\n',
    },
    {
      id: 'cpp-quote', title: 'Missing quote',
      lesson: 'Text in C++ goes between double quotes: "like this".',
      code: '#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello << endl;\n    return 0;\n}\n',
    },
  ],
  java: [
    {
      id: 'java-semicolon', title: 'Missing semicolon',
      lesson: 'Every Java statement ends with ;.',
      code: 'public class Main {\n    public static void main(String[] args) {\n        int x = 5\n        System.out.println(x);\n    }\n}\n',
    },
    {
      id: 'java-case', title: 'string instead of String',
      lesson: 'Java is case-sensitive: String with a capital S.',
      code: 'public class Main {\n    public static void main(string[] args) {\n        System.out.println("Hi");\n    }\n}\n',
    },
    {
      id: 'java-brace', title: 'Missing closing brace',
      lesson: 'The class and each method need their own closing }.',
      code: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hi");\n    }\n',
    },
    {
      id: 'java-return', title: 'Forgot to return',
      lesson: 'A method that says it returns a value (like int) must return one.',
      code: 'public class Main {\n    static int square(int n) {\n        int result = n * n;\n    }\n\n    public static void main(String[] args) {\n        System.out.println(square(4));\n    }\n}\n',
    },
  ],
  ruby: [
    {
      id: 'rb-end', title: 'Missing end',
      lesson: 'def, if, while and do each need a matching end.',
      code: 'def greet(name)\n  if name == ""\n    puts "Hello, stranger"\n  else\n    puts "Hello, #{name}"\n  end\n',
    },
    {
      id: 'rb-quote', title: 'Missing quote',
      lesson: 'Text starts and ends with the same kind of quote.',
      code: 'puts "Hello, world\n',
    },
  ],
  javascript: [
    {
      id: 'js-bracket', title: 'Unclosed bracket',
      lesson: 'Every ( needs a ). The error often shows up on the next line.',
      code: 'const name = "Naram"\nconsole.log("Hello, " + name\nconsole.log("Bye")\n',
    },
    {
      id: 'js-quote', title: 'Missing quote',
      lesson: 'Text starts and ends with the same kind of quote.',
      code: 'const greeting = "Hello\nconsole.log(greeting)\n',
    },
    {
      id: 'js-const', title: 'const without a value',
      lesson: 'A const must get its value straight away. Use let if it changes later.',
      code: 'const total\ntotal = 10\n',
    },
    {
      id: 'js-reserved', title: 'Reserved word as a name',
      lesson: 'Words like class, new and return have special meanings, so they can\'t be names.',
      code: 'const class = "CCE 201"\nconsole.log(class)\n',
    },
  ],
  typescript: [
    {
      id: 'ts-type', title: 'Missing type after the colon',
      lesson: 'After a colon in a declaration comes the type: let age: number = 5.',
      code: 'let age: = 20\n',
    },
    {
      id: 'ts-brace', title: 'Unclosed interface',
      lesson: 'An interface body goes between { and }.',
      code: 'interface Student {\n  name: string\n  age: number\n\nconst s: Student = { name: "Naram", age: 20 }\n',
    },
  ],
  json: [
    {
      id: 'json-comma', title: 'Comma after the last item',
      lesson: 'JSON doesn\'t allow a comma after the last item.',
      code: '{\n  "name": "Naram",\n  "major": "CCE",\n}\n',
    },
    {
      id: 'json-quotes', title: 'Single quotes',
      lesson: 'JSON keys and text use "double quotes" only.',
      code: "{\n  'name': 'Naram'\n}\n",
    },
  ],
  html: [
    {
      id: 'html-close', title: 'Unclosed tag',
      lesson: 'Close tags in reverse order: the last one opened is closed first.',
      code: '<ul>\n  <li>One\n  <li>Two</li>\n</ul>\n<p>Hello <b>world</p>\n',
    },
  ],
  css: [
    {
      id: 'css-semicolon', title: 'Missing semicolon',
      lesson: 'Each property ends with ;.',
      code: 'h1 {\n  color: navy\n  font-size: 32px;\n}\n',
    },
    {
      id: 'css-brace', title: 'Missing closing brace',
      lesson: 'Each rule ends with }.',
      code: 'p {\n  color: gray;\n\nh1 {\n  color: navy;\n}\n',
    },
  ],
  sql: [
    {
      id: 'sql-comma', title: 'Comma before FROM',
      lesson: 'Commas go between columns, never before FROM.',
      code: 'SELECT name, age, FROM students;\n',
    },
    {
      id: 'sql-quote', title: 'Unclosed quote',
      lesson: 'Text values go between single quotes: \'like this\'.',
      code: "SELECT * FROM students WHERE major = 'CCE;\n",
    },
  ],
  yaml: [
    {
      id: 'yaml-tab', title: 'Tab instead of spaces',
      lesson: 'YAML indentation uses spaces only.',
      code: 'student:\n\tname: Naram\n',
    },
    {
      id: 'yaml-indent', title: 'Uneven indentation',
      lesson: 'Items at the same level start in the same column.',
      code: 'student:\n  name: Naram\n   major: CCE\n',
    },
  ],
}

export function classicsFor(language) {
  return CLASSICS[language] ?? []
}

// Execution dispatch, mirroring checkers/index.js.
//
// Everything runs in the user's own browser. Nothing here talks to the
// code-sandbox backend: its /run endpoint executes without isolation on the
// deployment we have, so it is disabled server-side and stays that way.
//
// Heavy runtimes (Pyodide, sql.js, sucrase) load from CDN inside the
// individual runners, on first use only. That keeps package.json untouched
// and costs nothing for users who never press Run.

const LOADERS = {
  javascript: () => import('./javascript.js'),
  typescript: () => import('./typescript.js'),
  python:     () => import('./python.js'),
  sql:        () => import('./sql.js'),
  html:       () => import('./html.js'),
}

// `stdin: true` means the language can read standard input, so the Output
// panel offers a box to supply it. Only Python does today — the JS worker has
// no input() equivalent, and SQL and HTML have no notion of stdin at all.
export const RUNNABLE = {
  javascript: { runnable: true,  label: 'Run' },
  typescript: { runnable: true,  label: 'Run' },
  python:     { runnable: true,  label: 'Run', stdin: true },
  sql:        { runnable: true,  label: 'Run' },
  html:       { runnable: true,  label: 'Preview' },
  cpp:        { runnable: false, reason: 'C++ needs a compiler on a server, and running code on ours is disabled.' },
  java:       { runnable: false, reason: 'Java needs a compiler on a server, and running code on ours is disabled.' },
  ruby:       { runnable: false, reason: 'Ruby needs an interpreter on a server, and running code on ours is disabled.' },
  json:       { runnable: false, reason: 'JSON is data, not executable.' },
  yaml:       { runnable: false, reason: 'YAML is data, not executable.' },
  css:        { runnable: false, reason: 'CSS is not executable on its own — paste it into an HTML document to preview it.' },
}

export function isRunnable(language) {
  return RUNNABLE[language]?.runnable === true
}

const cache = new Map()

/**
 * @param {object} [opts] — forwarded to the runner. `onProgress(msg)` is
 *   called by runners that download a large runtime; `timeoutMs` overrides
 *   the execution limit.
 * @returns {Promise<{stdout:string, stderr:string, exitStatus:string,
 *                    durationMs:number, timedOut:boolean, preview?:string}>}
 */
export async function runCode(language, code, stdin = '', opts = {}) {
  if (!isRunnable(language)) {
    throw new Error(`${language} is not runnable in the browser`)
  }
  let runner = cache.get(language)
  if (!runner) {
    const mod = await LOADERS[language]()
    runner = mod.run
    cache.set(language, runner)
  }
  return runner(code, stdin, opts)
}

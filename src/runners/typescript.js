import { run as runJavaScript } from './javascript.js'

// TypeScript runs by having its types removed and then executing as
// JavaScript. sucrase does exactly that transform and nothing else, which is
// what we want — this is a syntax tool, and full type checking would mean
// shipping the TypeScript compiler.
//
// Loaded from CDN on first use rather than bundled: there is no package
// manager available in this project's development environment, so a bundled
// dependency could not be installed or tested locally.
const SUCRASE_URL = 'https://esm.sh/sucrase@3.35.0'

let sucrasePromise = null
function getSucrase() {
  if (!sucrasePromise) {
    sucrasePromise = import(/* @vite-ignore */ SUCRASE_URL).catch((err) => {
      sucrasePromise = null   // let a later run retry after a network blip
      throw err
    })
  }
  return sucrasePromise
}

export async function stripTypes(code) {
  const sucrase = await getSucrase()
  const { code: js } = sucrase.transform(code, {
    transforms: ['typescript', 'jsx'],
    jsxRuntime: 'preserve',
  })
  return js
}

export async function run(code, stdin = '', opts = {}) {
  let js
  try {
    js = await stripTypes(code)
  } catch (err) {
    return {
      stdout: '',
      stderr: `Could not load the TypeScript transformer: ${err.message}. Running TypeScript needs a network connection.`,
      exitStatus: 'error',
      durationMs: 0,
      timedOut: false,
    }
  }
  return runJavaScript(js, stdin, opts)
}

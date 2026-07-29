// Real CPython, compiled to WebAssembly, running in the browser.
//
// Loaded from CDN on first Run and cached by the browser afterwards. It is
// roughly 7 MB, so the first run of the session is slow — the UI shows a
// loading note for exactly this reason. Nothing downloads for users who never
// press Run on Python.
const PYODIDE_VERSION = '0.26.4'
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`

let pyodidePromise = null

// onProgress lets the UI say something during a multi-megabyte download.
export function loadPython(onProgress) {
  if (!pyodidePromise) {
    onProgress?.('Downloading the Python runtime (about 7 MB, first run only)…')
    pyodidePromise = import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)
      .then(m => m.loadPyodide({ indexURL: PYODIDE_URL }))
      .catch((err) => {
        pyodidePromise = null  // allow a retry after a network failure
        throw err
      })
  }
  return pyodidePromise
}

export async function run(code, stdin = '', { onProgress } = {}) {
  const started = Date.now()

  let py
  try {
    py = await loadPython(onProgress)
  } catch (err) {
    return {
      stdout: '',
      stderr: `Could not load the Python runtime: ${err.message}. Running Python needs a network connection.`,
      exitStatus: 'error', durationMs: Date.now() - started, timedOut: false,
    }
  }

  const out = []
  const errs = []
  py.setStdout({ batched: (s) => out.push(s) })
  py.setStderr({ batched: (s) => errs.push(s) })
  if (stdin) {
    const lines = stdin.split('\n')
    let i = 0
    py.setStdin({ stdin: () => (i < lines.length ? lines[i++] : null) })
  }

  let exitStatus = 'ok'
  try {
    await py.runPythonAsync(code)
  } catch (err) {
    exitStatus = 'error'
    // Pyodide puts the full Python traceback on the message, which is exactly
    // what a Python programmer expects to read.
    errs.push(String(err.message ?? err))
  }

  return {
    stdout: out.join('\n'),
    stderr: errs.join('\n'),
    exitStatus,
    durationMs: Date.now() - started,
    timedOut: false,
  }
}

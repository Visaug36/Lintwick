// Executes user JavaScript with console output captured.
//
// A Worker has no DOM access and cannot reach into the page, which is the
// isolation that matters here: the code being run is whatever is in the
// editor, and the user may not have written it.
//
// The worker is created fresh for each run and terminated afterwards, so
// state never leaks between runs and an infinite loop is killable.

const lines = []

function render(value, depth = 0) {
  if (value instanceof Error) return `${value.name}: ${value.message}`
  if (typeof value === 'string') return depth === 0 ? value : JSON.stringify(value)
  if (typeof value === 'function') return `[Function: ${value.name || 'anonymous'}]`
  if (typeof value === 'bigint') return `${value}n`
  if (value === undefined) return 'undefined'
  if (value === null) return 'null'
  if (typeof value !== 'object') return String(value)
  if (depth > 4) return '…'
  try {
    if (Array.isArray(value)) return `[ ${value.map(v => render(v, depth + 1)).join(', ')} ]`
    const entries = Object.entries(value).map(([k, v]) => `${k}: ${render(v, depth + 1)}`)
    return `{ ${entries.join(', ')} }`
  } catch {
    return String(value)
  }
}

const capture = (stream) => (...args) => {
  lines.push({ stream, text: args.map(a => render(a)).join(' ') })
}

self.console = {
  log:   capture('out'),
  info:  capture('out'),
  debug: capture('out'),
  warn:  capture('err'),
  error: capture('err'),
  table: capture('out'),
  trace: capture('err'),
}

self.addEventListener('message', async (event) => {
  const { code } = event.data
  let exitStatus = 'ok'
  try {
    // Indirect eval keeps the user's code out of this function's scope, so it
    // cannot see `lines`, `render`, or the message handler.
    const result = await (0, eval)(
      `(async () => { ${code}\n })()`
    )
    if (result !== undefined) lines.push({ stream: 'out', text: render(result) })
  } catch (err) {
    exitStatus = 'error'
    lines.push({ stream: 'err', text: err instanceof Error ? `${err.name}: ${err.message}` : String(err) })
  }
  self.postMessage({
    stdout: lines.filter(l => l.stream === 'out').map(l => l.text).join('\n'),
    stderr: lines.filter(l => l.stream === 'err').map(l => l.text).join('\n'),
    exitStatus,
  })
})

// Spawns a fresh worker per run and enforces a hard timeout.
//
// Fresh-per-run matters twice: state cannot leak between runs, and an
// infinite loop is killable — terminate() is the only reliable way to stop
// runaway JavaScript, and it only works on a worker.

const DEFAULT_TIMEOUT_MS = 5000

export async function run(code, _stdin = '', { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const started = Date.now()

  // No Worker (Node test env, ancient browser): fall back to a plain
  // indirect eval with console capture. A synchronous infinite loop cannot be
  // interrupted on this path — browsers always have Workers, so this is a
  // test-environment concession, not the shipping behaviour.
  if (typeof Worker === 'undefined') {
    return runInline(code, started, timeoutMs)
  }

  const { default: SandboxWorker } = await import('./_sandboxWorker.js?worker')
  const worker = new SandboxWorker()

  return new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      worker.terminate()
      resolve({ durationMs: Date.now() - started, timedOut: false, ...result })
    }

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      worker.terminate()
      resolve({
        stdout: '', stderr: `Stopped after ${timeoutMs}ms — the code was still running.`,
        exitStatus: 'timeout', durationMs: Date.now() - started, timedOut: true,
      })
    }, timeoutMs)

    worker.addEventListener('message', (e) => finish(e.data))
    worker.addEventListener('error', (e) => finish({
      stdout: '', stderr: e.message || 'Worker crashed', exitStatus: 'error',
    }))

    worker.postMessage({ code })
  })
}

// Worker-less fallback. Mirrors the worker's console capture so results have
// the same shape either way.
async function runInline(code, started, timeoutMs) {
  const lines = []
  const push = (stream) => (...args) => lines.push({
    stream,
    text: args.map(a => (typeof a === 'string' ? a : safeStringify(a))).join(' '),
  })
  const original = globalThis.console
  globalThis.console = { log: push('out'), info: push('out'), debug: push('out'),
                         warn: push('err'), error: push('err'), table: push('out'),
                         trace: push('err') }
  let exitStatus = 'ok'
  let timedOut = false
  try {
    await Promise.race([
      (0, eval)(`(async () => { ${code}\n })()`),
      new Promise((_, rej) => setTimeout(() => { timedOut = true; rej(new Error('timeout')) }, timeoutMs)),
    ])
  } catch (err) {
    if (timedOut) exitStatus = 'timeout'
    else { exitStatus = 'error'; lines.push({ stream: 'err', text: err instanceof Error ? `${err.name}: ${err.message}` : String(err) }) }
  } finally {
    globalThis.console = original
  }
  return {
    stdout: lines.filter(l => l.stream === 'out').map(l => l.text).join('\n'),
    stderr: timedOut
      ? `Stopped after ${timeoutMs}ms — the code was still running.`
      : lines.filter(l => l.stream === 'err').map(l => l.text).join('\n'),
    exitStatus, durationMs: Date.now() - started, timedOut,
  }
}

function safeStringify(v) {
  if (v instanceof Error) return `${v.name}: ${v.message}`
  try { return JSON.stringify(v) ?? String(v) } catch { return String(v) }
}

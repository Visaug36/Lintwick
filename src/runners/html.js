// HTML "runs" by being rendered. The result carries a `preview` string that
// the Output panel drops into a sandboxed iframe's srcdoc.
//
// The iframe is sandboxed with allow-scripts but deliberately WITHOUT
// allow-same-origin. That combination gives the document a unique opaque
// origin, so scripts inside it can run but cannot read cookies, localStorage,
// or anything belonging to Lintwick itself.
export async function run(code) {
  const started = Date.now()
  return {
    stdout: '',
    stderr: '',
    exitStatus: 'ok',
    durationMs: Date.now() - started,
    timedOut: false,
    preview: code,
  }
}

import { useCallback, useRef, useState } from 'react'
import { runCode } from '../runners/index.js'

/**
 * Run state for the Output panel.
 *
 * Sequence-guarded the same way useChecker is: a slow first Python run must
 * not overwrite the result of a fast run the user started afterwards.
 */
export function useRunner() {
  const [result, setResult]   = useState(null)
  const [isRunning, setRunning] = useState(false)
  const [progress, setProgress] = useState(null)
  const seqRef = useRef(0)

  const execute = useCallback(async (code, language, stdin) => {
    if (!code.trim()) return
    const seq = ++seqRef.current
    setRunning(true)
    setProgress(null)
    setResult(null)
    try {
      const r = await runCode(language, code, stdin, {
        onProgress: (msg) => { if (seq === seqRef.current) setProgress(msg) },
      })
      if (seq === seqRef.current) setResult(r)
    } catch (err) {
      if (seq === seqRef.current) {
        setResult({
          stdout: '', stderr: err.message, exitStatus: 'error',
          durationMs: 0, timedOut: false,
        })
      }
    } finally {
      if (seq === seqRef.current) { setRunning(false); setProgress(null) }
    }
  }, [])

  // Bumping the sequence orphans the in-flight promise; the worker's own
  // timeout still terminates it.
  const cancel = useCallback(() => {
    seqRef.current++
    setRunning(false)
    setProgress(null)
  }, [])

  const clear = useCallback(() => { seqRef.current++; setResult(null) }, [])

  return { result, isRunning, progress, execute, cancel, clear }
}

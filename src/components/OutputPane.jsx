export default function OutputPane({
  result, isRunning, progress, language, reason,
  needsStdin, stdin, onStdinChange,
}) {
  // Shown above every state so input can be prepared before the first run,
  // and adjusted between runs without losing the previous output.
  const stdinBox = needsStdin ? (
    <details className="stdin-box">
      <summary className="stdin-summary">Standard input</summary>
      <textarea
        className="stdin-field"
        value={stdin}
        onChange={e => onStdinChange(e.target.value)}
        placeholder="One value per line — each becomes one input() call."
        rows={3}
        aria-label="Standard input for the program"
      />
    </details>
  ) : null

  if (reason) {
    return (
      <div className="output-state">
        <p className="output-heading">Not runnable here</p>
        <p className="output-sub">{reason}</p>
      </div>
    )
  }

  if (isRunning) {
    return (
      <>
        {stdinBox}
        <div className="output-state" role="status">
          <div className="loading-pulse" aria-hidden="true"><span /><span /><span /></div>
          <p className="output-heading">Running…</p>
          {progress && <p className="output-sub">{progress}</p>}
        </div>
      </>
    )
  }

  if (!result) {
    return (
      <>
        {stdinBox}
        <div className="output-state">
          <p className="output-heading">Nothing has run yet.</p>
          <p className="output-sub">Press Run to execute this {language} in your browser.</p>
        </div>
      </>
    )
  }

  if (result.preview !== undefined) {
    return (
      <div className="output-preview">
        <iframe
          title="HTML preview"
          className="preview-frame"
          sandbox="allow-scripts"
          srcDoc={result.preview}
        />
      </div>
    )
  }

  return (
    <div className="output-result">
      {stdinBox}
      <div className="output-meta">
        <span className={`output-status output-status-${result.exitStatus}`}>
          {result.exitStatus === 'ok' ? 'Finished' :
           result.exitStatus === 'timeout' ? 'Timed out' : 'Error'}
        </span>
        <span className="output-duration">{result.durationMs} ms</span>
      </div>
      {result.stdout && <pre className="output-stdout">{result.stdout}</pre>}
      {result.stderr && <pre className="output-stderr">{result.stderr}</pre>}
      {!result.stdout && !result.stderr && (
        <p className="output-sub">Ran successfully with no output.</p>
      )}
    </div>
  )
}

// SQLite compiled to WebAssembly, against a fresh in-memory database per run.
//
// Fresh-per-run means a script that creates tables and inserts rows behaves
// the same every time, which is what someone learning SQL expects. It also
// means nothing persists, so there is no state to leak or corrupt.
const SQLJS_VERSION = '1.11.0'
const SQLJS_BASE = `https://cdn.jsdelivr.net/npm/sql.js@${SQLJS_VERSION}/dist/`

let sqlPromise = null

function loadSql(onProgress) {
  if (!sqlPromise) {
    onProgress?.('Downloading the SQLite engine (first run only)…')
    sqlPromise = import(/* @vite-ignore */ `${SQLJS_BASE}sql-wasm.js`)
      .then(m => (m.default ?? globalThis.initSqlJs)({ locateFile: (f) => SQLJS_BASE + f }))
      .catch((err) => { sqlPromise = null; throw err })
  }
  return sqlPromise
}

export async function run(code, _stdin = '', { onProgress } = {}) {
  const started = Date.now()

  let SQL
  try {
    SQL = await loadSql(onProgress)
  } catch (err) {
    return {
      stdout: '',
      stderr: `Could not load the SQLite engine: ${err.message}. Running SQL needs a network connection.`,
      exitStatus: 'error', durationMs: Date.now() - started, timedOut: false,
    }
  }

  const db = new SQL.Database()
  const out = []
  let exitStatus = 'ok'
  let stderr = ''

  try {
    const results = db.exec(code)
    if (results.length === 0) {
      out.push('Statement executed. No rows returned.')
    }
    for (const { columns, values } of results) {
      out.push(formatTable(columns, values))
      out.push(`(${values.length} row${values.length === 1 ? '' : 's'})`)
    }
  } catch (err) {
    exitStatus = 'error'
    stderr = String(err.message ?? err)
  } finally {
    db.close()
  }

  return {
    stdout: out.join('\n'),
    stderr,
    exitStatus,
    durationMs: Date.now() - started,
    timedOut: false,
  }
}

// Fixed-width columns, so results line up in a monospace panel.
export function formatTable(columns, values) {
  const rows = [columns, ...values.map(r => r.map(c => (c === null ? 'NULL' : String(c))))]
  const widths = columns.map((_, i) => Math.max(...rows.map(r => String(r[i] ?? '').length)))
  const line = (cells) => cells.map((c, i) => String(c ?? '').padEnd(widths[i])).join('  ')
  return [line(rows[0]), widths.map(w => '─'.repeat(w)).join('  '), ...rows.slice(1).map(line)].join('\n')
}

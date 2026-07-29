// SQLite compiled to WebAssembly, against a fresh in-memory database per run.
//
// Fresh-per-run means a script that creates tables and inserts rows behaves
// the same every time, which is what someone learning SQL expects. It also
// means nothing persists, so there is no state to leak or corrupt.
const SQLJS_VERSION = '1.11.0'
const SQLJS_BASE = `https://cdn.jsdelivr.net/npm/sql.js@${SQLJS_VERSION}/dist/`

let sqlPromise = null

// sql-wasm.js is a UMD bundle, not an ES module. Dynamic import() of it
// resolves to an empty namespace — no default export, and no global either,
// because ESM evaluation does not run it as a classic script. It has to be
// loaded with a script tag, which is what sql.js's own browser docs do.
//
// esm.sh's ESM-wrapped build is not an alternative: its shim makes the bundle
// take sql.js's Node branch, which fails on fs.readFileSync.
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`)
    if (existing) {
      if (existing.dataset.loaded === 'true') return resolve()
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error(`failed to load ${src}`)))
      return
    }
    const el = document.createElement('script')
    el.src = src
    el.addEventListener('load', () => { el.dataset.loaded = 'true'; resolve() })
    el.addEventListener('error', () => reject(new Error(`failed to load ${src}`)))
    document.head.appendChild(el)
  })
}

function loadSql(onProgress) {
  if (!sqlPromise) {
    onProgress?.('Downloading the SQLite engine (first run only)…')
    sqlPromise = loadScript(`${SQLJS_BASE}sql-wasm.js`)
      .then(() => {
        if (typeof globalThis.initSqlJs !== 'function') {
          throw new Error('sql.js loaded but did not register initSqlJs')
        }
        // locateFile tells the bundle where its .wasm sibling lives; without
        // it the fetch is resolved against our own origin and 404s.
        return globalThis.initSqlJs({ locateFile: (f) => SQLJS_BASE + f })
      })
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

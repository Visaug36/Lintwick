// Placeholder — JavaScript execution lands in the next task (a disposable
// Worker, terminated after a hard timeout). This file exists only so the
// registry's dynamic import map in index.js resolves; a later commit
// replaces it with the real implementation.
export async function run() {
  throw new Error('JavaScript execution is not implemented yet')
}

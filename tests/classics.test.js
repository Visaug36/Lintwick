import { describe, it, expect } from 'vitest'
import { CLASSICS, classicsFor } from '../src/checkers/classics.js'
import { checkCode, LANGUAGES, REMOTE_LANGUAGES } from '../src/checkers/index.js'
import { explainDiagnostic } from '../src/lib/explain.js'

describe('classic mistakes', () => {
  it('has at least one classic for every language', () => {
    for (const { id } of LANGUAGES) expect(classicsFor(id).length).toBeGreaterThan(0)
  })

  it('gives every classic an id, title, lesson and code', () => {
    for (const list of Object.values(CLASSICS)) {
      for (const c of list) {
        expect(c.id && c.title && c.lesson && c.code).toBeTruthy()
      }
    }
  })

  // The in-browser checkers can be run here: each classic must really be
  // caught, and the first error should get plain-English help.
  const local = Object.entries(CLASSICS).filter(([lang]) => !REMOTE_LANGUAGES.includes(lang))
  for (const [lang, list] of local) {
    for (const c of list) {
      it(`${lang}: "${c.title}" is caught and explained`, async () => {
        const ds = await checkCode(c.code, lang)
        expect(ds.length).toBeGreaterThan(0)
        expect(explainDiagnostic(ds[0], lang)).not.toBeNull()
      })
    }
  }
})

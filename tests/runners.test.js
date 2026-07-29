import { describe, it, expect } from 'vitest'
import { RUNNABLE, isRunnable, runCode } from '../src/runners/index.js'

describe('runner registry', () => {
  it('marks the browser-executable languages runnable', () => {
    expect(isRunnable('javascript')).toBe(true)
    expect(isRunnable('typescript')).toBe(true)
    expect(isRunnable('python')).toBe(true)
    expect(isRunnable('sql')).toBe(true)
    expect(isRunnable('html')).toBe(true)
  })

  it('marks compiled and non-executable languages not runnable', () => {
    for (const l of ['cpp', 'java', 'ruby', 'json', 'yaml', 'css']) {
      expect(isRunnable(l)).toBe(false)
    }
  })

  it('exposes a reason for every non-runnable language', () => {
    expect(RUNNABLE.cpp.reason).toMatch(/server|browser/i)
    expect(RUNNABLE.json.reason).toMatch(/not executable|data/i)
  })

  it('rejects running a non-runnable language', async () => {
    await expect(runCode('cpp', 'int main(){}')).rejects.toThrow(/not runnable/i)
  })
})

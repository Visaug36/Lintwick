import { useEffect, useRef, useState, useCallback } from 'react'
import { dayTheme, nightTheme } from './editor/themes.js'
import { createEditor } from './editor/setup.js'
import { SAMPLES, detectLanguage, REMOTE_LANGUAGES } from './checkers/index.js'
import { useChecker } from './hooks/useChecker.js'
import { useRunner } from './hooks/useRunner.js'
import { RUNNABLE, isRunnable } from './runners/index.js'
import TopBar      from './components/TopBar.jsx'
import EditorPane  from './components/EditorPane.jsx'
import ResultsPane from './components/ResultsPane.jsx'
import Footer      from './components/Footer.jsx'
import WarmupScreen from './components/WarmupScreen.jsx'
import WarmupBanner from './components/WarmupBanner.jsx'
import { useBackendStatus } from './hooks/useBackendStatus.js'
import { startWarmup, IS_LOCAL_BACKEND } from './checkers/_backend.js'

// Persistence: remember language + theme across sessions. Keys namespaced;
// reads guarded so blocked-storage / SSR fall through to defaults.
const LS_LANG  = 'si:lang'
const LS_THEME = 'si:theme'
const safeRead  = (k, fb) => { try { return localStorage.getItem(k) ?? fb } catch { return fb } }
const safeWrite = (k, v)  => { try { localStorage.setItem(k, v) }       catch { /* ignored */ } }

// Decode a shared-URL hash if present. Hash format: #s=base64(json{l,c}).
// (Encoding side was removed when the Share button was retired, but
// existing shared links still resolve.)
function decodeHash(hash) {
  if (!hash?.startsWith('#s=')) return null
  try {
    const json = decodeURIComponent(escape(atob(hash.slice(3))))
    const { l, c } = JSON.parse(json)
    if (typeof l === 'string' && typeof c === 'string') return { language: l, code: c }
  } catch { /* corrupt hash */ }
  return null
}

export default function App() {
  // ── State ────────────────────────────────────────────────────────────────
  const [language, setLanguage] = useState(() => safeRead(LS_LANG, 'javascript'))
  const [isEmpty,  setIsEmpty]  = useState(true)
  // Day ("Study Cards") or night ("Night Shift"). A saved choice wins;
  // otherwise follow the device's own light/dark setting.
  const [isDark,   setIsDark]   = useState(() => {
    const saved = safeRead(LS_THEME, null)
    if (saved) return saved === 'dark'
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches } catch { return false }
  })

  const editorDomRef = useRef(null)
  const editorRef    = useRef(null)
  const codeRef      = useRef('')
  const languageRef  = useRef(language)

  const { diagnostics, isChecking, isSlow, run, debounce, reset } = useChecker()

  // Compiler-server warm-up: ping it the moment the page opens so it's awake
  // by the time someone checks Python/C++/Java/Ruby. See checkers/_backend.js.
  const backend = useBackendStatus()
  const [screenDismissed, setScreenDismissed] = useState(false)
  useEffect(() => { startWarmup() }, [])
  const showWarmupScreen =
    backend.status === 'waking' && !screenDismissed && !IS_LOCAL_BACKEND
  const [activeTab, setActiveTab] = useState('problems')
  const [stdin, setStdin]         = useState('')
  const { result: runResult, isRunning, progress: runProgress,
          execute, cancel, clear: clearRun } = useRunner()

  // ── Derived state ────────────────────────────────────────────────────────
  const errorCount  = diagnostics.length
  const hasErrors   = errorCount > 0
  const isClean     = !isEmpty && !hasErrors && !isChecking
  // Show the loading screen any time a check has been running >200ms.
  // Remote languages get richer copy explaining the cold start.
  const isRemoteLang = REMOTE_LANGUAGES.includes(language)
  const showLoading  = isSlow && !isEmpty

  // ── Sync diagnostics into the editor's lint gutter ──────────────────────
  useEffect(() => {
    editorRef.current?.pushDiagnostics(diagnostics)
  }, [diagnostics])

  // ── Editor onChange (fires on every keystroke) ──────────────────────────
  const handleCodeChange = useCallback((code) => {
    codeRef.current = code
    setIsEmpty(!code.trim())
    debounce(code, languageRef.current)
  }, [debounce])

  // ── Mount editor once + restore from URL hash if present ────────────────
  useEffect(() => {
    if (!editorDomRef.current) return
    editorDomRef.current.innerHTML = ''
    const ed = createEditor(editorDomRef.current, { onChange: handleCodeChange })
    editorRef.current = ed

    const shared = decodeHash(window.location.hash)
    const initialLang = shared?.language ?? language
    ed.setLanguage(initialLang)

    if (shared) {
      setLanguage(shared.language)
      languageRef.current = shared.language
      ed.setCode(shared.code)
      codeRef.current = shared.code
      setIsEmpty(!shared.code.trim())
      run(shared.code, shared.language)
    }

    return () => {
      ed.destroy()
      editorRef.current = null
    }
  }, []) // intentionally no deps — created once

  // ── Theme toggle ────────────────────────────────────────────────────────
  useEffect(() => {
    editorRef.current?.setTheme(isDark ? nightTheme : dayTheme)
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light')
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', isDark ? '#0D1117' : '#FBF8F3')
  }, [isDark])

  // Saved only when the user flips it, so an untouched app keeps following
  // the device's light/dark setting.
  const toggleTheme = useCallback(() => {
    setIsDark(d => {
      safeWrite(LS_THEME, d ? 'light' : 'dark')
      return !d
    })
  }, [])

  // ── Keyboard shortcut: Cmd/Ctrl+Enter forces a check now ────────────────
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        run(codeRef.current, languageRef.current)
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [run])

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleLanguageChange = useCallback((lang) => {
    setLanguage(lang)
    languageRef.current = lang
    safeWrite(LS_LANG, lang)
    clearRun()
    editorRef.current?.setLanguage(lang)
    run(codeRef.current, lang)
  }, [run, clearRun])

  // Execution is always an explicit act. Code can arrive from localStorage or
  // a shared hash, so nothing runs until the user asks for it.
  const handleRun = useCallback(() => {
    setActiveTab('output')
    execute(codeRef.current, languageRef.current, stdin)
  }, [execute, stdin])

  const handleClear = () => {
    editorRef.current?.setCode('')
    editorRef.current?.clearDiagnostics()
    reset()
    setIsEmpty(true)
    codeRef.current = ''
  }

  const handleUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      const text = ev.target.result
      const lang = detectLanguage(file.name, text)
      editorRef.current?.setCode(text)
      editorRef.current?.setLanguage(lang)
      setLanguage(lang)
      languageRef.current = lang
      safeWrite(LS_LANG, lang)
      codeRef.current = text
      setIsEmpty(!text.trim())
      run(text, lang)
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const handleSample = () => {
    const sample = SAMPLES[languageRef.current] ?? ''
    editorRef.current?.setCode(sample)
    codeRef.current = sample
    setIsEmpty(!sample.trim())
    run(sample, languageRef.current)
  }

  const handleJumpTo = useCallback(
    (line, col) => editorRef.current?.jumpTo(line, col),
    []
  )

  const handleRetry = useCallback(() => {
    // Bypass the cache by adding the timestamp to the cache key path —
    // simplest is to call run() which re-fetches. _remote.js's cache uses
    // (language, code) so a fresh run with the same input will hit the
    // cache. Better: clear cache via reset, then re-run.
    reset()
    run(codeRef.current, languageRef.current)
  }, [reset, run])

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="app">
      <TopBar
        language={language}
        onLanguageChange={handleLanguageChange}
        errorCount={errorCount}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onRun={handleRun}
        onStop={cancel}
        isRunning={isRunning}
      />

      <main className="workspace">
        <EditorPane
          editorRef={editorDomRef}
          onClear={handleClear}
          onUpload={handleUpload}
        />

        <div className="pane-divider" />

        <ResultsPane
          language={language}
          diagnostics={diagnostics}
          isEmpty={isEmpty}
          isClean={isClean}
          showLoading={showLoading}
          isRemote={isRemoteLang}
          backendStatus={backend.status}
          backendElapsed={backend.elapsed}
          onJumpTo={handleJumpTo}
          onSample={handleSample}
          onRetry={handleRetry}
          codeRef={codeRef}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          runResult={runResult}
          isRunning={isRunning}
          runProgress={runProgress}
          runReason={isRunnable(language) ? null : RUNNABLE[language]?.reason}
          needsStdin={RUNNABLE[language]?.stdin === true}
          stdin={stdin}
          onStdinChange={setStdin}
        />
      </main>

      <Footer />

      {!showWarmupScreen && (
        <WarmupBanner
          status={backend.status}
          elapsed={backend.elapsed}
          onRetry={() => startWarmup()}
        />
      )}
      {showWarmupScreen && (
        <WarmupScreen
          elapsed={backend.elapsed}
          onDismiss={() => setScreenDismissed(true)}
        />
      )}
    </div>
  )
}

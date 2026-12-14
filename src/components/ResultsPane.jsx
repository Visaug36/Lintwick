import { useState } from 'react'
import ErrorCard from './ErrorCard.jsx'
import OutputPane from './OutputPane.jsx'
import StatsPane from './StatsPane.jsx'
import { buildMarkdownReport, downloadText } from '../lib/exportReport.js'

export default function ResultsPane({
  language,
  diagnostics,
  isEmpty, isClean, showLoading, isRemote,
  backendStatus, backendElapsed,
  onJumpTo, onSample, onRetry, onApplyFix,
  beginner, lesson, onDismissLesson,
  stats, onResetStats,
  codeRef,
  activeTab, onTabChange,
  runResult, isRunning, runProgress, runReason,
  needsStdin, stdin, onStdinChange,
}) {
  const errorCount = diagnostics.length
  const langLabel  = language === 'cpp' ? 'C++' : language[0].toUpperCase() + language.slice(1)
  const [exportStatus, setExportStatus] = useState(null)

  const handleExport = async () => {
    const md = buildMarkdownReport({ language, code: codeRef.current, diagnostics })
    // Prefer clipboard for one-click paste; fall back to file download.
    try {
      await navigator.clipboard.writeText(md)
      setExportStatus('Copied to clipboard')
    } catch {
      downloadText(`syntax-inspector-${language}-${Date.now()}.md`, md)
      setExportStatus('Downloaded')
    }
    setTimeout(() => setExportStatus(null), 1800)
  }

  return (
    <div className="pane pane-results">
      <div className="pane-label">
        <div className="pane-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'problems'}
            className={`pane-tab ${activeTab === 'problems' ? 'is-active' : ''}`}
            onClick={() => onTabChange('problems')}
          >
            Problems{errorCount > 0 ? ` (${errorCount})` : ''}
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'output'}
            className={`pane-tab ${activeTab === 'output' ? 'is-active' : ''}`}
            onClick={() => onTabChange('output')}
          >
            Output
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'stats'}
            className={`pane-tab ${activeTab === 'stats' ? 'is-active' : ''}`}
            onClick={() => onTabChange('stats')}
          >
            My mistakes
          </button>
        </div>
        <span className="pane-label-rule" aria-hidden="true" />
        {activeTab === 'problems' && errorCount > 0 && (
          <button
            className="diag-export"
            onClick={handleExport}
            aria-label="Copy diagnostic report"
            title="Copy a markdown report of all errors"
          >
            {exportStatus ?? 'Copy report'}
          </button>
        )}
      </div>

      <div className="results-scroll" role="region" aria-live="polite" aria-atomic="false">
        {activeTab === 'problems' && lesson && (
          <div className="lesson-card" role="note">
            <div className="lesson-text">
              <span className="lesson-label">Classic mistake · {lesson.title}</span>
              <p>{lesson.lesson}</p>
            </div>
            <button className="warmup-banner-close" onClick={onDismissLesson} aria-label="Hide this lesson">×</button>
          </div>
        )}
        {activeTab === 'stats' ? (
          <StatsPane stats={stats} onReset={onResetStats} />
        ) : activeTab === 'output' ? (
          <OutputPane
            result={runResult}
            isRunning={isRunning}
            progress={runProgress}
            language={langLabel}
            reason={runReason}
            needsStdin={needsStdin}
            stdin={stdin}
            onStdinChange={onStdinChange}
          />
        ) : isEmpty ? (
          <EmptyState langLabel={langLabel} onSample={onSample} />
        ) : showLoading ? (
          <LoadingState
            langLabel={langLabel}
            isRemote={isRemote}
            isWaking={isRemote && (backendStatus === 'waking' || backendStatus === 'checking')}
            elapsed={backendElapsed}
          />
        ) : isClean ? (
          <CleanState langLabel={langLabel} />
        ) : (
          <ErrorList
            diagnostics={diagnostics}
            codeRef={codeRef}
            language={language}
            beginner={beginner}
            onJumpTo={onJumpTo}
            onRetry={onRetry}
            onApplyFix={onApplyFix}
          />
        )}
      </div>
    </div>
  )
}

function EmptyState({ langLabel, onSample }) {
  return (
    <div className="empty-state">
      <p className="empty-heading">Ready when you are.</p>
      <p className="empty-sub">
        Checking <strong>{langLabel}</strong>. Paste or type your code, upload a file, or
        load a broken sample. Every mistake shows up as a card here, as you type.
      </p>
      <div className="empty-actions">
        <button
          className="empty-cta"
          onClick={onSample}
          aria-label={`Load broken ${langLabel} sample`}
        >
          <span className="empty-cta-arrow" aria-hidden="true">→</span>
          Load broken {langLabel} sample
        </button>
      </div>
      <ul className="empty-tips" aria-label="Quick tips">
        <li><kbd>⌘</kbd>+<kbd>↵</kbd> forces an immediate check</li>
        <li>Drop a file onto the editor to detect its language automatically</li>
        <li>Click any error card to jump to that line</li>
      </ul>
    </div>
  )
}

function LoadingState({ langLabel, isRemote, isWaking, elapsed }) {
  return (
    <div className="loading-state" role="status">
      <div className="loading-pulse" aria-hidden="true">
        <span /><span /><span />
      </div>
      <p className="loading-heading">
        {isWaking
          ? 'Starting the compiler server…'
          : isRemote ? `Checking with the ${langLabel} compiler…` : `Checking ${langLabel}…`}
      </p>
      {isWaking ? (
        <p className="loading-sub">
          This can take up to a minute the first time ({elapsed}s so far). Your {langLabel} check
          will run as soon as it's ready.
        </p>
      ) : isRemote && (
        <p className="loading-sub">
          Real {langLabel} compiler, running on our server. This usually takes a second or two.
        </p>
      )}
    </div>
  )
}

function CleanState({ langLabel }) {
  return (
    <div className="clean-state">
      <span className="clean-icon" aria-hidden="true">✓</span>
      <p className="clean-heading">No syntax errors found</p>
      <p className="clean-sub">Your {langLabel} looks good.</p>
    </div>
  )
}

function ErrorList({ diagnostics, codeRef, language, beginner, onJumpTo, onRetry, onApplyFix }) {
  return (
    <div className="error-list">
      {diagnostics.map((d, i) => (
        <ErrorCard
          key={`${d.line}-${d.column}-${i}`}
          index={i}
          diagnostic={d}
          code={codeRef.current}
          language={language}
          beginner={beginner}
          onJumpTo={onJumpTo}
          onRetry={onRetry}
          onApplyFix={onApplyFix}
        />
      ))}
    </div>
  )
}

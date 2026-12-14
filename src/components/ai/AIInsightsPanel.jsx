import { useEffect, useMemo, useRef, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faRobot,
  faRotateRight,
  faSpinner,
  faTriangleExclamation,
  faCircleCheck,
  faClock,
  faPlug,
  faXmark,
  faChevronDown,
} from '@fortawesome/free-solid-svg-icons'
import { analyzeWithAI, testAIConnection } from '../../utils/aiService'
import AIInsightCard from './AIInsightCard'
import './AI.css'

export default function AIInsightsPanel({
  analysisType,
  title,
  subtitle = 'Powered by Google Gemini (Advisory Only)',
  kicker = 'PLATESYNC AI',
  primaryButtonLabel = 'Generate AI Insights',
  periodLabel = '',
  includeDemoData = false,
  hasSufficientData = true,
  insufficientDataMessage = 'Limited operational data is available for this selection. Insights may carry data-limitation notices.',
  buildContext,
  filters = {},
  dateRange = null,
  dataVersion = 0,
  showConnectionTest = false,
  dismissible = true,
  onResultChange = null,
}) {
  const [status, setStatus] = useState('idle') // 'idle' | 'loading' | 'success' | 'error'
  const [result, setResult] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [connStatus, setConnStatus] = useState(null) // null | { ok, model, message }
  const [testingConn, setTestingConn] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [generatedSignature, setGeneratedSignature] = useState('')

  const abortRef = useRef(null)
  const reqSeqRef = useRef(0)

  const currentSignature = useMemo(
    () => JSON.stringify({ analysisType, filters, dateRange, includeDemoData, dataVersion }),
    [analysisType, filters, dateRange, includeDemoData, dataVersion]
  )

  const isOutdated = Boolean(
    result && generatedSignature && generatedSignature !== currentSignature
  )

  useEffect(() => {
    if (onResultChange) {
      onResultChange(result ? { ...result, isOutdated } : null)
    }
  }, [result, isOutdated, onResultChange])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const runAnalysis = async (forceRefresh = false) => {
    if (status === 'loading') return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const mySeq = ++reqSeqRef.current
    const sigAtStart = currentSignature

    setIsCollapsed(false)
    setStatus('loading')
    setErrorMsg('')

    const context = buildContext ? buildContext() : {}
    const res = await analyzeWithAI(analysisType, context, {
      dateRange,
      includeDemoData,
      filters,
      forceRefresh,
      signal: controller.signal,
    })

    if (controller.signal.aborted || reqSeqRef.current !== mySeq) return

    if (res.ok) {
      setStatus('success')
      setResult(res)
      setGeneratedSignature(sigAtStart)
    } else {
      setStatus('error')
      setErrorMsg(res.error || 'Unable to generate AI insights right now.')
    }
  }

  const handleCancel = () => {
    reqSeqRef.current += 1
    abortRef.current?.abort()
    setStatus(result ? 'success' : 'idle')
  }

  const handleClosePanel = () => {
    // Dismiss without deleting cached/state results, altering filters, or cancelling shared requests
    if (status === 'loading') {
      reqSeqRef.current += 1
      setStatus(result ? 'success' : 'idle')
    }
    setIsCollapsed(true)
  }

  const handleReopenPanel = () => {
    setIsCollapsed(false)
  }

  const handleTestConnection = async () => {
    if (testingConn) return
    setTestingConn(true)
    const res = await testAIConnection()
    setTestingConn(false)
    if (res.ok) {
      setConnStatus({ ok: true, model: res.model, message: `Connected (${res.model})` })
    } else {
      setConnStatus({ ok: false, model: '', message: res.error || 'Connection failed' })
    }
  }

  const data = result?.data

  return (
    <section className={`ai-panel${isCollapsed ? ' collapsed' : ''}`} aria-label={title}>
      <div className="ai-panel-header">
        <div>
          <p className="ai-kicker">{kicker}</p>
          <h3 className="ai-title">
            <FontAwesomeIcon icon={faRobot} style={{ color: 'var(--accent)' }} />
            <span>{title}</span>
          </h3>
          <p className="ai-subtitle">{subtitle}</p>
        </div>

        <div className="ai-actions">
          {showConnectionTest && !isCollapsed && (
            <button
              type="button"
              className="ai-btn ai-btn-secondary"
              onClick={handleTestConnection}
              disabled={testingConn || status === 'loading'}
              title="Verify live /api/ai/analyze Gemini connection"
            >
              <FontAwesomeIcon icon={testingConn ? faSpinner : faPlug} spin={testingConn} />
              {testingConn ? 'Testing...' : 'Test Connection'}
            </button>
          )}

          {isCollapsed ? (
            <button
              type="button"
              className="ai-btn ai-btn-primary"
              onClick={result ? handleReopenPanel : () => runAnalysis(false)}
            >
              <FontAwesomeIcon icon={result ? faChevronDown : faRobot} />
              {result ? 'Show AI Insights' : primaryButtonLabel}
            </button>
          ) : status === 'loading' ? (
            <button type="button" className="ai-btn ai-btn-secondary" onClick={handleCancel}>
              <FontAwesomeIcon icon={faXmark} />
              Cancel
            </button>
          ) : (
            <>
              <button
                type="button"
                className="ai-btn ai-btn-primary"
                onClick={() => runAnalysis(false)}
              >
                <FontAwesomeIcon icon={faRobot} />
                {primaryButtonLabel}
              </button>
              {result && (
                <button
                  type="button"
                  className="ai-btn ai-btn-secondary"
                  onClick={() => runAnalysis(true)}
                  title="Bypass 30-minute cache and request fresh Gemini insights"
                >
                  <FontAwesomeIcon icon={faRotateRight} />
                  Refresh Insights
                </button>
              )}
            </>
          )}

          {dismissible && !isCollapsed && (
            <button
              type="button"
              className="ai-close-btn"
              onClick={handleClosePanel}
              title="Close AI Insights"
              aria-label="Close AI Insights"
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          )}
        </div>
      </div>

      {!isCollapsed && (
        <>
          <div className="ai-meta-bar">
            {periodLabel && (
              <span>
                <strong>Scope:</strong> {periodLabel}
              </span>
            )}
            <span className={`ai-pill${includeDemoData ? ' demo' : ''}`}>
              {includeDemoData ? 'Includes Demo Data' : 'Actual Records Only'}
            </span>
            {status === 'success' && result?.fromCache && (
              <span className="ai-pill cached">
                <FontAwesomeIcon icon={faClock} />
                Cached (30m TTL)
              </span>
            )}
            {isOutdated && (
              <span className="ai-pill demo" title="Underlying data or filters changed since this insight was generated">
                <FontAwesomeIcon icon={faTriangleExclamation} />
                Outdated — data changed
              </span>
            )}
            {status === 'success' && result?.model && (
              <span>
                <strong>Model:</strong> <code>{result.model}</code>
              </span>
            )}
            {status === 'success' && result?.generatedAt && (
              <span>
                <strong>Generated:</strong> {new Date(result.generatedAt).toLocaleString()}
              </span>
            )}
            {connStatus && (
              <span className={`ai-pill${connStatus.ok ? '' : ' error'}`}>
                <FontAwesomeIcon icon={connStatus.ok ? faCircleCheck : faTriangleExclamation} />
                {connStatus.message}
              </span>
            )}
          </div>

          {!hasSufficientData && (
            <div className="ai-list-box" style={{ marginBottom: 12 }}>
              <FontAwesomeIcon icon={faTriangleExclamation} style={{ color: '#d97706', marginRight: 6 }} />
              {insufficientDataMessage}
            </div>
          )}

          {status === 'loading' && (
            <div className="ai-empty">
              <FontAwesomeIcon icon={faSpinner} spin style={{ marginRight: 8, color: 'var(--accent)' }} />
              Analyzing sanitized PlateSync records with Google Gemini...
            </div>
          )}

          {status === 'error' && (
            <div className="ai-error-box" role="alert">
              <span>
                <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginRight: 7 }} />
                {errorMsg}
              </span>
              <button
                type="button"
                className="ai-btn ai-btn-secondary"
                onClick={() => runAnalysis(true)}
              >
                Retry
              </button>
            </div>
          )}

          {status === 'idle' && (
            <div className="ai-empty">
              Click <strong>{primaryButtonLabel}</strong> to generate advisory insights from the current view.
              No deterministic calculations or stored records are modified.
            </div>
          )}

          {status === 'success' && data && (
            <div>
              <div className="ai-summary-box">
                <strong>Executive Summary:</strong> {data.summary}
              </div>

              {data.keyFindings?.length > 0 && (
                <>
                  <p className="ai-section-label">Key Findings ({data.keyFindings.length})</p>
                  <div className="ai-cards-grid">
                    {data.keyFindings.map((item, idx) => (
                      <AIInsightCard key={`finding-${idx}`} item={item} kind="finding" />
                    ))}
                  </div>
                </>
              )}

              {data.recommendations?.length > 0 && (
                <>
                  <p className="ai-section-label">Advisory Recommendations ({data.recommendations.length})</p>
                  <div className="ai-cards-grid">
                    {data.recommendations.map((item, idx) => (
                      <AIInsightCard key={`rec-${idx}`} item={item} kind="recommendation" />
                    ))}
                  </div>
                </>
              )}

              {(data.warnings?.length > 0 || data.dataLimitations?.length > 0) && (
                <div className="ai-cards-grid" style={{ marginTop: 14 }}>
                  {data.warnings?.length > 0 && (
                    <div className="ai-list-box">
                      <strong>Operational Warnings</strong>
                      <ul>
                        {data.warnings.map((w, idx) => (
                          <li key={`warn-${idx}`}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {data.dataLimitations?.length > 0 && (
                    <div className="ai-list-box">
                      <strong>Data Limitations</strong>
                      <ul>
                        {data.dataLimitations.map((lim, idx) => (
                          <li key={`lim-${idx}`}>{lim}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}

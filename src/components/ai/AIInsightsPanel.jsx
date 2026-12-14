import { useEffect, useRef, useState } from 'react'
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
  showConnectionTest = false,
}) {
  const [status, setStatus] = useState('idle') // 'idle' | 'loading' | 'success' | 'error'
  const [result, setResult] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [connStatus, setConnStatus] = useState(null) // null | { ok, model, message }
  const [testingConn, setTestingConn] = useState(false)
  const abortRef = useRef(null)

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

    if (controller.signal.aborted) return

    if (res.ok) {
      setStatus('success')
      setResult(res)
    } else {
      setStatus('error')
      setErrorMsg(res.error || 'Unable to generate AI insights right now.')
    }
  }

  const handleCancel = () => {
    abortRef.current?.abort()
    setStatus(result ? 'success' : 'idle')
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
    <section className="ai-panel" aria-label={title}>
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
          {showConnectionTest && (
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

          {status === 'loading' ? (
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
        </div>
      </div>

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
    </section>
  )
}

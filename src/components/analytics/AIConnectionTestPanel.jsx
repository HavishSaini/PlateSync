import { useEffect, useRef, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faRobot,
  faCircleCheck,
  faTriangleExclamation,
  faSpinner,
} from '@fortawesome/free-solid-svg-icons'
import { testAIConnection } from '../../utils/aiService'

export default function AIConnectionTestPanel() {
  const [status, setStatus] = useState('idle') // 'idle' | 'loading' | 'connected' | 'error'
  const [result, setResult] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const abortRef = useRef(null)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const handleTest = async () => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setStatus('loading')
    setErrorMsg('')
    setResult(null)

    const res = await testAIConnection({ signal: controller.signal })
    if (controller.signal.aborted) return

    if (res.ok) {
      setStatus('connected')
      setResult(res)
    } else {
      setStatus('error')
      setErrorMsg(res.error || 'Unable to verify Gemini AI connection.')
    }
  }

  return (
    <section className="analytics-card" aria-label="AI Connection Test">
      <div className="analytics-card-header">
        <div>
          <p className="section-label">AI FOUNDATION · PHASE 1</p>
          <h3>
            <FontAwesomeIcon icon={faRobot} style={{ marginRight: 8, color: 'var(--accent)' }} />
            Gemini AI Connection Check
          </h3>
          <p>
            Verifies the server-side <code>/api/ai/analyze</code> endpoint with a minimal fixed payload.
            Requires <code>GEMINI_API_KEY</code> configured via Vercel or <code>npx vercel dev</code>.
          </p>
        </div>

        <button
          type="button"
          className="analytics-range-btn active"
          onClick={handleTest}
          disabled={status === 'loading'}
        >
          {status === 'loading' ? (
            <>
              <FontAwesomeIcon icon={faSpinner} spin style={{ marginRight: 6 }} />
              Testing...
            </>
          ) : (
            'Test AI Connection'
          )}
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'center',
          fontSize: 13,
          color: 'var(--text-secondary)',
        }}
      >
        <span>
          <strong>Status:</strong>{' '}
          {status === 'idle' && <span className="source-pill demo">Not Tested</span>}
          {status === 'loading' && <span className="source-pill demo">Checking Server Endpoint...</span>}
          {status === 'connected' && (
            <span className="source-pill admin">
              <FontAwesomeIcon icon={faCircleCheck} style={{ marginRight: 5 }} />
              Connected
            </span>
          )}
          {status === 'error' && (
            <span className="source-pill" style={{ background: 'rgba(220,38,38,0.12)', color: '#dc2626' }}>
              <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginRight: 5 }} />
              Unavailable
            </span>
          )}
        </span>

        <span>
          <strong>Model:</strong>{' '}
          <code>{result?.model || 'Configured server-side (GEMINI_MODEL)'}</code>
        </span>

        {result?.generatedAt && (
          <span>
            <strong>Verified At:</strong> {new Date(result.generatedAt).toLocaleString()}
          </span>
        )}
      </div>

      {status === 'connected' && result?.data?.summary && (
        <div className="assumptions-box" style={{ marginTop: 12, borderStyle: 'solid' }}>
          <strong>Gemini Response Summary:</strong> {result.data.summary}
        </div>
      )}

      {status === 'error' && errorMsg && (
        <div
          className="assumptions-box"
          role="alert"
          style={{
            marginTop: 12,
            borderColor: 'rgba(220, 38, 38, 0.35)',
            color: '#dc2626',
          }}
        >
          <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginRight: 6 }} />
          {errorMsg}
        </div>
      )}
    </section>
  )
}

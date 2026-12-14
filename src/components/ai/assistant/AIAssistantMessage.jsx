import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCopy, faCheck, faRotateRight } from '@fortawesome/free-solid-svg-icons'

export default function AIAssistantMessage({ message, onFollowUp, onRetry }) {
  const [copied, setCopied] = useState(false)
  const isUser = message.role === 'user'
  const st = message.structured

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className={`aia-msg ${isUser ? 'user' : 'assistant'}${message.isError ? ' error' : ''}`}>
      {/* Plain-text safe rendering (line breaks preserved, never executes HTML/JS) */}
      <div style={{ whiteSpace: 'pre-wrap' }}>{message.text}</div>

      {!isUser && st && (
        <>
          {Array.isArray(st.evidence) && st.evidence.length > 0 && (
            <div className="aia-subblock">
              <strong>Supporting Evidence</strong>
              <ul>
                {st.evidence.map((ev, idx) => (
                  <li key={idx}>{ev}</li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(st.keyFindings) && st.keyFindings.length > 0 && (
            <div className="aia-subblock">
              <strong>Key Findings</strong>
              <ul>
                {st.keyFindings.map((f, idx) => (
                  <li key={idx}>
                    {f.title}: {f.description} ({f.metricEvidence})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(st.recommendations) && st.recommendations.length > 0 && (
            <div className="aia-subblock">
              <strong>Advisory Recommendations</strong>
              <ul>
                {st.recommendations.map((r, idx) => (
                  <li key={idx}>
                    [{r.priority}] {r.title}: {r.suggestedAction}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(st.dataLimitations) && st.dataLimitations.length > 0 && (
            <div className="aia-subblock">
              <strong>Data Limitations</strong>
              <ul>
                {st.dataLimitations.map((lim, idx) => (
                  <li key={idx}>{lim}</li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(st.suggestedFollowUps) && st.suggestedFollowUps.length > 0 && onFollowUp && (
            <div className="aia-suggestions">
              {st.suggestedFollowUps.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="aia-chip"
                  onClick={() => onFollowUp(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="aia-msg-meta">
        <span>
          {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          {message.model ? ` · ${message.model}` : ''}
        </span>
        {!isUser && (
          <div style={{ display: 'flex', gap: 6 }}>
            {message.isError && onRetry && (
              <button type="button" className="aia-mini-btn" onClick={onRetry}>
                <FontAwesomeIcon icon={faRotateRight} />
                Retry
              </button>
            )}
            <button type="button" className="aia-mini-btn" onClick={handleCopy}>
              <FontAwesomeIcon icon={copied ? faCheck : faCopy} />
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

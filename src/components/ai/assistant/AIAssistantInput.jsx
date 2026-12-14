import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPaperPlane, faStop } from '@fortawesome/free-solid-svg-icons'

export default function AIAssistantInput({
  value,
  onChange,
  onSend,
  onStop,
  loading = false,
  maxLength = 500,
}) {
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (!loading && value.trim()) {
        onSend()
      }
    }
  }

  return (
    <div className="aia-input-area">
      <div className="aia-input-row">
        <textarea
          className="aia-textarea"
          value={value}
          onChange={e => onChange(e.target.value.slice(0, maxLength))}
          onKeyDown={handleKeyDown}
          placeholder="Ask about demand, restocking, waste, feedback, or Beyond the Plate..."
          aria-label="Ask PlateSync AI"
          disabled={loading}
          rows={1}
        />

        {loading ? (
          <button
            type="button"
            className="ai-btn ai-btn-secondary"
            onClick={onStop}
            aria-label="Stop generation"
            title="Cancel AI request"
          >
            <FontAwesomeIcon icon={faStop} />
            Stop
          </button>
        ) : (
          <button
            type="button"
            className="ai-btn ai-btn-primary"
            onClick={onSend}
            disabled={!value.trim()}
            aria-label="Send question"
          >
            <FontAwesomeIcon icon={faPaperPlane} />
            Send
          </button>
        )}
      </div>

      <div className="aia-disclaimer">
        <span>Advisory only · Read-only (Shift+Enter for new line)</span>
        <span>{value.length}/{maxLength}</span>
      </div>
    </div>
  )
}

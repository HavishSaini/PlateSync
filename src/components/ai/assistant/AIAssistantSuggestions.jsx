export default function AIAssistantSuggestions({ questions = [], onSelect, disabled = false }) {
  if (!Array.isArray(questions) || questions.length === 0) return null

  return (
    <div className="aia-suggestions" aria-label="Suggested questions">
      {questions.map((q, idx) => (
        <button
          key={idx}
          type="button"
          className="aia-chip"
          onClick={() => onSelect(q)}
          disabled={disabled}
        >
          {q}
        </button>
      ))}
    </div>
  )
}

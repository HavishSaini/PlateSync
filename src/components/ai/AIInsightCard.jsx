import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faLightbulb, faMagnifyingGlassChart } from '@fortawesome/free-solid-svg-icons'

export default function AIInsightCard({ item, kind = 'finding' }) {
  const priority = ['high', 'medium', 'low'].includes(item?.priority) ? item.priority : 'medium'
  const icon = kind === 'recommendation' ? faLightbulb : faMagnifyingGlassChart

  return (
    <article className="ai-card">
      <div className="ai-card-head">
        <h5 className="ai-card-title">
          <FontAwesomeIcon icon={icon} style={{ color: 'var(--accent)', fontSize: 13 }} />
          <span>{item?.title || 'Insight'}</span>
        </h5>
        <span className={`ai-priority ${priority}`}>{priority}</span>
      </div>

      {item?.description && <p className="ai-card-desc">{item.description}</p>}

      <div className="ai-card-meta">
        {item?.metricEvidence && (
          <div>
            <strong>Evidence:</strong> {item.metricEvidence}
          </div>
        )}
        {item?.suggestedAction && (
          <div>
            <strong>Suggested Action:</strong> {item.suggestedAction}
          </div>
        )}
      </div>
    </article>
  )
}

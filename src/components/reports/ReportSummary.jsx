import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faTriangleExclamation,
  faCircleInfo,
} from '@fortawesome/free-solid-svg-icons'

export default function ReportSummary({ report }) {
  if (!report) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Demo / Source Transparency Banner */}
      <div className={`rep-notice ${report.includeDemoData || report.hasDemoRecords ? 'demo' : 'info'}`}>
        <FontAwesomeIcon
          icon={report.includeDemoData || report.hasDemoRecords ? faTriangleExclamation : faCircleInfo}
          style={{ marginTop: 2 }}
        />
        <span>{report.demoNotice}</span>
      </div>

      {/* Summary KPI Cards */}
      {Array.isArray(report.summaryCards) && report.summaryCards.length > 0 && (
        <div className="rep-kpi-grid">
          {report.summaryCards.map((card, idx) => (
            <div key={idx} className="rep-kpi-card">
              <small>{card.label}</small>
              <strong>{card.value}</strong>
              <span>{card.detail}</span>
            </div>
          ))}
        </div>
      )}

      {/* Data Limitations & Calculation Assumptions */}
      {Array.isArray(report.limitations) && report.limitations.length > 0 && (
        <div className="rep-limitations-box">
          <strong>Data Limitations &amp; Calculation Notes</strong>
          <ul>
            {report.limitations.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

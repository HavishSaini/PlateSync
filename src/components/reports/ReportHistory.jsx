import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faRotateRight,
  faTrash,
  faClockRotateLeft,
  faTriangleExclamation,
  faXmark,
  faCircleInfo,
} from '@fortawesome/free-solid-svg-icons'

export default function ReportHistory({
  history = [],
  onRegenerate,
  onClearHistory,
}) {
  const [confirmClear, setConfirmClear] = useState(false)

  return (
    <div className="rep-card">
      <div className="rep-card-header">
        <div>
          <h3>Recently Generated Reports</h3>
          <p>
            Lightweight metadata stored in localStorage (<code>plateSyncReportHistory</code>). No binary PDFs or operational records are duplicated here.
          </p>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            className="rep-btn rep-btn-secondary"
            onClick={() => setConfirmClear(true)}
          >
            <FontAwesomeIcon icon={faTrash} />
            Clear History
          </button>
        )}
      </div>

      <div className="rep-notice info" style={{ marginBottom: 16 }}>
        <FontAwesomeIcon icon={faCircleInfo} style={{ marginTop: 2 }} />
        <span>
          Regenerating a report re-applies its saved filters and export format against{' '}
          <strong>current available data</strong>, so counts may differ from the original download if records changed since then.
        </span>
      </div>

      {history.length === 0 ? (
        <div className="rep-empty">
          <FontAwesomeIcon icon={faClockRotateLeft} style={{ fontSize: 24, marginBottom: 8, color: 'var(--accent)' }} />
          <div>No reports have been generated yet. Download a PDF or CSV report to log it here.</div>
        </div>
      ) : (
        <div className="rep-table-wrap">
          <table className="rep-table">
            <thead>
              <tr>
                <th>Report ID</th>
                <th>Report &amp; Filename</th>
                <th>Format</th>
                <th>Date Range</th>
                <th>Records</th>
                <th>Demo Data</th>
                <th>Generated At</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {history.map(entry => (
                <tr key={entry.id}>
                  <td>
                    <strong>{entry.id}</strong>
                  </td>
                  <td>
                    <strong style={{ color: 'var(--text-primary)', display: 'block' }}>
                      {entry.reportTitle}
                    </strong>
                    <span style={{ fontSize: 11.5 }}>{entry.filename}</span>
                  </td>
                  <td>
                    <span className={`rep-badge ${entry.exportFormat === 'PDF' ? 'pdf' : 'csv'}`}>
                      {entry.exportFormat}
                    </span>
                  </td>
                  <td>{entry.dateRangeLabel}</td>
                  <td>{entry.recordCount}</td>
                  <td>{entry.includeDemoData ? 'Included' : 'Excluded'}</td>
                  <td>{new Date(entry.generatedAt).toLocaleString()}</td>
                  <td>
                    <button
                      type="button"
                      className="rep-btn rep-btn-secondary"
                      onClick={() => onRegenerate(entry)}
                    >
                      <FontAwesomeIcon icon={faRotateRight} />
                      Regenerate
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {confirmClear && (
        <div className="rep-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="clear-hist-title">
          <div className="rep-modal">
            <div className="rep-modal-header">
              <h3 id="clear-hist-title">Clear Report History</h3>
              <button
                type="button"
                style={{ border: 0, background: 'transparent', color: 'var(--text-secondary)', fontSize: 18 }}
                onClick={() => setConfirmClear(false)}
                aria-label="Close modal"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <div className="rep-modal-body">
              <div className="rep-notice demo">
                <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginTop: 2 }} />
                <span>
                  This clears only your report generation history log. Bookings, attendance, waste records, inventory, and issues will not be affected.
                </span>
              </div>
              <div className="rep-modal-footer">
                <button
                  type="button"
                  className="rep-btn rep-btn-secondary"
                  onClick={() => setConfirmClear(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="rep-btn rep-btn-danger"
                  onClick={() => {
                    onClearHistory()
                    setConfirmClear(false)
                  }}
                >
                  <FontAwesomeIcon icon={faTrash} />
                  Confirm Clear
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

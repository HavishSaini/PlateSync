import { useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faChevronLeft,
  faChevronRight,
  faFileCsv,
  faTable,
} from '@fortawesome/free-solid-svg-icons'
import ReportSummary from './ReportSummary'

const PAGE_SIZE = 15

function PaginatedTable({ columns, rows }) {
  const [pagination, setPagination] = useState({ rowsRef: rows, page: 1 })
  const page = pagination.rowsRef === rows ? pagination.page : 1
  const setPage = (updater) => {
    setPagination(prev => {
      const current = prev.rowsRef === rows ? prev.page : 1
      const next = typeof updater === 'function' ? updater(current) : updater
      return { rowsRef: rows, page: next }
    })
  }

  if (!rows || rows.length === 0) {
    return (
      <div className="rep-empty">
        No records available for the selected filters.
      </div>
    )
  }

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const startIdx = (safePage - 1) * PAGE_SIZE
  const visibleRows = rows.slice(startIdx, startIdx + PAGE_SIZE)

  return (
    <div>
      <div className="rep-table-wrap">
        <table className="rep-table">
          <thead>
            <tr>
              {columns.map(col => (
                <th key={col.key} className={col.align === 'right' ? 'num' : ''}>
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, idx) => (
              <tr key={startIdx + idx}>
                {columns.map(col => (
                  <td key={col.key} className={col.align === 'right' ? 'num' : ''}>
                    {row?.[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.length > PAGE_SIZE && (
        <div className="rep-pagination">
          <span>
            Showing <strong>{startIdx + 1}</strong>–
            <strong>{Math.min(startIdx + PAGE_SIZE, rows.length)}</strong> of{' '}
            <strong>{rows.length}</strong> records (all matching records are included in downloads)
          </span>
          <div className="rep-pagination-btns">
            <button
              type="button"
              className="rep-btn rep-btn-secondary"
              disabled={safePage <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
            >
              <FontAwesomeIcon icon={faChevronLeft} />
              Prev
            </button>
            <span>
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              className="rep-btn rep-btn-secondary"
              disabled={safePage >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            >
              Next
              <FontAwesomeIcon icon={faChevronRight} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function ReportPreview({
  report,
  chartRef,
  pdfOptions,
  exportFormat,
  onDownloadSectionCsv,
}) {
  if (!report) return null

  const showSummary = exportFormat === 'CSV' || pdfOptions.includeSummary
  const showDetails = exportFormat === 'CSV' || pdfOptions.includeDetails
  const showChart =
    Boolean(report.chartData) &&
    (exportFormat === 'CSV' || pdfOptions.includeCharts)

  const activeFilters = []
  if (report.appliedFilters?.mealFilter && report.appliedFilters.mealFilter !== 'All') {
    activeFilters.push(`Meal: ${report.appliedFilters.mealFilter}`)
  }
  if (report.appliedFilters?.categoryFilter && report.appliedFilters.categoryFilter !== 'All') {
    activeFilters.push(`Category: ${report.appliedFilters.categoryFilter}`)
  }
  if (report.appliedFilters?.stockStatusFilter && report.appliedFilters.stockStatusFilter !== 'All') {
    activeFilters.push(`Stock: ${report.appliedFilters.stockStatusFilter}`)
  }
  if (report.appliedFilters?.transactionTypeFilter && report.appliedFilters.transactionTypeFilter !== 'All') {
    activeFilters.push(`Type: ${report.appliedFilters.transactionTypeFilter}`)
  }
  if (report.appliedFilters?.issueStatusFilter && report.appliedFilters.issueStatusFilter !== 'All') {
    activeFilters.push(`Status: ${report.appliedFilters.issueStatusFilter}`)
  }
  if (report.appliedFilters?.issuePriorityFilter && report.appliedFilters.issuePriorityFilter !== 'All') {
    activeFilters.push(`Priority: ${report.appliedFilters.issuePriorityFilter}`)
  }

  return (
    <div className="rep-card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="rep-card-header" style={{ marginBottom: 0 }}>
        <div>
          <p className="section-label" style={{ marginBottom: 4 }}>2. REPORT PREVIEW</p>
          <h3>{report.title}</h3>
          <p>
            Period: <strong>{report.dateBounds?.label}</strong> ·{' '}
            <strong>{report.recordCount}</strong> matching record{report.recordCount === 1 ? '' : 's'}
            {activeFilters.length > 0 ? ` · ${activeFilters.join(' · ')}` : ''}
          </p>
        </div>
        <span className="rep-badge">
          <FontAwesomeIcon icon={faTable} />
          {report.isSnapshot ? 'Current Snapshot' : 'Filtered Dataset'}
        </span>
      </div>

      {showSummary && <ReportSummary report={report} />}

      {showChart && (
        <div ref={chartRef} className="rep-chart-surface">
          <h4>{report.chartData.title}</h4>
          <div className="rep-chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.chartData.data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2ebe4" />
                <XAxis dataKey={report.chartData.xKey} stroke="#68766E" fontSize={12} />
                <YAxis stroke="#68766E" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2ebe4',
                    borderRadius: '8px',
                    color: '#15352B',
                    fontSize: '12px',
                  }}
                />
                <Legend />
                {report.chartData.series.map(s => (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.label}
                    fill={s.color}
                    radius={[5, 5, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {showDetails && (
        report.reportType === 'comprehensive' && Array.isArray(report.sections) ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {report.sections.map(sec => (
              <div
                key={sec.id}
                style={{
                  borderTop: '1px solid var(--border)',
                  paddingTop: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div className="rep-card-header" style={{ marginBottom: 0 }}>
                  <div>
                    <h3 style={{ fontSize: 16 }}>{sec.title}</h3>
                    <p>
                      {sec.subtitle} ({sec.recordCount} record{sec.recordCount === 1 ? '' : 's'})
                    </p>
                  </div>
                  <button
                    type="button"
                    className="rep-btn rep-btn-secondary"
                    onClick={() => onDownloadSectionCsv?.(sec)}
                    disabled={sec.rows.length === 0}
                  >
                    <FontAwesomeIcon icon={faFileCsv} />
                    Export Section CSV
                  </button>
                </div>

                {showSummary && (
                  <div className="rep-kpi-grid">
                    {sec.summaryCards.map((c, idx) => (
                      <div key={idx} className="rep-kpi-card">
                        <small>{c.label}</small>
                        <strong>{c.value}</strong>
                        <span>{c.detail}</span>
                      </div>
                    ))}
                  </div>
                )}

                <PaginatedTable columns={sec.columns} rows={sec.rows} />
              </div>
            ))}
          </div>
        ) : (
          <PaginatedTable columns={report.columns} rows={report.rows} />
        )
      )}
    </div>
  )
}

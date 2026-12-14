import { useMemo, useRef, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faDownload,
  faFilePdf,
  faFileCsv,
  faClockRotateLeft,
  faFileLines,
  faSpinner,
  faLock,
} from '@fortawesome/free-solid-svg-icons'
import {
  generateReportData,
  validateCustomDateRange,
} from '../../utils/reportData'
import { exportReportToPdf } from '../../utils/pdfExport'
import { buildReportFilename, downloadCsv } from '../../utils/csvExport'
import {
  addReportHistoryEntry,
  clearReportHistory,
  getReportHistory,
} from '../../utils/reportHistoryStorage'
import { toLocalDateStr } from '../../utils/analyticsStorage'
import { useToast } from '../../context/ToastContext'
import ReportFilters from './ReportFilters'
import ReportPreview from './ReportPreview'
import ReportHistory from './ReportHistory'
import AIReportSummary from '../ai/AIReportSummary'
import './ReportsDashboard.css'

export default function ReportsDashboard({ user }) {
  const { addToast } = useToast()
  const chartRef = useRef(null)

  const todayStr = toLocalDateStr(new Date())
  const sevenDaysAgo = (() => {
    const d = new Date()
    d.setDate(d.getDate() - 6)
    return toLocalDateStr(d)
  })()

  const [subTab, setSubTab] = useState('generate')
  const [exportFormat, setExportFormat] = useState('PDF')
  const [exporting, setExporting] = useState(false)
  const [history, setHistory] = useState(() => getReportHistory())

  const [config, setConfig] = useState({
    reportType: 'attendance',
    rangeKey: '7d',
    customStart: sevenDaysAgo,
    customEnd: todayStr,
    mealFilter: 'All',
    categoryFilter: 'All',
    stockStatusFilter: 'All',
    transactionTypeFilter: 'All',
    transactionSourceFilter: 'All',
    issueStatusFilter: 'All',
    issuePriorityFilter: 'All',
    partnerFilter: 'All',
    partnerCategoryFilter: 'All',
    donationStatusFilter: 'All',
    includeDemoData: false,
  })

  const [pdfOptions, setPdfOptions] = useState({
    includeSummary: true,
    includeDetails: true,
    includeCharts: true,
  })
  const [includeAiSummary, setIncludeAiSummary] = useState(false)
  const [aiSummary, setAiSummary] = useState(null)

  const dateValidation = useMemo(
    () => validateCustomDateRange(config.rangeKey, config.customStart, config.customEnd),
    [config.rangeKey, config.customStart, config.customEnd]
  )

  const report = useMemo(() => {
    if (!dateValidation.valid) return null
    return generateReportData(config)
  }, [config, dateValidation.valid])

  // Admin-only guard
  if (user?.role !== 'admin') {
    return (
      <div className="rep-card">
        <div className="rep-empty">
          <FontAwesomeIcon icon={faLock} style={{ fontSize: 24, marginBottom: 8, color: '#dc2626' }} />
          <div>Administrator access is required to view and download PlateSync reports.</div>
        </div>
      </div>
    )
  }

  const runDownload = async (targetReport, targetFormat, targetPdfOpts, targetConfig) => {
    if (exporting) return
    if (!dateValidation.valid || !targetReport) {
      addToast({ message: dateValidation.error || 'Invalid report configuration.', type: 'error' })
      return
    }

    if (
      targetFormat === 'PDF' &&
      !targetPdfOpts.includeSummary &&
      !targetPdfOpts.includeDetails &&
      !targetPdfOpts.includeCharts
    ) {
      addToast({
        message: 'Select at least one PDF section (Summary, Details, or Charts).',
        type: 'warning',
      })
      return
    }

    setExporting(true)
    try {
      let filename = ''
      if (targetFormat === 'PDF') {
        const validAiSummary =
          includeAiSummary && aiSummary?.data && !aiSummary?.isOutdated ? aiSummary : null
        const res = await exportReportToPdf({
          report: targetReport,
          options: {
            ...targetPdfOpts,
            includeAiSummary: Boolean(validAiSummary),
            aiSummary: validAiSummary,
          },
          chartElement: targetPdfOpts.includeCharts ? chartRef.current : null,
        })
        filename = res.filename
      } else if (targetReport.reportType === 'comprehensive') {
        // Export each non-empty section cleanly as its own labelled CSV
        const nonEmpty = (targetReport.sections || []).filter(s => s.rows.length > 0)
        if (nonEmpty.length === 0) {
          addToast({ message: 'No records available to export as CSV.', type: 'warning' })
          setExporting(false)
          return
        }
        const dateStr = targetReport.dateBounds?.endDate || todayStr
        nonEmpty.forEach(sec => {
          const secFile = buildReportFilename({
            reportTitle: `Comprehensive_${sec.id}`,
            dateStr,
            extension: 'csv',
          })
          downloadCsv({ columns: sec.columns, rows: sec.rows, filename: secFile })
        })
        filename = `PlateSync_Comprehensive_Sections_${dateStr}.csv (${nonEmpty.length} files)`
      } else {
        if (!targetReport.rows || targetReport.rows.length === 0) {
          addToast({ message: 'No records available for the selected filters.', type: 'warning' })
          setExporting(false)
          return
        }
        const dateStr = targetReport.dateBounds?.endDate || todayStr
        filename = buildReportFilename({
          reportTitle: targetReport.title,
          dateStr,
          extension: 'csv',
        })
        downloadCsv({
          columns: targetReport.columns,
          rows: targetReport.rows,
          filename,
        })
      }

      addReportHistoryEntry({
        reportType: targetReport.reportType,
        reportTitle: targetReport.title,
        exportFormat: targetFormat,
        dateRangeLabel: targetReport.dateBounds?.label || '',
        rangeKey: targetConfig.rangeKey,
        customStart: targetConfig.customStart,
        customEnd: targetConfig.customEnd,
        filters: targetReport.appliedFilters,
        recordCount: targetReport.recordCount,
        filename,
        includeDemoData: targetReport.includeDemoData,
        options: targetPdfOpts,
      })

      setHistory(getReportHistory())
      addToast({
        message: `Downloaded ${targetFormat} report: ${filename}`,
        type: 'success',
      })
    } catch {
      addToast({
        message: `Failed to generate ${targetFormat} report. Please try again.`,
        type: 'error',
      })
    } finally {
      setExporting(false)
    }
  }

  const handleDownloadSectionCsv = (section) => {
    if (!section || section.rows.length === 0) return
    const dateStr = report?.dateBounds?.endDate || todayStr
    const filename = buildReportFilename({
      reportTitle: section.title.replace(/^\d+\.\s*/, ''),
      dateStr,
      extension: 'csv',
    })
    downloadCsv({ columns: section.columns, rows: section.rows, filename })
    addToast({ message: `Downloaded section CSV: ${filename}`, type: 'success' })
  }

  const handleRegenerate = (entry) => {
    const nextConfig = {
      reportType: entry.reportType || 'attendance',
      rangeKey: entry.rangeKey || '7d',
      customStart: entry.customStart || sevenDaysAgo,
      customEnd: entry.customEnd || todayStr,
      mealFilter: entry.filters?.mealFilter || 'All',
      categoryFilter: entry.filters?.categoryFilter || 'All',
      stockStatusFilter: entry.filters?.stockStatusFilter || 'All',
      transactionTypeFilter: entry.filters?.transactionTypeFilter || 'All',
      transactionSourceFilter: entry.filters?.transactionSourceFilter || 'All',
      issueStatusFilter: entry.filters?.issueStatusFilter || 'All',
      issuePriorityFilter: entry.filters?.issuePriorityFilter || 'All',
      includeDemoData: Boolean(entry.includeDemoData),
    }
    const nextFormat = entry.exportFormat === 'CSV' ? 'CSV' : 'PDF'
    const nextPdfOpts = entry.options?.includeSummary !== undefined ? entry.options : pdfOptions

    setConfig(nextConfig)
    setExportFormat(nextFormat)
    setPdfOptions(nextPdfOpts)
    setSubTab('generate')

    const freshReport = generateReportData(nextConfig)
    runDownload(freshReport, nextFormat, nextPdfOpts, nextConfig)
  }

  const handleClearHistory = () => {
    clearReportHistory()
    setHistory([])
    addToast({ message: 'Report generation history cleared.', type: 'info' })
  }

  return (
    <div className="rep-section">
      {/* Header Toolbar */}
      <div className="rep-toolbar">
        <div className="rep-toolbar-left">
          <p className="section-label">MESS ADMIN · REPORTS CENTER</p>
          <h2>Downloadable Operational Reports</h2>
          <p>
            Preview and export verified PDF and CSV reports directly from browser storage
            {user?.hostel ? ` · ${user.hostel}` : ''}.
          </p>
        </div>

        <div className="rep-toolbar-actions">
          <button
            type="button"
            className="rep-btn rep-btn-primary"
            disabled={exporting || !dateValidation.valid || !report}
            onClick={() => runDownload(report, exportFormat, pdfOptions, config)}
          >
            <FontAwesomeIcon
              icon={exporting ? faSpinner : exportFormat === 'PDF' ? faFilePdf : faFileCsv}
              spin={exporting}
            />
            {exporting
              ? 'Generating...'
              : exportFormat === 'PDF'
              ? 'Download PDF Report'
              : report?.reportType === 'comprehensive'
              ? 'Download Section CSVs'
              : 'Download CSV Report'}
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="rep-subtabs" role="tablist" aria-label="Reports Center sections">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'generate'}
          className={`rep-subtab-btn${subTab === 'generate' ? ' active' : ''}`}
          onClick={() => setSubTab('generate')}
        >
          <FontAwesomeIcon icon={faFileLines} />
          <span>Generate &amp; Preview</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'history'}
          className={`rep-subtab-btn${subTab === 'history' ? ' active' : ''}`}
          onClick={() => setSubTab('history')}
        >
          <FontAwesomeIcon icon={faClockRotateLeft} />
          <span>Report History ({history.length})</span>
        </button>
      </div>

      {subTab === 'generate' ? (
        <>
          <ReportFilters
            config={config}
            onChange={setConfig}
            dateError={dateValidation.valid ? '' : dateValidation.error}
            exportFormat={exportFormat}
            onFormatChange={setExportFormat}
            pdfOptions={pdfOptions}
            onPdfOptionsChange={setPdfOptions}
          />

          <AIReportSummary
            report={report}
            config={config}
            includeAiSummary={includeAiSummary}
            onToggleIncludeAiSummary={setIncludeAiSummary}
            aiSummary={aiSummary}
            onSummaryChange={setAiSummary}
          />

          <ReportPreview
            report={report}
            chartRef={chartRef}
            pdfOptions={pdfOptions}
            exportFormat={exportFormat}
            onDownloadSectionCsv={handleDownloadSectionCsv}
          />

          {report && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="rep-btn rep-btn-primary"
                disabled={exporting || !dateValidation.valid}
                onClick={() => runDownload(report, exportFormat, pdfOptions, config)}
              >
                <FontAwesomeIcon icon={exporting ? faSpinner : faDownload} spin={exporting} />
                {exporting ? 'Generating...' : `Export ${exportFormat}`}
              </button>
            </div>
          )}
        </>
      ) : (
        <ReportHistory
          history={history}
          onRegenerate={handleRegenerate}
          onClearHistory={handleClearHistory}
        />
      )}
    </div>
  )
}

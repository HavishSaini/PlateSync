import { prepareReportSummaryContext } from '../../utils/aiDataPreparation'
import AIInsightsPanel from './AIInsightsPanel'

export default function AIReportSummary({
  report,
  config,
  includeAiSummary = false,
  onToggleIncludeAiSummary,
  aiSummary = null,
  onSummaryChange,
}) {
  if (!report) return null

  const canIncludeInPdf = Boolean(aiSummary?.data && !aiSummary?.isOutdated)

  return (
    <div>
      <AIInsightsPanel
        analysisType="report-summary"
        kicker="REPORTS CENTER · AI EXECUTIVE SUMMARY"
        title="AI Executive Summary"
        subtitle="Powered by Google Gemini · Optional institutional summary for the current filtered report."
        primaryButtonLabel="Generate AI Executive Summary"
        periodLabel={`${report.title} (${report.dateBounds?.label || 'Current'})`}
        includeDemoData={Boolean(report.includeDemoData)}
        hasSufficientData={report.recordCount > 0 || (report.summaryCards?.length || 0) > 0}
        insufficientDataMessage="Selected report filters returned zero detail rows; AI summary will note this limitation."
        dateRange={report.dateBounds || null}
        filters={config}
        dataVersion={`${report.reportType}-${report.recordCount}-${report.includeDemoData}`}
        onResultChange={onSummaryChange}
        buildContext={() => prepareReportSummaryContext({ report })}
      />

      <div
        className="rep-card"
        style={{
          marginTop: -6,
          marginBottom: 16,
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            fontWeight: 600,
            color: canIncludeInPdf ? 'var(--text-primary)' : 'var(--text-secondary)',
            cursor: canIncludeInPdf ? 'pointer' : 'not-allowed',
          }}
        >
          <input
            type="checkbox"
            checked={canIncludeInPdf && includeAiSummary}
            disabled={!canIncludeInPdf}
            onChange={e => onToggleIncludeAiSummary?.(e.target.checked)}
            style={{ accentColor: 'var(--accent)' }}
          />
          <span>Include AI Summary in PDF</span>
        </label>

        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          {!aiSummary?.data
            ? 'Generate an AI Executive Summary above to enable inclusion in PDF exports (CSV exports remain unchanged).'
            : aiSummary.isOutdated
            ? 'Summary is outdated because filters changed — click Refresh Insights before including in PDF.'
            : 'Valid AI Executive Summary ready to be included in PDF exports.'}
        </span>
      </div>
    </div>
  )
}

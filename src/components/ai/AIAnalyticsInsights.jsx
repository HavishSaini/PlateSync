import { prepareAnalyticsContext } from '../../utils/aiDataPreparation'
import AIInsightsPanel from './AIInsightsPanel'

export default function AIAnalyticsInsights({
  rangeKey,
  customStart,
  customEnd,
  rangeLabel,
  startDate,
  endDate,
  includeDemoData,
  hasData = true,
}) {
  return (
    <AIInsightsPanel
      analysisType="analytics"
      kicker="PLATESYNC INTELLIGENCE"
      title="PlateSync Intelligence"
      subtitle="Powered by Google Gemini · Explains attendance, waste, satisfaction, and surplus rescue patterns (advisory only)."
      primaryButtonLabel="Generate AI Insights"
      periodLabel={rangeLabel}
      includeDemoData={includeDemoData}
      hasSufficientData={hasData}
      insufficientDataMessage="No sessions or waste records found in the selected period. AI will highlight this data limitation."
      dateRange={{ startDate, endDate, label: rangeLabel }}
      filters={{ rangeKey, customStart, customEnd }}
      showConnectionTest
      buildContext={() =>
        prepareAnalyticsContext({
          rangeKey,
          customStart,
          customEnd,
          includeDemoData,
        })
      }
    />
  )
}

import { prepareFeedbackContext } from '../../utils/aiDataPreparation'
import AIInsightsPanel from './AIInsightsPanel'

export default function AIFeedbackInsights({
  startDate,
  endDate,
  rangeLabel,
  mealFilter = 'All',
  ratingFilter = 'All',
  sentimentFilter = 'All',
  includeDemo = false,
  feedbackCount = 0,
}) {
  return (
    <AIInsightsPanel
      analysisType="feedback"
      kicker="MEAL FEEDBACK · AI SUMMARY"
      title="AI Feedback Summary"
      subtitle="Powered by Google Gemini · Summarizes anonymized ratings and recurring comment themes without exposing student identities."
      primaryButtonLabel="Analyze Feedback"
      periodLabel={`${rangeLabel} · Meal: ${mealFilter}`}
      includeDemoData={includeDemo}
      hasSufficientData={feedbackCount > 0}
      insufficientDataMessage="No feedback submissions match the current filters. AI will report insufficient feedback data."
      dateRange={{ startDate, endDate, label: rangeLabel }}
      filters={{ mealFilter, ratingFilter, sentimentFilter }}
      buildContext={() =>
        prepareFeedbackContext({
          startDate,
          endDate,
          mealFilter,
          ratingFilter,
          sentimentFilter,
          includeDemo,
        })
      }
    />
  )
}

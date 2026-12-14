import { prepareDemandContext } from '../../utils/aiDataPreparation'
import AIInsightsPanel from './AIInsightsPanel'

export default function AIDemandInsights({
  selectedDate,
  includeDemoData,
  totalBookings = 0,
}) {
  return (
    <AIInsightsPanel
      analysisType="demand"
      kicker="LIVE DEMAND · AI ADVISOR"
      title="AI Preparation Recommendations"
      subtitle="Powered by Google Gemini · Interprets confirmed bookings, 91% attendance rate, and 10% safety buffer (advisory only)."
      primaryButtonLabel="Analyze Demand"
      periodLabel={`Meal Date: ${selectedDate}`}
      includeDemoData={includeDemoData}
      hasSufficientData={totalBookings > 0}
      insufficientDataMessage="Zero bookings recorded for this date (and Demo Mode may be off). AI will note this before suggesting prep quantities."
      dateRange={{ startDate: selectedDate, endDate: selectedDate }}
      filters={{ selectedDate }}
      buildContext={() =>
        prepareDemandContext({
          mealDate: selectedDate,
          includeDemoData,
        })
      }
    />
  )
}

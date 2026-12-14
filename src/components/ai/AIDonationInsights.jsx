import { prepareDonationContext } from '../../utils/aiDataPreparation'
import AIInsightsPanel from './AIInsightsPanel'

export default function AIDonationInsights({
  includeDemo = false,
  hasSurplusOrDonations = true,
}) {
  return (
    <AIInsightsPanel
      analysisType="donations"
      kicker="BEYOND THE PLATE · AI INSIGHTS"
      title="AI Community Impact Insights"
      subtitle="Powered by Google Gemini · Highlights surplus rescue trends and coordination opportunities. Does not approve safety or verify partners."
      primaryButtonLabel="Analyze Community Impact"
      periodLabel="Surplus & Donation Lifecycle"
      includeDemoData={includeDemo}
      hasSufficientData={hasSurplusOrDonations}
      insufficientDataMessage="No surplus batches or completed donations found yet. Enable Demo Mode or register surplus to analyze trends."
      filters={{ scope: 'beyond_the_plate' }}
      buildContext={() =>
        prepareDonationContext({
          includeDemo,
        })
      }
    />
  )
}

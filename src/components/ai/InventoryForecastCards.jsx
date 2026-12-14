import { formatCurrencyINR } from '../../utils/inventoryStorage'

export default function InventoryForecastCards({ summary }) {
  if (!summary) return null

  return (
    <div className="ai-kpi-grid">
      <article className="ai-kpi-box">
        <small>Restocking Needed</small>
        <strong>{summary.restockCount}</strong>
        <span>Ingredients below target coverage or min threshold</span>
      </article>

      <article className="ai-kpi-box">
        <small>Potential Expiry Risks</small>
        <strong>{summary.expiryRiskCount}</strong>
        <span>Confirmed expired or est. unused before expiry</span>
      </article>

      <article className="ai-kpi-box">
        <small>Potentially Overstocked</small>
        <strong>{summary.overstockCount}</strong>
        <span>Estimated &gt; 1.5× target stock coverage</span>
      </article>

      <article className="ai-kpi-box">
        <small>Est. Purchase Expenditure</small>
        <strong>{formatCurrencyINR(summary.totalEstimatedExpenditure)}</strong>
        <span>
          {summary.itemsMissingCost > 0
            ? `Excludes ${summary.itemsMissingCost} item(s) missing unit cost`
            : 'Deterministic cost estimate across restock items'}
        </span>
      </article>
    </div>
  )
}

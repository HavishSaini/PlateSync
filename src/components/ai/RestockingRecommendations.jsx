import { useMemo, useState } from 'react'
import { formatCurrencyINR, formatNumber } from '../../utils/inventoryStorage'

export default function RestockingRecommendations({ forecasts = [] }) {
  const [sortBy, setSortBy] = useState('urgency') // 'urgency' | 'coverage' | 'cost' | 'category'

  const restockRows = useMemo(() => {
    const filtered = forecasts.filter(f => f.suggestedPurchaseQty > 0 || f.urgencyRank <= 2)
    return [...filtered].sort((a, b) => {
      if (sortBy === 'coverage') {
        const ac = a.estimatedCoverageDays ?? 9999
        const bc = b.estimatedCoverageDays ?? 9999
        return ac - bc
      }
      if (sortBy === 'cost') {
        return (b.estimatedPurchaseCost || 0) - (a.estimatedPurchaseCost || 0)
      }
      if (sortBy === 'category') {
        return String(a.category || '').localeCompare(String(b.category || ''))
      }
      return a.urgencyRank - b.urgencyRank || (b.estimatedPurchaseCost || 0) - (a.estimatedPurchaseCost || 0)
    })
  }, [forecasts, sortBy])

  if (restockRows.length === 0) {
    return (
      <div className="ai-empty" style={{ marginTop: 12 }}>
        No ingredients currently require restocking for the selected target coverage and consumption history.
      </div>
    )
  }

  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <p className="ai-section-label" style={{ margin: 0 }}>
          Smart Restocking &amp; Purchase List ({restockRows.length}) — Advisory Review Only
        </p>
        <div className="ai-control-group">
          <label htmlFor="ai-restock-sort">Sort by:</label>
          <select
            id="ai-restock-sort"
            className="ai-select"
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
          >
            <option value="urgency">Restocking Urgency</option>
            <option value="coverage">Est. Stock Coverage</option>
            <option value="cost">Est. Purchase Cost</option>
            <option value="category">Ingredient Category</option>
          </select>
        </div>
      </div>

      <div className="ai-table-wrap">
        <table className="ai-table">
          <thead>
            <tr>
              <th>Ingredient</th>
              <th>Current Stock</th>
              <th>Avg Daily Use</th>
              <th>Est. Coverage</th>
              <th>Target</th>
              <th>Suggested Buy</th>
              <th>Unit Cost</th>
              <th>Est. Total Cost</th>
              <th>Priority</th>
            </tr>
          </thead>
          <tbody>
            {restockRows.map(row => (
              <tr key={row.ingredientId}>
                <td>
                  <strong>{row.name}</strong>
                  <div style={{ fontSize: 11 }}>{row.category} · {row.dataSource}</div>
                </td>
                <td>{formatNumber(row.currentStock)} {row.unit}</td>
                <td>
                  {row.avgDailyConsumption !== null
                    ? `${formatNumber(row.avgDailyConsumption)} ${row.unit}/day`
                    : 'Insufficient Data'}
                </td>
                <td>
                  {row.estimatedCoverageDays !== null
                    ? `${formatNumber(row.estimatedCoverageDays)} d`
                    : 'N/A'}
                </td>
                <td>{row.targetCoverageDays} d</td>
                <td>
                  <strong>{formatNumber(row.suggestedPurchaseQty)} {row.unit}</strong>
                </td>
                <td>{row.unitCost !== null ? formatCurrencyINR(row.unitCost) : 'N/A'}</td>
                <td>
                  <strong>
                    {row.estimatedPurchaseCost !== null
                      ? formatCurrencyINR(row.estimatedPurchaseCost)
                      : 'N/A'}
                  </strong>
                </td>
                <td>
                  <span
                    className={`ai-priority ${
                      row.urgency === 'Critical' || row.urgency === 'High'
                        ? 'high'
                        : row.urgency === 'Moderate'
                        ? 'medium'
                        : 'low'
                    }`}
                  >
                    {row.urgency}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

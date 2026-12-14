import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: '8px',
  color: 'var(--text-primary)',
  fontSize: '12.5px',
}

export default function InventoryRiskSummary({ forecasts = [], consumptionTrends = [] }) {
  const expiryItems = forecasts.filter(f => Boolean(f.expiryRisk))
  const overstockItems = forecasts.filter(f => f.isOverstocked)
  const unusualItems = forecasts.filter(f => Boolean(f.unusualConsumption))

  const coverageChartData = forecasts
    .filter(f => f.estimatedCoverageDays !== null)
    .sort((a, b) => a.estimatedCoverageDays - b.estimatedCoverageDays)
    .slice(0, 10)
    .map(f => ({
      name: f.name.length > 14 ? `${f.name.slice(0, 13)}…` : f.name,
      coverageDays: f.estimatedCoverageDays,
    }))

  return (
    <div style={{ marginTop: 16 }}>
      {(expiryItems.length > 0 || overstockItems.length > 0 || unusualItems.length > 0) && (
        <div className="ai-cards-grid" style={{ marginBottom: 14 }}>
          {expiryItems.length > 0 && (
            <div className="ai-list-box">
              <strong>Expiry &amp; Spoilage Risks ({expiryItems.length})</strong>
              <ul>
                {expiryItems.slice(0, 6).map(item => (
                  <li key={item.ingredientId}>
                    <strong>{item.name}</strong> ({item.expiryRisk.kind}): {item.expiryRisk.note}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {overstockItems.length > 0 && (
            <div className="ai-list-box">
              <strong>Overstock Estimates ({overstockItems.length})</strong>
              <ul>
                {overstockItems.slice(0, 6).map(item => (
                  <li key={item.ingredientId}>
                    <strong>{item.name}</strong>: {item.currentStock} {item.unit} on hand vs. ~
                    {item.targetStockQty} {item.unit} target (estimate)
                  </li>
                ))}
              </ul>
            </div>
          )}

          {unusualItems.length > 0 && (
            <div className="ai-list-box">
              <strong>Unusual Consumption Flags ({unusualItems.length})</strong>
              <ul>
                {unusualItems.slice(0, 6).map(item => (
                  <li key={item.ingredientId}>
                    <strong>{item.name}</strong>: {item.unusualConsumption.note}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {(coverageChartData.length > 0 || consumptionTrends.length > 0) && (
        <div className="ai-cards-grid">
          {coverageChartData.length > 0 && (
            <div className="ai-card">
              <p className="ai-section-label" style={{ marginTop: 0 }}>
                Est. Stock Coverage (Days) — Lowest 10 Ingredients
              </p>
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={coverageChartData} margin={{ top: 6, right: 10, left: 0, bottom: 18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--text-secondary)' }} interval={0} angle={-20} textAnchor="end" />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} unit="d" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="coverageDays" name="Coverage (days)" fill="#138052" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {consumptionTrends.length > 0 && (
            <div className="ai-card">
              <p className="ai-section-label" style={{ marginTop: 0 }}>
                Historical Consumption Trend (Mass kg &amp; Volume L)
              </p>
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={consumptionTrends} margin={{ top: 6, right: 10, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--text-secondary)' }} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Line type="monotone" dataKey="kg" name="Mass (kg)" stroke="#138052" strokeWidth={2} dot={{ r: 2.5 }} />
                    <Line type="monotone" dataKey="litres" name="Volume (litres)" stroke="#d97706" strokeWidth={2} dot={{ r: 2.5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

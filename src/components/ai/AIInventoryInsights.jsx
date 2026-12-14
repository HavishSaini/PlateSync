import { useMemo, useState } from 'react'
import {
  FORECAST_PERIOD_OPTIONS,
  TARGET_COVERAGE_OPTIONS,
  computeInventoryForecast,
  getInventoryDemoConsumptionPrefs,
  setInventoryDemoConsumptionPrefs,
} from '../../utils/inventoryForecasting'
import { prepareInventoryContext } from '../../utils/aiDataPreparation'
import AIInsightsPanel from './AIInsightsPanel'
import InventoryForecastCards from './InventoryForecastCards'
import InventoryRiskSummary from './InventoryRiskSummary'
import RestockingRecommendations from './RestockingRecommendations'

export default function AIInventoryInsights({ refreshTick = 0 }) {
  const [periodDays, setPeriodDays] = useState(7)
  const [targetCoverageDays, setTargetCoverageDays] = useState(7)
  const [includeDemoData, setIncludeDemoData] = useState(
    () => getInventoryDemoConsumptionPrefs().includeDemoData
  )

  const forecast = useMemo(
    () =>
      computeInventoryForecast({
        periodDays,
        targetCoverageDays,
        includeDemoData,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [periodDays, targetCoverageDays, includeDemoData, refreshTick]
  )

  const handleToggleDemo = (checked) => {
    setIncludeDemoData(checked)
    setInventoryDemoConsumptionPrefs({ includeDemoData: checked })
  }

  const hasConsumption =
    forecast.actualConsumptionTxCount > 0 || forecast.demoConsumptionTxCount > 0

  return (
    <div style={{ margin: '18px 0' }}>
      {/* Deterministic Forecasting Controls & Read-Only Summaries */}
      <div className="ai-panel" style={{ marginBottom: 12 }}>
        <div className="ai-controls-row">
          <div className="ai-control-group">
            <label htmlFor="ai-inv-period">
              <strong>Analysis Period:</strong>
            </label>
            <select
              id="ai-inv-period"
              className="ai-select"
              value={periodDays}
              onChange={e => setPeriodDays(Number(e.target.value))}
            >
              {FORECAST_PERIOD_OPTIONS.map(d => (
                <option key={d} value={d}>Last {d} days</option>
              ))}
            </select>

            <label htmlFor="ai-inv-coverage">
              <strong>Target Stock Coverage:</strong>
            </label>
            <select
              id="ai-inv-coverage"
              className="ai-select"
              value={targetCoverageDays}
              onChange={e => setTargetCoverageDays(Number(e.target.value))}
            >
              {TARGET_COVERAGE_OPTIONS.map(d => (
                <option key={d} value={d}>{d} days</option>
              ))}
            </select>
          </div>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--text-primary)',
              cursor: 'pointer',
            }}
            title="Generates an in-memory demonstration consumption history without modifying actual inventory or transactions."
          >
            <input
              type="checkbox"
              checked={includeDemoData}
              onChange={e => handleToggleDemo(e.target.checked)}
              style={{ accentColor: 'var(--accent)' }}
            />
            <span>Include Demo Consumption History</span>
          </label>
        </div>

        <InventoryForecastCards summary={forecast.summary} />
        <InventoryRiskSummary
          forecasts={forecast.forecasts}
          consumptionTrends={forecast.consumptionTrends}
        />
        <RestockingRecommendations forecasts={forecast.forecasts} />
      </div>

      {/* Gemini Advisory AI Panel (Dismissible) */}
      <AIInsightsPanel
        analysisType="inventory"
        kicker="INVENTORY INTELLIGENCE · ADVISORY"
        title="AI Inventory Assistant"
        subtitle="Powered by Google Gemini · Interprets deterministic stock coverage, purchase costs, expiry risks, and consumption anomalies."
        primaryButtonLabel="Analyze Inventory"
        periodLabel={`Last ${periodDays}d · Target ${targetCoverageDays}d coverage`}
        includeDemoData={includeDemoData}
        hasSufficientData={forecast.summary.totalIngredients > 0 && hasConsumption}
        insufficientDataMessage="Missing or zero consumption history in this period. Enable Demo Consumption History or record Stock Consumed transactions for coverage forecasts."
        dateRange={forecast.dateRange}
        filters={{ periodDays, targetCoverageDays }}
        dataVersion={`${refreshTick}-${forecast.actualConsumptionTxCount}-${forecast.summary.totalEstimatedExpenditure}`}
        buildContext={() =>
          prepareInventoryContext({
            periodDays,
            targetCoverageDays,
            includeDemoData,
          })
        }
      />
    </div>
  )
}

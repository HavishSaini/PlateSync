// ─── Deterministic Inventory Forecasting & Risk Analysis Utility ─────────────
// Performs all mathematical inventory forecasting, stock coverage, purchase
// recommendations, expiry risk, overstock, and unusual consumption detection
// deterministically from inventoryStorage.js before Gemini summarizes results.
// Never mutates inventory or creates purchase/consumption transactions.
// ---------------------------------------------------------------------------

import {
  getDaysUntilExpiry,
  getIngredientAlertStatus,
  getInventoryItems,
  getInventoryTransactions,
  parseLocalDate,
  roundCurrency,
  roundQty,
  toLocalDateStr,
} from './inventoryStorage'

export const FORECAST_PERIOD_OPTIONS = [7, 14, 30]
export const TARGET_COVERAGE_OPTIONS = [3, 7, 14, 30]
export const INVENTORY_DEMO_PREFS_KEY = 'plateSyncInventoryDemoPrefs'

export function getInventoryDemoConsumptionPrefs() {
  try {
    const raw = localStorage.getItem(INVENTORY_DEMO_PREFS_KEY)
    if (!raw) return { includeDemoData: false }
    const parsed = JSON.parse(raw)
    return { includeDemoData: Boolean(parsed?.includeDemoData) }
  } catch {
    return { includeDemoData: false }
  }
}

export function setInventoryDemoConsumptionPrefs(prefs) {
  try {
    localStorage.setItem(
      INVENTORY_DEMO_PREFS_KEY,
      JSON.stringify({ includeDemoData: Boolean(prefs?.includeDemoData) })
    )
  } catch {
    // ignore storage errors
  }
}

/**
 * Normalize compatible units (g -> kg, ml -> litres) for cross-ingredient
 * summaries without ever merging incompatible unit families.
 */
export function normalizeCompatibleUnit(quantity, unit) {
  const qty = Number(quantity) || 0
  const u = String(unit || '').trim().toLowerCase()
  if (u === 'g') return { family: 'mass', quantity: roundQty(qty / 1000), unit: 'kg' }
  if (u === 'kg') return { family: 'mass', quantity: roundQty(qty), unit: 'kg' }
  if (u === 'ml') return { family: 'volume', quantity: roundQty(qty / 1000), unit: 'litres' }
  if (u === 'litres' || u === 'l') return { family: 'volume', quantity: roundQty(qty), unit: 'litres' }
  return { family: u || 'units', quantity: roundQty(qty), unit: unit || 'units' }
}

/**
 * Generates an optional, non-mutating demonstration consumption dataset in memory
 * for academic showcasing when the admin enables Demo Consumption History.
 */
export function generateDemoInventoryConsumption(ingredients = [], periodDays = 7, refDate = new Date()) {
  if (!Array.isArray(ingredients) || ingredients.length === 0) return []
  const days = Math.min(Math.max(1, Number(periodDays) || 7), 14)
  const demoTxs = []

  ingredients.forEach((item, idx) => {
    const baseDaily = Math.max(
      0.5,
      roundQty((Number(item.minThreshold) || Number(item.availableQuantity) || 5) * 0.22)
    )
    for (let d = 0; d < days; d += 1) {
      const dt = new Date(refDate)
      dt.setDate(dt.getDate() - d)
      const dateStr = toLocalDateStr(dt)
      // Deterministic variation without Math.random()
      const factor = d === 0 && idx % 5 === 0 ? 1.9 : ((idx + d) % 3 === 0 ? 1.15 : 0.9)
      const qty = roundQty(baseDaily * factor)
      if (qty <= 0) continue
      demoTxs.push({
        id: `DEMO-TX-${item.id}-${dateStr}`,
        ingredientId: item.id,
        ingredientName: item.name,
        type: 'Stock Consumed',
        quantity: qty,
        unit: item.unit,
        date: dateStr,
        mealType: d % 2 === 0 ? 'Lunch' : null,
        source: 'demo',
      })
    }
  })

  return demoTxs
}

function diffDaysInclusive(startStr, endStr) {
  const s = parseLocalDate(startStr)
  const e = parseLocalDate(endStr)
  if (!s || !e) return 1
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24))
  return Math.max(1, diff + 1)
}

/**
 * Main deterministic forecasting & risk analysis engine.
 */
export function computeInventoryForecast({
  periodDays = 7,
  targetCoverageDays = 7,
  includeDemoData = false,
  refDate = new Date(),
} = {}) {
  const safePeriod = FORECAST_PERIOD_OPTIONS.includes(Number(periodDays)) ? Number(periodDays) : 7
  const safeTarget = TARGET_COVERAGE_OPTIONS.includes(Number(targetCoverageDays))
    ? Number(targetCoverageDays)
    : 7

  const endStr = toLocalDateStr(refDate)
  const startDt = new Date(refDate)
  startDt.setDate(startDt.getDate() - (safePeriod - 1))
  const startStr = toLocalDateStr(startDt)

  const recentCutoffDt = new Date(refDate)
  recentCutoffDt.setDate(recentCutoffDt.getDate() - 2)
  const recentStartStr = toLocalDateStr(recentCutoffDt)

  const items = getInventoryItems(false)
  const actualTxs = getInventoryTransactions({ startDate: startStr, endDate: endStr })

  // Strictly use 'Stock Consumed' transactions (which already include Meal-wise Consumption
  // deductions) to prevent double-counting with getMealConsumptions().
  const actualConsumptionTxs = actualTxs.filter(tx => tx.type === 'Stock Consumed')
  const demoConsumptionTxs = includeDemoData
    ? generateDemoInventoryConsumption(items, safePeriod, refDate)
    : []

  const allConsumptionTxs = [...actualConsumptionTxs, ...demoConsumptionTxs]

  const txByIngredient = new Map()
  allConsumptionTxs.forEach(tx => {
    if (!tx.ingredientId) return
    const list = txByIngredient.get(tx.ingredientId) || []
    list.push(tx)
    txByIngredient.set(tx.ingredientId, list)
  })

  // Daily consumption trend aggregated by compatible unit family
  const dailyTrendMap = new Map()
  allConsumptionTxs.forEach(tx => {
    if (!tx.date) return
    const norm = normalizeCompatibleUnit(tx.quantity, tx.unit)
    const cur = dailyTrendMap.get(tx.date) || { date: tx.date, kg: 0, litres: 0, otherCount: 0, txCount: 0 }
    if (norm.unit === 'kg') cur.kg = roundQty(cur.kg + norm.quantity)
    else if (norm.unit === 'litres') cur.litres = roundQty(cur.litres + norm.quantity)
    else cur.otherCount = roundQty(cur.otherCount + norm.quantity)
    cur.txCount += 1
    dailyTrendMap.set(tx.date, cur)
  })

  const consumptionTrends = Array.from(dailyTrendMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  )

  const forecasts = items.map(item => {
    const txs = txByIngredient.get(item.id) || []
    const hasActualHistory = txs.some(t => t.source !== 'demo')
    const hasDemoHistory = txs.some(t => t.source === 'demo')

    const totalConsumed = roundQty(txs.reduce((s, t) => s + (Number(t.quantity) || 0), 0))
    const manualConsumed = roundQty(
      txs.filter(t => !t.mealType).reduce((s, t) => s + (Number(t.quantity) || 0), 0)
    )
    const mealWiseConsumed = roundQty(
      txs.filter(t => Boolean(t.mealType)).reduce((s, t) => s + (Number(t.quantity) || 0), 0)
    )

    const earliestDate = txs.reduce(
      (min, t) => (t.date && (!min || t.date < min) ? t.date : min),
      null
    )
    const observedDays = txs.length > 0 && earliestDate
      ? Math.min(safePeriod, diffDaysInclusive(earliestDate, endStr))
      : 0

    const avgDailyConsumption =
      observedDays > 0 ? roundQty(totalConsumed / observedDays) : null

    const currentStock = roundQty(item.availableQuantity)
    const minThreshold = roundQty(item.minThreshold)
    const daysUntilExpiry = getDaysUntilExpiry(item.expiryDate, refDate)
    const alertInfo = getIngredientAlertStatus(item, refDate)
    const isExpired = Boolean(alertInfo.isExpired)
    const alertStatus = alertInfo.isOutOfStock
      ? 'Out of Stock'
      : alertInfo.isExpired
      ? 'Expired'
      : alertInfo.isExpiringSoon
      ? 'Expiring Soon'
      : alertInfo.isLowStock
      ? 'Low Stock'
      : 'Healthy'
    const usableStock = isExpired ? 0 : currentStock

    const estimatedCoverageDays =
      avgDailyConsumption !== null && avgDailyConsumption > 0
        ? roundQty(usableStock / avgDailyConsumption)
        : null

    const targetStockQty =
      avgDailyConsumption !== null && avgDailyConsumption > 0
        ? roundQty(avgDailyConsumption * safeTarget)
        : null

    // Suggested purchase quantity considers target stock & minimum threshold
    let suggestedPurchaseQty = 0
    if (targetStockQty !== null) {
      const desired = Math.max(targetStockQty, minThreshold)
      suggestedPurchaseQty = roundQty(Math.max(0, desired - usableStock))
    } else if (usableStock <= minThreshold && minThreshold > 0) {
      // Insufficient consumption history, but below/at threshold
      suggestedPurchaseQty = roundQty(Math.max(0, minThreshold - usableStock))
    }

    const unitCost = Number(item.unitCost)
    const hasValidCost = Number.isFinite(unitCost) && unitCost > 0
    const estimatedPurchaseCost =
      hasValidCost && suggestedPurchaseQty > 0
        ? roundCurrency(suggestedPurchaseQty * unitCost)
        : hasValidCost
        ? 0
        : null

    // Expiry risk: distinguish confirmed expired vs estimated unused before expiry
    let expiryRisk = null
    if (isExpired && currentStock > 0) {
      expiryRisk = {
        kind: 'Confirmed Expired',
        unusedBeforeExpiryQty: currentStock,
        daysUntilExpiry,
        note: 'Expired stock must not be consumed or recommended for use.',
      }
    } else if (daysUntilExpiry !== null && daysUntilExpiry >= 0 && usableStock > 0) {
      const projectedUseBeforeExpiry =
        avgDailyConsumption !== null ? roundQty(avgDailyConsumption * Math.max(1, daysUntilExpiry)) : null
      const unusedBeforeExpiryQty =
        projectedUseBeforeExpiry !== null
          ? roundQty(Math.max(0, usableStock - projectedUseBeforeExpiry))
          : null

      if (daysUntilExpiry <= 7 || (unusedBeforeExpiryQty !== null && unusedBeforeExpiryQty > 0)) {
        expiryRisk = {
          kind: 'Estimated Expiry Risk',
          unusedBeforeExpiryQty,
          daysUntilExpiry,
          note:
            unusedBeforeExpiryQty !== null && unusedBeforeExpiryQty > 0
              ? `Est. ${unusedBeforeExpiryQty} ${item.unit} may remain unused before expiry in ${daysUntilExpiry}d.`
              : `Expires in ${daysUntilExpiry} day(s).`,
        }
      }
    }

    // Overstock detection (estimate)
    const isOverstocked = Boolean(
      !isExpired &&
        targetStockQty !== null &&
        targetStockQty > 0 &&
        usableStock > targetStockQty * 1.5 &&
        usableStock > minThreshold
    )

    // Unusual consumption detection (requires >= 3 consumption transactions)
    let unusualConsumption = null
    if (txs.length >= 3 && avgDailyConsumption && avgDailyConsumption > 0) {
      const recentSum = txs
        .filter(t => t.date && t.date >= recentStartStr)
        .reduce((s, t) => s + (Number(t.quantity) || 0), 0)
      const recentAvg = roundQty(recentSum / 3)
      const ratio = roundQty(recentAvg / avgDailyConsumption)
      if (ratio >= 1.75) {
        unusualConsumption = {
          recentDailyAvg: recentAvg,
          periodDailyAvg: avgDailyConsumption,
          ratio,
          note: `Recent 3-day usage (${recentAvg} ${item.unit}/day) is ${ratio}x the ${observedDays}-day average; review recent logs.`,
        }
      }
    }

    // Urgency classification
    let urgency = 'Healthy'
    let urgencyRank = 4
    if (usableStock === 0 || (estimatedCoverageDays !== null && estimatedCoverageDays <= 1.5)) {
      urgency = 'Critical'
      urgencyRank = 1
    } else if (
      alertInfo.isLowStock ||
      (estimatedCoverageDays !== null && estimatedCoverageDays <= 3)
    ) {
      urgency = 'High'
      urgencyRank = 2
    } else if (suggestedPurchaseQty > 0) {
      urgency = 'Moderate'
      urgencyRank = 3
    }

    return {
      ingredientId: item.id,
      name: item.name,
      category: item.category,
      unit: item.unit,
      currentStock,
      usableStock,
      minThreshold,
      unitCost: hasValidCost ? unitCost : null,
      expiryDate: item.expiryDate || null,
      daysUntilExpiry,
      alertStatus,
      observedDays,
      totalConsumed,
      manualConsumed,
      mealWiseConsumed,
      avgDailyConsumption,
      estimatedCoverageDays,
      targetCoverageDays: safeTarget,
      targetStockQty,
      suggestedPurchaseQty,
      estimatedPurchaseCost,
      urgency,
      urgencyRank,
      expiryRisk,
      isOverstocked,
      unusualConsumption,
      dataSource: hasActualHistory && hasDemoHistory
        ? 'Actual + Demo'
        : hasDemoHistory
        ? 'Demo'
        : hasActualHistory
        ? 'Actual'
        : 'No History',
    }
  })

  const restockItems = forecasts.filter(f => f.suggestedPurchaseQty > 0)
  const itemsMissingCost = restockItems.filter(f => f.estimatedPurchaseCost === null).length
  const totalEstimatedExpenditure = roundCurrency(
    restockItems.reduce((sum, f) => sum + (f.estimatedPurchaseCost || 0), 0)
  )

  return {
    periodDays: safePeriod,
    targetCoverageDays: safeTarget,
    dateRange: { startDate: startStr, endDate: endStr },
    includeDemoData: Boolean(includeDemoData),
    actualConsumptionTxCount: actualConsumptionTxs.length,
    demoConsumptionTxCount: demoConsumptionTxs.length,
    summary: {
      totalIngredients: items.length,
      restockCount: restockItems.length,
      expiryRiskCount: forecasts.filter(f => Boolean(f.expiryRisk)).length,
      overstockCount: forecasts.filter(f => f.isOverstocked).length,
      unusualConsumptionCount: forecasts.filter(f => Boolean(f.unusualConsumption)).length,
      totalEstimatedExpenditure,
      itemsMissingCost,
    },
    forecasts,
    consumptionTrends,
  }
}

// ─── Shared AI Data Preparation Layer ────────────────────────────────────────
// Prepares compact, PII-free operational summaries for /api/ai/analyze by
// reusing existing PlateSync storage selectors. Never includes passwords,
// student emails/names/roll numbers, private partner contacts, or documents.
// ---------------------------------------------------------------------------

import {
  calculateAnalyticsKPIs,
  calculateBeyondAnalyticsIntegration,
  calculateHistoricalTrends,
  calculateMealPerformance,
  calculateSustainabilityMetrics,
  calculateWasteAnalytics,
  filterRecordsByDateRange,
  getAnalyticsPrefs,
  getAttendanceLogs,
  getDailySessions,
  getDateRangeBounds,
  getWasteRecords,
  toLocalDateStr,
} from './analyticsStorage'
import {
  getAllLiveDemandForDate,
  getLiveDemandDemoMode,
} from './attendanceStorage'
import { getAllBookings } from './bookingStorage'
import {
  getCommunityImpactSummary,
  getDonationDemoPrefs,
  getDonationRecords,
  getDonationTrends,
  getSurplusBatches,
} from './donationStorage'
import {
  calculateAverageRatings,
  calculateMealWiseFeedback,
  calculateRatingDistribution,
  getFeedbackByDateRange,
} from './feedbackStorage'
import { parseLocalDate } from './analyticsStorage'
import {
  getExpiringItems,
  getInventoryItems,
  getInventorySummary,
  getInventoryTransactions,
  getLowStockItems,
  getMealConsumptions,
  getOutOfStockItems,
} from './inventoryStorage'
import { computeInventoryForecast } from './inventoryForecasting'

/**
 * Strip potential email addresses or phone numbers from free-text comments
 * before sending anonymized feedback/notes to AI.
 */
function scrubFreeTextPII(text, maxLen = 220) {
  return String(text || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\b\d{10,13}\b/g, '[redacted-phone]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

export function prepareAnalyticsContext({
  rangeKey = '7d',
  customStart = '',
  customEnd = '',
  includeDemoData = getAnalyticsPrefs().includeDemoData,
} = {}) {
  const bounds = getDateRangeBounds(rangeKey, customStart, customEnd)
  const sessions = filterRecordsByDateRange(
    getDailySessions(includeDemoData),
    rangeKey,
    customStart,
    customEnd
  )
  const wasteRecords = filterRecordsByDateRange(
    getWasteRecords(includeDemoData),
    rangeKey,
    customStart,
    customEnd
  )
  const bookings = getAllBookings().filter(
    b => b.mealDate >= bounds.startDate && b.mealDate <= bounds.endDate
  )
  const attendanceLogs = filterRecordsByDateRange(
    getAttendanceLogs(),
    rangeKey,
    customStart,
    customEnd
  )

  const kpis = calculateAnalyticsKPIs({
    sessions,
    wasteRecords,
    bookings,
    attendanceLogs,
    includeDemoData,
  })
  const mealPerformance = calculateMealPerformance(sessions)
  const wasteAnalytics = calculateWasteAnalytics(wasteRecords)
  const trends = calculateHistoricalTrends({ sessions, wasteRecords })
  const beyondMetrics = calculateBeyondAnalyticsIntegration({
    wasteRecords,
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    includeDemoData,
  })
  const sustainability = calculateSustainabilityMetrics({ wasteRecords, beyondMetrics })
  const feedbackList = getFeedbackByDateRange({
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    includeDemo: includeDemoData,
  })
  const feedbackAvg = calculateAverageRatings(feedbackList)
  const feedbackDist = calculateRatingDistribution(feedbackList)

  // Weekday vs. weekend attendance & waste breakdown
  const daySplit = { weekday: { sessions: 0, bookings: 0, attendance: 0 }, weekend: { sessions: 0, bookings: 0, attendance: 0 } }
  sessions.forEach(s => {
    const parsed = parseLocalDate(s.date)
    if (!parsed) return
    const isWeekend = parsed.getDay() === 0 || parsed.getDay() === 6
    const bucket = isWeekend ? daySplit.weekend : daySplit.weekday
    bucket.sessions += 1
    bucket.bookings += Number(s.bookings) || 0
    bucket.attendance += Number(s.actualAttendance) || 0
  })

  // Today's recommended preparation quantities for context
  const todayDemand = getAllLiveDemandForDate(toLocalDateStr(new Date()), 0.91, {
    includeDemo: includeDemoData,
  })

  return {
    dateRange: { startDate: bounds.startDate, endDate: bounds.endDate, label: bounds.label },
    includeDemoData: Boolean(includeDemoData),
    dataSources: {
      actualOperationalRecords: kpis.adminRecordCount,
      demonstrationRecords: kpis.demoRecordCount,
      estimatedMetrics: ['sustainability CO2e/water', '0.4 kg meal equivalents', 'recommendedServings'],
    },
    kpis: {
      totalBookings: kpis.totalBookings,
      cancelledBookings: kpis.cancelledBookings,
      actualAttendance: kpis.actualAttendance,
      attendancePercent: kpis.attendancePercent,
      walkInCount: kpis.walkInCount,
      noShowCount: kpis.noShowCount,
      totalFoodCookedKg: kpis.totalFoodCookedKg,
      totalFoodWastedKg: kpis.totalFoodWastedKg,
      foodWastePercent: kpis.foodWastePercent,
    },
    mealPerformance: mealPerformance.meals.map(m => ({
      mealName: m.mealName,
      bookings: m.bookings,
      attendance: m.attendance,
      attendanceRate: m.attendanceRate,
    })),
    weekdayVsWeekend: {
      weekdayAvgAttendance: daySplit.weekday.sessions > 0 ? Math.round(daySplit.weekday.attendance / daySplit.weekday.sessions) : null,
      weekendAvgAttendance: daySplit.weekend.sessions > 0 ? Math.round(daySplit.weekend.attendance / daySplit.weekend.sessions) : null,
      weekdaySessions: daySplit.weekday.sessions,
      weekendSessions: daySplit.weekend.sessions,
    },
    recommendedPrepToday: todayDemand.map(d => ({
      mealName: d.mealName,
      recommendedServings: d.recommendedServings,
    })),
    wasteByMeal: wasteAnalytics.byMeal,
    recentTrends: trends.daily.slice(-10),
    feedbackAverages: {
      count: feedbackAvg.count,
      overallAvg: feedbackAvg.overallAvg,
      tasteAvg: feedbackAvg.tasteAvg,
      qualityAvg: feedbackAvg.qualityAvg,
      hygieneAvg: feedbackAvg.hygieneAvg,
      portionAvg: feedbackAvg.portionAvg,
      positivePercent: feedbackDist.positivePercent,
      negativePercent: feedbackDist.negativePercent,
    },
    beyondThePlate: {
      registeredSurplusKg: beyondMetrics.registeredSurplusKg,
      confirmedDonatedKg: beyondMetrics.confirmedDonatedKg,
      discardedSurplusKg: beyondMetrics.discardedSurplusKg,
      pendingOrReservedKg: beyondMetrics.pendingOrReservedKg,
      surplusRescueRate: beyondMetrics.surplusRescueRate,
      foodUtilizationPercent: beyondMetrics.foodUtilizationPercent,
      estimatedMealEquivalents: beyondMetrics.estimatedMealEquivalents,
      estimatedCo2SavedKg: sustainability.estimatedCo2SavedKg + sustainability.rescueCo2SavedKg,
    },
  }
}

export function prepareInventoryContext({
  periodDays = 7,
  targetCoverageDays = 7,
  includeDemoData = false,
} = {}) {
  const items = getInventoryItems(false)
  const summary = getInventorySummary()
  const lowStock = getLowStockItems()
  const outOfStock = getOutOfStockItems()
  const { expiringSoon, expired } = getExpiringItems(7)
  const transactions = getInventoryTransactions().slice(0, 30)
  const mealConsumptions = getMealConsumptions().slice(0, 15)
  const forecast = computeInventoryForecast({
    periodDays,
    targetCoverageDays,
    includeDemoData,
  })

  const txByType = transactions.reduce((acc, tx) => {
    acc[tx.type] = (acc[tx.type] || 0) + 1
    return acc
  }, {})

  return {
    periodDays: forecast.periodDays,
    targetCoverageDays: forecast.targetCoverageDays,
    dateRange: forecast.dateRange,
    includeDemoData: Boolean(includeDemoData),
    dataSources: {
      currentInventorySnapshotCount: items.length,
      actualConsumptionTransactions: forecast.actualConsumptionTxCount,
      demoConsumptionTransactions: forecast.demoConsumptionTxCount,
      note: 'Current stock is a present-day snapshot; consumption forecasts are computed deterministically from Stock Consumed transactions without double-counting meal-wise deductions or combining incompatible units.',
    },
    summary: {
      totalIngredients: summary.totalIngredients,
      totalInventoryValueINR: summary.totalValue ?? 0,
      lowStockCount: summary.lowStockCount,
      outOfStockCount: summary.outOfStockCount,
      expiringSoonCount: summary.expiringSoonCount,
      expiredCount: summary.expiredCount,
      comparableGroups: summary.comparableGroups,
    },
    forecastSummary: forecast.summary,
    restockingPriorities: forecast.forecasts
      .filter(f => f.suggestedPurchaseQty > 0 || f.urgencyRank <= 2)
      .sort((a, b) => a.urgencyRank - b.urgencyRank)
      .slice(0, 20)
      .map(f => ({
        name: f.name,
        category: f.category,
        currentStock: f.currentStock,
        unit: f.unit,
        avgDailyConsumption: f.avgDailyConsumption,
        estimatedCoverageDays: f.estimatedCoverageDays,
        suggestedPurchaseQty: f.suggestedPurchaseQty,
        estimatedPurchaseCostINR: f.estimatedPurchaseCost,
        urgency: f.urgency,
        dataSource: f.dataSource,
      })),
    expiryRisks: forecast.forecasts
      .filter(f => Boolean(f.expiryRisk))
      .slice(0, 15)
      .map(f => ({
        name: f.name,
        currentStock: f.currentStock,
        unit: f.unit,
        expiryDate: f.expiryDate,
        kind: f.expiryRisk.kind,
        note: f.expiryRisk.note,
      })),
    overstockEstimates: forecast.forecasts
      .filter(f => f.isOverstocked)
      .slice(0, 12)
      .map(f => ({
        name: f.name,
        currentStock: f.currentStock,
        targetStockQty: f.targetStockQty,
        unit: f.unit,
      })),
    unusualConsumptionFlags: forecast.forecasts
      .filter(f => Boolean(f.unusualConsumption))
      .slice(0, 10)
      .map(f => ({
        name: f.name,
        recentDailyAvg: f.unusualConsumption.recentDailyAvg,
        periodDailyAvg: f.unusualConsumption.periodDailyAvg,
        ratio: f.unusualConsumption.ratio,
        unit: f.unit,
      })),
    alerts: {
      lowStockNames: lowStock.map(i => `${i.name} (${i.availableQuantity}/${i.minThreshold} ${i.unit})`),
      outOfStockNames: outOfStock.map(i => i.name),
      expiringSoonNames: expiringSoon.map(i => `${i.name} (exp: ${i.expiryDate})`),
      expiredNames: expired.map(i => `${i.name} (exp: ${i.expiryDate})`),
    },
    recentTransactionSummary: {
      recentCount: transactions.length,
      byType: txByType,
      mealConsumptionBatchCount: mealConsumptions.length,
    },
  }
}

export function prepareDemandContext({
  mealDate = toLocalDateStr(new Date()),
  includeDemoData = getLiveDemandDemoMode(),
} = {}) {
  const demandList = getAllLiveDemandForDate(mealDate, 0.91, {
    includeDemo: includeDemoData,
  })
  return {
    mealDate,
    includeDemoData: Boolean(includeDemoData),
    dataSources: {
      actualConfirmedBookings: demandList.reduce((s, d) => s + (d.actualBookings || 0), 0),
      simulatedBaselineIncluded: Boolean(includeDemoData),
      estimatedMetrics: ['expectedAttendance', '10% safetyBuffer', 'recommendedServings'],
    },
    meals: demandList.map(d => ({
      mealName: d.mealName,
      actualConfirmedBookings: d.actualBookings,
      simulatedBaselineBookings: includeDemoData ? d.simulatedBookings : 0,
      displayedBookings: d.bookings,
      historicalAttendanceRate: d.attendanceRate,
      expectedAttendance: d.expectedAttendance,
      safetyBuffer: d.safetyBuffer,
      recommendedServings: d.recommendedServings,
      isDemoMode: Boolean(d.isDemoMode),
    })),
  }
}

export function prepareFeedbackContext({
  startDate = null,
  endDate = null,
  mealFilter = 'All',
  ratingFilter = 'All',
  sentimentFilter = 'All',
  includeDemo = false,
} = {}) {
  const rawList = getFeedbackByDateRange({ startDate, endDate, includeDemo })
  const list = rawList.filter(fb => {
    if (mealFilter !== 'All' && fb.mealId !== String(mealFilter).toLowerCase()) return false
    if (ratingFilter !== 'All' && fb.overallRating !== Number(ratingFilter)) return false
    if (sentimentFilter === 'Positive' && fb.overallRating < 4) return false
    if (sentimentFilter === 'Neutral' && fb.overallRating !== 3) return false
    if (sentimentFilter === 'Negative' && fb.overallRating > 2) return false
    return true
  })
  const avg = calculateAverageRatings(list)
  const dist = calculateRatingDistribution(list)
  const mealWise = calculateMealWiseFeedback(list)

  // Strictly anonymized & scrubbed comments — no studentId, email, or roll number
  const anonymizedComments = list
    .filter(f => f.comment && f.comment.trim().length > 0)
    .slice(0, 15)
    .map(f => ({
      mealId: f.mealId,
      mealDate: f.mealDate,
      overallRating: f.overallRating,
      comment: scrubFreeTextPII(f.comment, 180),
      source: f.source === 'demo' ? 'demo' : 'actual',
    }))

  return {
    dateRange: { startDate, endDate },
    includeDemoData: Boolean(includeDemo),
    dataSources: {
      actualFeedbackCount: list.filter(f => f.source !== 'demo').length,
      demonstrationFeedbackCount: list.filter(f => f.source === 'demo').length,
    },
    averages: avg,
    distribution: dist,
    mealWise: mealWise.meals,
    anonymizedComments,
  }
}

export function prepareDonationContext({
  includeDemo = getDonationDemoPrefs().includeDemoData,
} = {}) {
  const impact = getCommunityImpactSummary(includeDemo)
  const batches = getSurplusBatches(includeDemo)
  const donations = getDonationRecords(includeDemo)
  const trends = getDonationTrends(includeDemo, 'weekly')

  const statusCounts = donations.reduce((acc, d) => {
    acc[d.lifecycleStatus] = (acc[d.lifecycleStatus] || 0) + 1
    return acc
  }, {})

  return {
    includeDemoData: Boolean(includeDemo),
    dataSources: {
      actualBatches: batches.filter(b => b.source !== 'demo').length,
      demoBatches: batches.filter(b => b.source === 'demo').length,
      estimatedMetrics: ['0.4 kg per meal equivalent (not verified people fed)'],
    },
    impact: {
      totalFoodRescuedKg: impact.totalFoodRescuedKg,
      estimatedMealEquivalents: impact.estimatedMealEquivalents,
      completedDonationsCount: impact.completedDonationsCount,
      participatingOrganizations: impact.participatingOrganizations,
      foodRescueRate: impact.foodRescueRate,
    },
    batchTotals: {
      totalRegisteredKg: +batches.reduce((s, b) => s + (Number(b.totalQuantityKg) || 0), 0).toFixed(1),
      availableKg: +batches.reduce((s, b) => s + (Number(b.availableKg) || 0), 0).toFixed(1),
      reservedKg: +batches.reduce((s, b) => s + (Number(b.reservedKg) || 0), 0).toFixed(1),
      discardedKg: +batches.reduce((s, b) => s + (Number(b.discardedKg) || 0), 0).toFixed(1),
    },
    donationStatusCounts: statusCounts,
    weeklyTrends: trends.slice(-8),
  }
}

export function prepareReportSummaryContext({ report }) {
  if (!report || typeof report !== 'object') {
    return { summaryCards: [], limitations: ['No report loaded.'] }
  }
  return {
    reportType: report.reportType,
    title: report.title,
    subtitle: report.subtitle || '',
    dateBounds: report.dateBounds,
    isSnapshot: Boolean(report.isSnapshot),
    includeDemoData: Boolean(report.includeDemoData),
    hasDemoRecords: Boolean(report.hasDemoRecords),
    appliedFilters: report.appliedFilters || {},
    summaryCards: Array.isArray(report.summaryCards) ? report.summaryCards : [],
    recordCount: report.recordCount || 0,
    sectionSummaries: Array.isArray(report.sections)
      ? report.sections.map(sec => ({
          id: sec.id,
          title: sec.title,
          recordCount: sec.recordCount || 0,
          summaryCards: Array.isArray(sec.summaryCards) ? sec.summaryCards : [],
        }))
      : undefined,
    limitations: Array.isArray(report.limitations) ? report.limitations : [],
  }
}

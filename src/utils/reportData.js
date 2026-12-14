// ─── Reports Data Aggregation & Filtering Utility ───────────────────────────
// Strictly read-only with respect to operational localStorage keys.
// Reads from existing PlateSync storage modules, normalizes records, applies
// local-date & report-specific filters, computes summaries, and surfaces
// transparent data limitations and demonstration-data notices.
// ---------------------------------------------------------------------------

import {
  MEAL_TYPES,
  SUSTAINABILITY_ASSUMPTIONS,
  BASELINE_MEAL_WASTE_KG,
  toLocalDateStr,
  parseLocalDate,
  getDailySessions,
  getWasteRecords,
  getAttendanceLogs,
  calculateMealPerformance,
  calculateWasteAnalytics,
  calculateSustainabilityMetrics,
} from './analyticsStorage'
import {
  DEFAULT_BOOKINGS,
  calculateLiveDemand,
} from './attendanceStorage'
import {
  BOOKING_RECORDS_KEY,
  LEGACY_BOOKINGS_KEY,
} from './bookingStorage'
import {
  INVENTORY_KEY,
  INVENTORY_TX_KEY,
  MEAL_CONSUMPTION_KEY,
  INVENTORY_CATEGORIES,
  TRANSACTION_TYPES,
  formatCurrencyINR,
  formatNumber,
  getIngredientAlertStatus,
  roundCurrency,
  roundQty,
} from './inventoryStorage'
import {
  ALL_STATUSES,
  SEVERITIES,
  OPEN_STATUSES,
  getAllReports,
} from './reportsStorage'
import {
  getFeedbackByDateRange,
  calculateAverageRatings,
  calculateRatingDistribution,
  calculateMealWiseFeedback,
  calculateFeedbackParticipation,
} from './feedbackStorage'
import {
  AVG_MEAL_EQUIVALENT_KG,
  DONATION_LIFECYCLE_STATUSES,
  ensureBeyondDemoSeeded,
  getDonationRecords,
  getSurplusBatches,
} from './donationStorage'
import {
  PARTNER_CATEGORIES,
  getAllPartners,
} from './donationPartnerStorage'

export const REPORT_TYPES = [
  {
    id: 'booking',
    label: 'Meal Booking Report',
    description: 'Confirmed meal bookings, daily trends, and meal-wise demand counts.',
  },
  {
    id: 'attendance',
    label: 'Attendance Report',
    description: 'Expected vs. actual attendance, attendance rates, and check-in logs.',
  },
  {
    id: 'waste',
    label: 'Food Waste Report',
    description: 'Food cooked, wasted, consumed, utilization %, and meal-wise waste trends.',
  },
  {
    id: 'inventory',
    label: 'Inventory Report',
    description: 'Current stock snapshot, valuations, low/out-of-stock, and expiry status.',
  },
  {
    id: 'transactions',
    label: 'Stock Transaction Report',
    description: 'Audit log of stock additions, consumption, adjustments, and meal deductions.',
  },
  {
    id: 'meal_consumption',
    label: 'Meal Consumption Report',
    description: 'Meal-wise ingredient consumption batches and estimated ingredient costs.',
  },
  {
    id: 'sustainability',
    label: 'Sustainability Report',
    description: 'Food utilization and estimated CO2e & water footprint impact vs. baseline.',
  },
  {
    id: 'issues',
    label: 'Issue Report',
    description: 'Submitted mess issues, categories, priorities, statuses, and resolution rates.',
  },
  {
    id: 'feedback',
    label: 'Meal Feedback Report',
    description: 'Overall & category ratings, star distributions, meal satisfaction, and written reviews.',
  },
  {
    id: 'beyond_the_plate',
    label: 'Beyond the Plate Report',
    description: 'Surplus batches, confirmed donations, meal equivalents, partner summaries, and lifecycle status.',
  },
  {
    id: 'comprehensive',
    label: 'Comprehensive Mess Operations Report',
    description: 'Combined executive summary across bookings, attendance, waste, inventory, feedback, issues, and Beyond the Plate.',
  },
]

export const REPORT_DATE_RANGES = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'custom', label: 'Custom date range' },
]

export const REPORT_MEAL_FILTERS = ['All', 'Breakfast', 'Lunch', 'Snacks', 'Dinner']

export const STOCK_STATUS_FILTERS = [
  'All',
  'Healthy',
  'Low Stock',
  'Out of Stock',
  'Expiring Soon',
  'Expired',
]

export const REPORT_FILTER_CONFIG = {
  booking: { dateRange: true, meal: true, demoToggle: true },
  attendance: { dateRange: true, meal: true, demoToggle: true },
  waste: { dateRange: true, meal: true, demoToggle: true },
  inventory: {
    dateRange: false,
    meal: false,
    demoToggle: false,
    inventoryCategory: true,
    stockStatus: true,
  },
  transactions: {
    dateRange: true,
    meal: false,
    demoToggle: false,
    inventoryCategory: true,
    transactionType: true,
    transactionSource: true,
  },
  meal_consumption: { dateRange: true, meal: true, demoToggle: false },
  sustainability: { dateRange: true, meal: true, demoToggle: true },
  issues: {
    dateRange: true,
    meal: false,
    demoToggle: false,
    issueStatus: true,
    issuePriority: true,
  },
  feedback: {
    dateRange: true,
    meal: true,
    demoToggle: true,
  },
  beyond_the_plate: {
    dateRange: true,
    meal: true,
    demoToggle: true,
    donationPartner: true,
    partnerCategory: true,
    donationStatus: true,
  },
  comprehensive: {
    dateRange: true,
    meal: true,
    demoToggle: true,
    inventoryCategory: true,
  },
}

// ── Safe Read-Only Storage Readers ───────────────────────────────────────────

function safeReadArray(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(x => x && typeof x === 'object') : []
  } catch {
    return []
  }
}

function readSessionsReadOnly(includeDemoData) {
  if (includeDemoData) {
    return getDailySessions(true)
  }
  // Read directly when demo data is excluded so empty localStorage is never mutated
  return safeReadArray('plateSyncDailySessions')
    .filter(s => s.source !== 'demo')
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
}

function readWasteReadOnly(includeDemoData) {
  if (includeDemoData) {
    return getWasteRecords(true)
  }
  return safeReadArray('plateSyncWasteRecords')
    .filter(w => w.source !== 'demo')
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
}

function readInventoryReadOnly(includeDeleted = false) {
  const items = safeReadArray(INVENTORY_KEY).filter(item => item.id && item.name)
  if (includeDeleted) return items
  return items.filter(item => !item.isDeleted)
}

function readTransactionsReadOnly() {
  return safeReadArray(INVENTORY_TX_KEY)
}

function readMealConsumptionsReadOnly() {
  return safeReadArray(MEAL_CONSUMPTION_KEY)
}

function readBookingRecordsReadOnly() {
  return safeReadArray(BOOKING_RECORDS_KEY)
    .filter(b => b.id && b.mealId)
    .sort((a, b) => new Date(b.bookedAt || 0).getTime() - new Date(a.bookedAt || 0).getTime())
}

function readLegacyBookingsReadOnly() {
  try {
    const raw = localStorage.getItem(LEGACY_BOOKINGS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

// ── Date Range Calculation & Validation ──────────────────────────────────────

export function validateCustomDateRange(rangeKey, customStart, customEnd) {
  if (rangeKey !== 'custom') return { valid: true }
  if (!parseLocalDate(customStart) || !parseLocalDate(customEnd)) {
    return { valid: false, error: 'Please enter valid start and end dates (YYYY-MM-DD).' }
  }
  if (customStart > customEnd) {
    return { valid: false, error: 'Start date cannot be later than end date.' }
  }
  return { valid: true }
}

export function getReportDateBounds(rangeKey, customStart, customEnd, now = new Date()) {
  const todayStr = toLocalDateStr(now)
  const todayDate = parseLocalDate(todayStr)

  switch (rangeKey) {
    case 'today':
      return { startDate: todayStr, endDate: todayStr, label: `Today (${todayStr})` }
    case 'yesterday': {
      const y = new Date(todayDate)
      y.setDate(y.getDate() - 1)
      const yStr = toLocalDateStr(y)
      return { startDate: yStr, endDate: yStr, label: `Yesterday (${yStr})` }
    }
    case '7d': {
      const s = new Date(todayDate)
      s.setDate(s.getDate() - 6)
      const sStr = toLocalDateStr(s)
      return { startDate: sStr, endDate: todayStr, label: `Last 7 days (${sStr} to ${todayStr})` }
    }
    case '30d': {
      const s = new Date(todayDate)
      s.setDate(s.getDate() - 29)
      const sStr = toLocalDateStr(s)
      return { startDate: sStr, endDate: todayStr, label: `Last 30 days (${sStr} to ${todayStr})` }
    }
    case 'month': {
      const s = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1)
      const sStr = toLocalDateStr(s)
      return { startDate: sStr, endDate: todayStr, label: `This month (${sStr} to ${todayStr})` }
    }
    case 'last_month': {
      const start = new Date(todayDate.getFullYear(), todayDate.getMonth() - 1, 1)
      const end = new Date(todayDate.getFullYear(), todayDate.getMonth(), 0)
      const sStr = toLocalDateStr(start)
      const eStr = toLocalDateStr(end)
      return { startDate: sStr, endDate: eStr, label: `Last month (${sStr} to ${eStr})` }
    }
    case 'custom': {
      const s = parseLocalDate(customStart) ? customStart : todayStr
      const e = parseLocalDate(customEnd) ? customEnd : todayStr
      const [startDate, endDate] = s <= e ? [s, e] : [e, s]
      return { startDate, endDate, label: `${startDate} to ${endDate}` }
    }
    default:
      return { startDate: todayStr, endDate: todayStr, label: `Today (${todayStr})` }
  }
}

function inDateRange(dateStr, bounds) {
  if (!dateStr) return false
  return dateStr >= bounds.startDate && dateStr <= bounds.endDate
}

function normalizeMealName(mealIdOrName) {
  const lower = String(mealIdOrName || '').toLowerCase()
  const found = MEAL_TYPES.find(m => m.id === lower || m.name.toLowerCase() === lower)
  return found ? found.name : String(mealIdOrName || '—')
}

function matchesMealFilter(mealIdOrName, mealFilter) {
  if (!mealFilter || mealFilter === 'All') return true
  return normalizeMealName(mealIdOrName).toLowerCase() === mealFilter.toLowerCase()
}

function getDemoNotice(includeDemoData, hasDemoRecords) {
  if (includeDemoData && hasDemoRecords) {
    return 'Demonstration data is INCLUDED in this report. Demo rows are explicitly tagged under Data Source.'
  }
  if (includeDemoData && !hasDemoRecords) {
    return 'Demonstration data inclusion is enabled, though no demo-tagged records matched the selected filters.'
  }
  return 'Demonstration data is EXCLUDED (showing actual recorded localStorage entries only).'
}

// ── Report Generators ────────────────────────────────────────────────────────

function buildBookingReport({ bounds, mealFilter, includeDemoData }) {
  const bookingRecords = readBookingRecordsReadOnly().filter(
    b => inDateRange(b.mealDate, bounds) && matchesMealFilter(b.mealId, mealFilter)
  )
  const demoSessions = includeDemoData
    ? readSessionsReadOnly(true).filter(
        s => s.source === 'demo' && inDateRange(s.date, bounds) && matchesMealFilter(s.mealId, mealFilter)
      )
    : []
  const legacyInfo = readLegacyBookingsReadOnly()

  const confirmedRecords = bookingRecords.filter(b => b.status === 'confirmed')
  const cancelledRecords = bookingRecords.filter(b => b.status === 'cancelled')
  const uniqueStudents = new Set(confirmedRecords.map(b => b.studentId).filter(Boolean)).size

  const totalDemoBookings = demoSessions.reduce((sum, s) => sum + (Number(s.bookings) || 0), 0)
  const totalConfirmed = confirmedRecords.length + totalDemoBookings
  const hasDemoRecords = demoSessions.length > 0

  // Meal-wise counts for chart & top meal
  const mealCounts = MEAL_TYPES.map(m => {
    const actual = confirmedRecords.filter(b => b.mealId === m.id).length
    const demo = demoSessions
      .filter(s => s.mealId === m.id)
      .reduce((sum, s) => sum + (Number(s.bookings) || 0), 0)
    return { meal: m.name, bookings: actual + demo }
  }).filter(m => matchesMealFilter(m.meal, mealFilter))

  const topMeal = [...mealCounts].sort((a, b) => b.bookings - a.bookings)[0]

  const columns = [
    { key: 'id', label: 'Booking ID' },
    { key: 'mealDate', label: 'Meal Date' },
    { key: 'meal', label: 'Meal' },
    { key: 'studentRef', label: 'Student (Roll / Email)' },
    { key: 'status', label: 'Status' },
    { key: 'bookedAt', label: 'Booked At' },
    { key: 'cancelledAt', label: 'Cancelled At' },
    ...(includeDemoData ? [{ key: 'dataSource', label: 'Data Source' }] : []),
  ]

  const rows = [
    ...bookingRecords.map(b => ({
      id: b.id,
      mealDate: b.mealDate,
      meal: normalizeMealName(b.mealId),
      studentRef: b.studentRollNo ? `${b.studentRollNo} (${b.studentEmail})` : b.studentEmail || 'N/A',
      status: b.status === 'cancelled' ? 'Cancelled' : 'Confirmed',
      bookedAt: b.bookedAt ? new Date(b.bookedAt).toLocaleString() : 'N/A',
      cancelledAt: b.cancelledAt ? new Date(b.cancelledAt).toLocaleString() : '—',
      dataSource: 'Student Booking',
    })),
    ...demoSessions.map(s => ({
      id: s.id,
      mealDate: s.date,
      meal: normalizeMealName(s.mealId),
      studentRef: `Aggregate (${s.bookings} demo plates)`,
      status: 'Confirmed (Demo)',
      bookedAt: 'N/A (Demo)',
      cancelledAt: '—',
      dataSource: 'Demo',
    })),
  ]

  const limitations = [
    'Individual student booking records are sourced from centralized plateSyncBookingRecords with date, meal, status, and timestamps.',
  ]
  if (legacyInfo && Array.isArray(legacyInfo.items) && legacyInfo.items.length > 0) {
    limitations.push(
      `Legacy pre-migration plateSyncBookings (${legacyInfo.items.join(', ')}) are preserved separately in plateSyncLegacyBookings and excluded from verified counts because they lack student IDs and dates.`
    )
  }
  if (includeDemoData) {
    limitations.push(
      `Demo sessions use baseline estimates (Breakfast: ${DEFAULT_BOOKINGS.breakfast}, Lunch: ${DEFAULT_BOOKINGS.lunch}, Snacks: ${DEFAULT_BOOKINGS.snacks}, Dinner: ${DEFAULT_BOOKINGS.dinner}) and are tagged as Demo.`
    )
  }

  return {
    reportType: 'booking',
    title: 'Meal Booking Report',
    subtitle: 'Confirmed and cancelled student meal bookings, timestamps, and meal-wise demand',
    dateBounds: bounds,
    isSnapshot: false,
    includeDemoData,
    hasDemoRecords,
    demoNotice: getDemoNotice(includeDemoData, hasDemoRecords),
    limitations,
    summaryCards: [
      { label: 'Confirmed Bookings', value: formatNumber(totalConfirmed), detail: `${confirmedRecords.length} student record(s)` },
      { label: 'Cancelled Bookings', value: formatNumber(cancelledRecords.length), detail: 'Preserved cancellation history' },
      { label: 'Unique Students', value: String(uniqueStudents), detail: 'With confirmed bookings' },
      {
        label: 'Top Booked Meal',
        value: topMeal && topMeal.bookings > 0 ? topMeal.meal : 'N/A',
        detail: topMeal && topMeal.bookings > 0 ? `${topMeal.bookings} bookings` : 'No booking data',
      },
    ],
    columns,
    rows,
    chartData: mealCounts.some(d => d.bookings > 0)
      ? {
          title: 'Meal-Wise Confirmed Bookings',
          type: 'bar',
          xKey: 'meal',
          data: mealCounts,
          series: [{ key: 'bookings', label: 'Bookings', color: '#138052' }],
        }
      : null,
    recordCount: rows.length,
  }
}

function buildAttendanceReport({ bounds, mealFilter, includeDemoData }) {
  const sessions = readSessionsReadOnly(includeDemoData).filter(
    s => inDateRange(s.date, bounds) && matchesMealFilter(s.mealId, mealFilter)
  )
  const checkInLogs = getAttendanceLogs().filter(
    l => inDateRange(l.date, bounds) && matchesMealFilter(l.mealId, mealFilter)
  )

  const hasDemoRecords = sessions.some(s => s.source === 'demo')
  const totalBookings = sessions.reduce((sum, s) => sum + (Number(s.bookings) || 0), 0)
  const totalActual = sessions.reduce((sum, s) => sum + (Number(s.actualAttendance) || 0), 0)
  const overallRate = totalBookings > 0 ? +((totalActual / totalBookings) * 100).toFixed(1) : 0

  // Group check-in roll numbers by date + mealId
  const logsByKey = new Map()
  checkInLogs.forEach(log => {
    const k = `${log.date}_${String(log.mealId || '').toLowerCase()}`
    const arr = logsByKey.get(k) || []
    const label = log.bookingStatus
      ? `${log.rollNo} (${log.bookingStatus === 'booked' ? 'Booked' : 'Walk-in'})`
      : log.rollNo
    arr.push(label)
    logsByKey.set(k, arr)
  })

  const columns = [
    { key: 'date', label: 'Meal Date' },
    { key: 'meal', label: 'Meal Type' },
    { key: 'totalBookings', label: 'Total Bookings', align: 'right' },
    { key: 'expectedAttendance', label: 'Expected (91%)', align: 'right' },
    { key: 'actualAttendance', label: 'Actual Attendance', align: 'right' },
    { key: 'attendancePercent', label: 'Attendance %', align: 'right' },
    { key: 'checkIns', label: 'Student Check-Ins' },
    ...(includeDemoData ? [{ key: 'dataSource', label: 'Data Source' }] : []),
  ]

  const rows = sessions.map(s => {
    const bookings = Number(s.bookings) || 0
    const actual = Number(s.actualAttendance) || 0
    const demand = calculateLiveDemand({ mealId: s.mealId, bookings })
    const pct = bookings > 0 ? `${+((actual / bookings) * 100).toFixed(1)}%` : 'N/A'
    const k = `${s.date}_${String(s.mealId || '').toLowerCase()}`
    const rolls = logsByKey.get(k) || []

    return {
      date: s.date,
      meal: normalizeMealName(s.mealId),
      totalBookings: bookings,
      expectedAttendance: demand.expectedAttendance,
      actualAttendance: actual,
      attendancePercent: pct,
      checkIns: rolls.length > 0 ? `${rolls.length} roll(s): ${rolls.slice(0, 6).join(', ')}${rolls.length > 6 ? '…' : ''}` : 'N/A',
      dataSource: s.source === 'demo' ? 'Demo' : 'Admin',
    }
  })

  const mealPerf = calculateMealPerformance(sessions)
  const chartRows = mealPerf.meals
    .filter(m => matchesMealFilter(m.mealName, mealFilter))
    .map(m => ({
      meal: m.mealName,
      bookings: m.bookings,
      attendance: m.attendance,
    }))

  return {
    reportType: 'attendance',
    title: 'Attendance Report',
    subtitle: 'Expected vs. actual meal attendance and staff check-in summaries',
    dateBounds: bounds,
    isSnapshot: false,
    includeDemoData,
    hasDemoRecords,
    demoNotice: getDemoNotice(includeDemoData, hasDemoRecords),
    limitations: [
      'Expected attendance is calculated using the existing PlateSync formula: CEIL(Bookings × 91%).',
      'Individual student roll-number check-ins are available only for sessions marked via the Mark Attendance tab (plateSyncAttendanceLogs).',
    ],
    summaryCards: [
      { label: 'Total Bookings', value: formatNumber(totalBookings), detail: `${sessions.length} session(s)` },
      { label: 'Actual Attendance', value: formatNumber(totalActual), detail: 'Served plates' },
      { label: 'Attendance Rate', value: totalBookings > 0 ? `${overallRate}%` : 'N/A', detail: 'Actual / Bookings' },
      { label: 'Roll Check-In Logs', value: formatNumber(checkInLogs.length), detail: 'Admin counter scans' },
    ],
    columns,
    rows,
    chartData: chartRows.some(c => c.bookings > 0 || c.attendance > 0)
      ? {
          title: 'Bookings vs. Actual Attendance by Meal',
          type: 'bar',
          xKey: 'meal',
          data: chartRows,
          series: [
            { key: 'bookings', label: 'Bookings', color: '#64748B' },
            { key: 'attendance', label: 'Actual Attendance', color: '#138052' },
          ],
        }
      : null,
    recordCount: rows.length,
  }
}

function buildWasteReport({ bounds, mealFilter, includeDemoData }) {
  const wasteRecords = readWasteReadOnly(includeDemoData).filter(
    w => inDateRange(w.date, bounds) && matchesMealFilter(w.mealId, mealFilter)
  )
  const hasDemoRecords = wasteRecords.some(w => w.source === 'demo')
  const stats = calculateWasteAnalytics(wasteRecords)
  const overallUtil =
    stats.totalCookedKg > 0
      ? +((stats.totalConsumedKg / stats.totalCookedKg) * 100).toFixed(1)
      : 0

  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'meal', label: 'Meal Type' },
    { key: 'cookedKg', label: 'Cooked (kg)', align: 'right' },
    { key: 'wastedKg', label: 'Wasted (kg)', align: 'right' },
    { key: 'consumedKg', label: 'Est. Consumed (kg)', align: 'right' },
    { key: 'wastePercent', label: 'Waste %', align: 'right' },
    { key: 'utilizationPercent', label: 'Utilization %', align: 'right' },
    { key: 'notes', label: 'Notes' },
    ...(includeDemoData ? [{ key: 'dataSource', label: 'Data Source' }] : []),
  ]

  const rows = wasteRecords.map(w => ({
    date: w.date,
    meal: normalizeMealName(w.mealId),
    cookedKg: Number(w.foodCookedKg) || 0,
    wastedKg: Number(w.foodWastedKg) || 0,
    consumedKg: Number(w.foodConsumedKg) || 0,
    wastePercent: `${Number(w.wastePercent) || 0}%`,
    utilizationPercent: `${Number(w.utilizationPercent) || 0}%`,
    notes: w.notes || '—',
    dataSource: w.source === 'demo' ? 'Demo' : 'Admin',
  }))

  const mealChartData = stats.byMeal
    .filter(m => matchesMealFilter(m.mealName, mealFilter))
    .map(m => ({
      meal: m.mealName,
      consumedKg: m.consumedKg,
      wastedKg: m.wastedKg,
    }))

  return {
    reportType: 'waste',
    title: 'Food Waste Report',
    subtitle: 'Food cooked, wasted, estimated consumption, and meal-wise utilization',
    dateBounds: bounds,
    isSnapshot: false,
    includeDemoData,
    hasDemoRecords,
    demoNotice: getDemoNotice(includeDemoData, hasDemoRecords),
    limitations: [
      'Estimated food consumed is derived as (Food Cooked kg − Food Wasted kg) from logged waste entries.',
    ],
    summaryCards: [
      { label: 'Total Cooked', value: `${stats.totalCookedKg} kg`, detail: `${wasteRecords.length} log(s)` },
      { label: 'Total Wasted', value: `${stats.totalWastedKg} kg`, detail: `${stats.overallWastePercent}% waste rate` },
      { label: 'Est. Consumed', value: `${stats.totalConsumedKg} kg`, detail: 'Cooked minus wasted' },
      { label: 'Utilization Rate', value: stats.totalCookedKg > 0 ? `${overallUtil}%` : 'N/A', detail: 'Food utilization' },
    ],
    columns,
    rows,
    chartData: mealChartData.some(m => m.consumedKg > 0 || m.wastedKg > 0)
      ? {
          title: 'Meal-Wise Food Consumed vs. Wasted (kg)',
          type: 'bar',
          xKey: 'meal',
          data: mealChartData,
          series: [
            { key: 'consumedKg', label: 'Consumed (kg)', color: '#138052' },
            { key: 'wastedKg', label: 'Wasted (kg)', color: '#D97706' },
          ],
        }
      : null,
    recordCount: rows.length,
  }
}

function getStockStatusLabel(status) {
  const parts = []
  if (status.isOutOfStock) parts.push('Out of Stock')
  else if (status.isLowStock) parts.push('Low Stock')
  else parts.push('Healthy')

  if (status.isExpired) parts.push('Expired')
  else if (status.isExpiringSoon) parts.push('Expiring Soon')
  return parts.join(' / ')
}

function buildInventoryReport({ categoryFilter, stockStatusFilter }) {
  const allActive = readInventoryReadOnly(false)
  const filtered = allActive.filter(item => {
    if (categoryFilter && categoryFilter !== 'All' && item.category !== categoryFilter) {
      return false
    }
    const status = getIngredientAlertStatus(item)
    if (stockStatusFilter && stockStatusFilter !== 'All') {
      if (stockStatusFilter === 'Healthy' && status.hasAnyAlert) return false
      if (stockStatusFilter === 'Low Stock' && !status.isLowStock) return false
      if (stockStatusFilter === 'Out of Stock' && !status.isOutOfStock) return false
      if (stockStatusFilter === 'Expiring Soon' && !status.isExpiringSoon) return false
      if (stockStatusFilter === 'Expired' && !status.isExpired) return false
    }
    return true
  })

  let totalValue = 0
  let lowCount = 0
  let outCount = 0
  let expiringCount = 0
  let expiredCount = 0
  const categoryValues = new Map()

  const columns = [
    { key: 'id', label: 'Ingredient ID' },
    { key: 'name', label: 'Ingredient Name' },
    { key: 'category', label: 'Category' },
    { key: 'availableQuantity', label: 'Available Qty', align: 'right' },
    { key: 'unit', label: 'Unit' },
    { key: 'minThreshold', label: 'Min Threshold', align: 'right' },
    { key: 'unitCost', label: 'Unit Cost (INR)', align: 'right' },
    { key: 'totalValue', label: 'Stock Value (INR)', align: 'right' },
    { key: 'supplier', label: 'Supplier' },
    { key: 'expiryDate', label: 'Expiry Date' },
    { key: 'stockStatus', label: 'Stock Status' },
  ]

  const rows = filtered.map(item => {
    const qty = roundQty(item.availableQuantity)
    const cost = roundCurrency(item.unitCost)
    const value = roundCurrency(qty * cost)
    const status = getIngredientAlertStatus(item)

    totalValue = roundCurrency(totalValue + value)
    if (status.isOutOfStock) outCount += 1
    else if (status.isLowStock) lowCount += 1
    if (status.isExpired) expiredCount += 1
    else if (status.isExpiringSoon) expiringCount += 1

    categoryValues.set(item.category, roundCurrency((categoryValues.get(item.category) || 0) + value))

    return {
      id: item.id,
      name: item.name,
      category: item.category,
      availableQuantity: formatNumber(qty),
      unit: item.unit,
      minThreshold: formatNumber(item.minThreshold),
      unitCost: cost.toFixed(2),
      totalValue: value.toFixed(2),
      supplier: item.supplier || 'N/A',
      expiryDate: item.expiryDate || 'N/A',
      stockStatus: getStockStatusLabel(status),
    }
  })

  const chartDataRows = Array.from(categoryValues.entries()).map(([category, value]) => ({
    category,
    value,
  }))

  return {
    reportType: 'inventory',
    title: 'Inventory Report',
    subtitle: 'Current stock snapshot, valuation, threshold status, and expiry alerts',
    dateBounds: { startDate: toLocalDateStr(), endDate: toLocalDateStr(), label: `Current Snapshot (${toLocalDateStr()})` },
    isSnapshot: true,
    includeDemoData: false,
    hasDemoRecords: false,
    demoNotice:
      'Inventory items do not store a separate demo vs. admin source flag; this report reflects the current stored plateSyncInventory snapshot.',
    limitations: [
      'Represents a current stock snapshot only — PlateSync does not reconstruct historical daily inventory balances.',
      'Incompatible measurement units (kg, g, litres, ml, pieces, packets) are never combined into a single aggregate quantity.',
    ],
    summaryCards: [
      { label: 'Total Ingredients', value: String(filtered.length), detail: 'Matching snapshot items' },
      { label: 'Total Inventory Value', value: formatCurrencyINR(totalValue), detail: 'Qty × Unit purchase cost' },
      { label: 'Low / Out of Stock', value: `${lowCount} / ${outCount}`, detail: 'Low stock / Out of stock' },
      { label: 'Expiring / Expired', value: `${expiringCount} / ${expiredCount}`, detail: 'Within 7d / Past expiry' },
    ],
    columns,
    rows,
    chartData: chartDataRows.length > 0
      ? {
          title: 'Inventory Valuation by Category (INR)',
          type: 'bar',
          xKey: 'category',
          data: chartDataRows,
          series: [{ key: 'value', label: 'Stock Value (INR)', color: '#138052' }],
        }
      : null,
    recordCount: rows.length,
  }
}

function buildStockTransactionReport({
  bounds,
  categoryFilter,
  transactionTypeFilter,
  transactionSourceFilter,
}) {
  const allItems = readInventoryReadOnly(true)
  const itemById = new Map(allItems.map(i => [i.id, i]))
  const allTxs = readTransactionsReadOnly()

  const filtered = allTxs.filter(tx => {
    if (!inDateRange(tx.date, bounds)) return false
    const linked = itemById.get(tx.ingredientId)
    const category = linked?.category || 'Other'

    if (categoryFilter && categoryFilter !== 'All' && category !== categoryFilter) {
      return false
    }
    if (transactionTypeFilter && transactionTypeFilter !== 'All' && tx.type !== transactionTypeFilter) {
      return false
    }
    if (transactionSourceFilter === 'Manual' && tx.mealType) return false
    if (transactionSourceFilter === 'Meal-wise' && !tx.mealType) return false
    return true
  })

  const addedCount = filtered.filter(t => t.type === 'Stock Added').length
  const consumedCount = filtered.filter(t => t.type === 'Stock Consumed').length
  const adjCount = filtered.filter(t => t.type === 'Stock Adjustment').length
  const mealLinkedCount = filtered.filter(t => Boolean(t.mealType)).length

  const columns = [
    { key: 'id', label: 'Transaction ID' },
    { key: 'ingredientName', label: 'Ingredient' },
    { key: 'category', label: 'Category' },
    { key: 'type', label: 'Type' },
    { key: 'delta', label: 'Quantity Delta', align: 'right' },
    { key: 'unit', label: 'Unit' },
    { key: 'previousStock', label: 'Prev Stock', align: 'right' },
    { key: 'updatedStock', label: 'Updated Stock', align: 'right' },
    { key: 'dateTime', label: 'Date & Time' },
    { key: 'associatedMeal', label: 'Associated Meal' },
    { key: 'reasonNotes', label: 'Reason / Notes' },
  ]

  const rows = filtered.map(tx => {
    const linked = itemById.get(tx.ingredientId)
    const deletedTag = linked?.isDeleted ? ' (Deleted)' : ''
    const deltaNum = Number(tx.delta ?? tx.quantity) || 0
    const deltaStr = deltaNum >= 0 ? `+${formatNumber(deltaNum)}` : formatNumber(deltaNum)
    const timeStr = tx.timestamp
      ? new Date(tx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : ''

    return {
      id: tx.id,
      ingredientName: `${tx.ingredientName}${deletedTag}`,
      category: linked?.category || 'N/A',
      type: tx.type,
      delta: deltaStr,
      unit: tx.unit,
      previousStock: formatNumber(tx.previousStock),
      updatedStock: formatNumber(tx.updatedStock),
      dateTime: `${tx.date}${timeStr ? ` ${timeStr}` : ''}`,
      associatedMeal: tx.mealType ? `${tx.mealType} (${tx.mealDate || tx.date})` : 'Manual',
      reasonNotes: [tx.reason, tx.notes].filter(Boolean).join(' — ') || '—',
    }
  })

  return {
    reportType: 'transactions',
    title: 'Stock Transaction Report',
    subtitle: 'Audited stock additions, manual consumptions, adjustments, and meal deductions',
    dateBounds: bounds,
    isSnapshot: false,
    includeDemoData: false,
    hasDemoRecords: false,
    demoNotice: 'Reflects recorded stock transactions from plateSyncInventoryTransactions.',
    limitations: [
      'Historical records for soft-deleted ingredients are preserved and marked with (Deleted).',
    ],
    summaryCards: [
      { label: 'Total Transactions', value: String(filtered.length), detail: `${mealLinkedCount} meal-linked` },
      { label: 'Stock Added', value: String(addedCount), detail: 'Purchase / restock entries' },
      { label: 'Stock Consumed', value: String(consumedCount), detail: 'Manual & meal usage' },
      { label: 'Adjustments', value: String(adjCount), detail: 'Audit reconciliations' },
    ],
    columns,
    rows,
    chartData: filtered.length > 0
      ? {
          title: 'Transactions by Type',
          type: 'bar',
          xKey: 'type',
          data: [
            { type: 'Stock Added', count: addedCount },
            { type: 'Stock Consumed', count: consumedCount },
            { type: 'Stock Adjustment', count: adjCount },
          ],
          series: [{ key: 'count', label: 'Transactions', color: '#138052' }],
        }
      : null,
    recordCount: rows.length,
  }
}

function buildMealConsumptionReport({ bounds, mealFilter }) {
  const batches = readMealConsumptionsReadOnly().filter(
    b => inDateRange(b.mealDate, bounds) && matchesMealFilter(b.mealType, mealFilter)
  )
  const transactions = readTransactionsReadOnly()

  // Map (batchId + ingredientId) -> TXN ID
  const txRefMap = new Map()
  transactions.forEach(tx => {
    if (tx.batchId && tx.ingredientId) {
      txRefMap.set(`${tx.batchId}_${tx.ingredientId}`, tx.id)
    }
  })

  let totalCost = 0
  const rows = []
  const costByMeal = new Map()

  batches.forEach(batch => {
    const items = Array.isArray(batch.items) ? batch.items : []
    items.forEach(it => {
      const qty = roundQty(it.quantity)
      const hasCost = Number.isFinite(Number(it.unitCost)) && Number(it.unitCost) >= 0
      const estCost = hasCost ? roundCurrency(it.estimatedCost ?? qty * Number(it.unitCost)) : null
      if (estCost !== null) {
        totalCost = roundCurrency(totalCost + estCost)
        costByMeal.set(batch.mealType, roundCurrency((costByMeal.get(batch.mealType) || 0) + estCost))
      }

      const txRef = txRefMap.get(`${batch.id}_${it.ingredientId}`) || batch.id

      rows.push({
        mealDate: batch.mealDate,
        mealType: batch.mealType,
        ingredientName: it.ingredientName,
        quantity: formatNumber(qty),
        unit: it.unit,
        txReference: txRef,
        batchId: batch.id,
        estimatedCost: estCost !== null ? estCost.toFixed(2) : 'N/A',
      })
    })
  })

  const columns = [
    { key: 'mealDate', label: 'Meal Date' },
    { key: 'mealType', label: 'Meal Type' },
    { key: 'ingredientName', label: 'Ingredient Consumed' },
    { key: 'quantity', label: 'Quantity', align: 'right' },
    { key: 'unit', label: 'Unit' },
    { key: 'txReference', label: 'Transaction Ref' },
    { key: 'estimatedCost', label: 'Est. Cost (INR)', align: 'right' },
  ]

  const chartRows = Array.from(costByMeal.entries()).map(([meal, cost]) => ({
    meal,
    cost,
  }))

  return {
    reportType: 'meal_consumption',
    title: 'Meal Consumption Report',
    subtitle: 'Confirmed meal-wise ingredient usage and estimated ingredient costs',
    dateBounds: bounds,
    isSnapshot: false,
    includeDemoData: false,
    hasDemoRecords: false,
    demoNotice: 'Generated strictly from confirmed plateSyncMealConsumption records (read-only).',
    limitations: [
      'Meal-wise ingredient consumption is optional and only includes batches explicitly confirmed by an administrator.',
      'Generating this report never deducts or alters inventory balances.',
    ],
    summaryCards: [
      { label: 'Meal Batches', value: String(batches.length), detail: 'Confirmed meal sessions' },
      { label: 'Ingredient Line Items', value: String(rows.length), detail: 'Across selected meals' },
      { label: 'Total Est. Ingredient Cost', value: formatCurrencyINR(totalCost), detail: 'Based on stored unit cost' },
      { label: 'Inventory Impact', value: 'Read-Only', detail: 'Zero stock mutation' },
    ],
    columns,
    rows,
    chartData: chartRows.length > 0
      ? {
          title: 'Estimated Ingredient Cost by Meal (INR)',
          type: 'bar',
          xKey: 'meal',
          data: chartRows,
          series: [{ key: 'cost', label: 'Est. Cost (INR)', color: '#138052' }],
        }
      : null,
    recordCount: rows.length,
  }
}

function buildSustainabilityReport({ bounds, mealFilter, includeDemoData }) {
  const wasteRecords = readWasteReadOnly(includeDemoData).filter(
    w => inDateRange(w.date, bounds) && matchesMealFilter(w.mealId, mealFilter)
  )
  const hasDemoRecords = wasteRecords.some(w => w.source === 'demo')
  const metrics = calculateSustainabilityMetrics({ wasteRecords })

  const wastePct =
    metrics.totalCookedKg > 0
      ? +((metrics.totalWastedKg / metrics.totalCookedKg) * 100).toFixed(1)
      : null
  const utilPct =
    metrics.totalCookedKg > 0
      ? +((metrics.totalConsumedKg / metrics.totalCookedKg) * 100).toFixed(1)
      : null

  const columns = [
    { key: 'metric', label: 'Sustainability Metric' },
    { key: 'category', label: 'Measurement Type' },
    { key: 'value', label: 'Value', align: 'right' },
    { key: 'basis', label: 'Methodology / Assumption' },
  ]

  const rows = metrics.hasData
    ? [
        {
          metric: 'Total Food Cooked',
          category: 'Actual / Logged',
          value: `${metrics.totalCookedKg} kg`,
          basis: `Sum of ${wasteRecords.length} logged waste record(s)`,
        },
        {
          metric: 'Total Food Wasted',
          category: 'Actual / Logged',
          value: `${metrics.totalWastedKg} kg`,
          basis: 'Measured post-meal waste weight',
        },
        {
          metric: 'Estimated Food Consumed',
          category: 'Derived',
          value: `${metrics.totalConsumedKg} kg`,
          basis: 'Cooked minus wasted',
        },
        {
          metric: 'Food Waste Percentage',
          category: 'Derived',
          value: `${wastePct}%`,
          basis: '(Total Wasted / Total Cooked) × 100',
        },
        {
          metric: 'Food Utilization Percentage',
          category: 'Derived',
          value: `${utilPct}%`,
          basis: '(Total Consumed / Total Cooked) × 100',
        },
        {
          metric: 'Pre-PlateSync Baseline Expected Waste',
          category: 'Baseline Reference',
          value: `${metrics.baselineExpectedWasteKg} kg`,
          basis: `B:${BASELINE_MEAL_WASTE_KG.breakfast}kg, L:${BASELINE_MEAL_WASTE_KG.lunch}kg, S:${BASELINE_MEAL_WASTE_KG.snacks}kg, D:${BASELINE_MEAL_WASTE_KG.dinner}kg per meal`,
        },
        {
          metric: 'Estimated Food Saved vs. Baseline',
          category: 'Estimated Impact',
          value: `${metrics.estimatedFoodSavedKg} kg`,
          basis: 'MAX(0, Baseline Expected Waste − Actual Wasted)',
        },
        {
          metric: 'Waste Reduction vs. Baseline',
          category: 'Estimated Impact',
          value: `${metrics.wasteReductionPercent}%`,
          basis: '((Baseline − Actual) / Baseline) × 100',
        },
        {
          metric: 'Estimated CO2e Avoided',
          category: 'Estimated Impact',
          value: `${metrics.estimatedCo2SavedKg} kg CO2e`,
          basis: `${SUSTAINABILITY_ASSUMPTIONS.co2PerKgWaste} kg CO2e per kg food waste (FAO/WRAP factor)`,
        },
        {
          metric: 'Estimated Water Footprint Saved',
          category: 'Estimated Impact',
          value: `${formatNumber(metrics.estimatedWaterSavedLiters)} L`,
          basis: `${SUSTAINABILITY_ASSUMPTIONS.waterLitersPerKgWaste} L water per kg food`,
        },
        {
          metric: 'Estimated Equivalent Meals Saved',
          category: 'Estimated Impact',
          value: `${formatNumber(metrics.estimatedMealsEquivalent)} meals`,
          basis: `${SUSTAINABILITY_ASSUMPTIONS.avgMealWeightKg} kg avg plated meal weight`,
        },
      ]
    : []

  return {
    reportType: 'sustainability',
    title: 'Sustainability Report',
    subtitle: 'Food utilization measurements vs. estimated environmental footprint reductions',
    dateBounds: bounds,
    isSnapshot: false,
    includeDemoData,
    hasDemoRecords,
    demoNotice: getDemoNotice(includeDemoData, hasDemoRecords),
    limitations: [
      `Environmental factors are estimates: ${SUSTAINABILITY_ASSUMPTIONS.co2PerKgWaste} kg CO2e/kg waste, ${SUSTAINABILITY_ASSUMPTIONS.waterLitersPerKgWaste} L water/kg food, and ${SUSTAINABILITY_ASSUMPTIONS.avgMealWeightKg} kg/meal.`,
      'CO2e, water savings, and reduction % are only computed when logged waste records exist for the selected period; otherwise reported as N/A.',
    ],
    summaryCards: [
      { label: 'Food Utilization', value: utilPct !== null ? `${utilPct}%` : 'N/A', detail: metrics.hasData ? `${metrics.totalConsumedKg} / ${metrics.totalCookedKg} kg` : 'No waste logs' },
      { label: 'Food Waste Rate', value: wastePct !== null ? `${wastePct}%` : 'N/A', detail: metrics.hasData ? `${metrics.totalWastedKg} kg wasted` : 'No waste logs' },
      { label: 'Est. CO2e Avoided', value: metrics.hasData ? `${metrics.estimatedCo2SavedKg} kg` : 'N/A', detail: 'vs. pre-PlateSync baseline' },
      { label: 'Est. Water Saved', value: metrics.hasData ? `${formatNumber(metrics.estimatedWaterSavedLiters)} L` : 'N/A', detail: 'Estimated footprint' },
    ],
    columns,
    rows,
    chartData: metrics.hasData
      ? {
          title: 'Cooked Food Breakdown (kg)',
          type: 'bar',
          xKey: 'label',
          data: [
            { label: 'Consumed', kg: metrics.totalConsumedKg },
            { label: 'Wasted', kg: metrics.totalWastedKg },
            { label: 'Saved vs Baseline', kg: metrics.estimatedFoodSavedKg },
          ],
          series: [{ key: 'kg', label: 'Kilograms (kg)', color: '#138052' }],
        }
      : null,
    recordCount: rows.length,
  }
}

function buildIssueReport({ bounds, issueStatusFilter, issuePriorityFilter }) {
  const allIssues = getAllReports()
  const filtered = allIssues.filter(r => {
    const createdDate = r.createdAt ? toLocalDateStr(new Date(r.createdAt)) : ''
    if (!inDateRange(createdDate, bounds)) return false
    if (issueStatusFilter && issueStatusFilter !== 'All' && r.status !== issueStatusFilter) {
      return false
    }
    if (issuePriorityFilter && issuePriorityFilter !== 'All' && r.severity !== issuePriorityFilter) {
      return false
    }
    return true
  })

  const total = filtered.length
  const openCount = filtered.filter(r => OPEN_STATUSES.includes(r.status)).length
  const inProgressCount = filtered.filter(
    r => r.status === 'Under Review' || r.status === 'In Progress'
  ).length
  const resolvedCount = filtered.filter(r => r.status === 'Resolved').length
  const resolutionPct = total > 0 ? +((resolvedCount / total) * 100).toFixed(1) : 0

  const columns = [
    { key: 'id', label: 'Issue Ref ID' },
    { key: 'category', label: 'Category' },
    { key: 'priority', label: 'Priority' },
    { key: 'submissionDate', label: 'Submitted' },
    { key: 'status', label: 'Current Status' },
    { key: 'resolutionDate', label: 'Resolution Date' },
    { key: 'adminRemarks', label: 'Admin Remarks' },
  ]

  const rows = filtered.map(r => {
    const subDate = r.createdAt ? toLocalDateStr(new Date(r.createdAt)) : 'N/A'
    let resDate = 'N/A'
    if (r.status === 'Resolved') {
      const resolvedEntry = (r.statusHistory || []).find(h => h.status === 'Resolved')
      const rawRes = resolvedEntry?.timestamp || r.updatedAt
      resDate = rawRes ? toLocalDateStr(new Date(rawRes)) : 'N/A'
    }

    return {
      id: r.id,
      category: r.category || 'Other',
      priority: r.severity || 'Medium',
      submissionDate: subDate,
      status: r.status || 'Submitted',
      resolutionDate: resDate,
      adminRemarks: r.adminResponse || '—',
    }
  })

  const byStatus = ALL_STATUSES.map(st => ({
    status: st,
    count: filtered.filter(r => r.status === st).length,
  })).filter(s => s.count > 0)

  return {
    reportType: 'issues',
    title: 'Issue Report',
    subtitle: 'Mess issue tickets, status breakdown, resolution rate, and admin remarks',
    dateBounds: bounds,
    isSnapshot: false,
    includeDemoData: false,
    hasDemoRecords: false,
    demoNotice: 'Reflects student issue tickets stored in plateSyncReports.',
    limitations: [
      'Student names, email addresses, room numbers, and uploaded complaint photos are intentionally excluded for privacy.',
    ],
    summaryCards: [
      { label: 'Total Issues', value: String(total), detail: 'In selected period' },
      { label: 'Open / In Progress', value: `${openCount} / ${inProgressCount}`, detail: 'Awaiting resolution' },
      { label: 'Resolved Issues', value: String(resolvedCount), detail: 'Completed tickets' },
      { label: 'Resolution Rate', value: total > 0 ? `${resolutionPct}%` : 'N/A', detail: 'Resolved / Total' },
    ],
    columns,
    rows,
    chartData: byStatus.length > 0
      ? {
          title: 'Issues by Status',
          type: 'bar',
          xKey: 'status',
          data: byStatus,
          series: [{ key: 'count', label: 'Tickets', color: '#138052' }],
        }
      : null,
    recordCount: rows.length,
  }
}

function buildFeedbackReport({ bounds, mealFilter, includeDemoData }) {
  const feedbackList = getFeedbackByDateRange({
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    includeDemo: includeDemoData,
  }).filter(f => matchesMealFilter(f.mealId, mealFilter))

  const hasDemoRecords = feedbackList.some(f => f.source === 'demo')
  const avg = calculateAverageRatings(feedbackList)
  const dist = calculateRatingDistribution(feedbackList)
  const mealWise = calculateMealWiseFeedback(feedbackList)

  const attendanceLogs = getAttendanceLogs().filter(
    l => inDateRange(l.date, bounds) && matchesMealFilter(l.mealId, mealFilter)
  )
  const participation = calculateFeedbackParticipation({
    feedbackList: feedbackList.filter(f => f.source !== 'demo'),
    attendanceLogs,
  })

  const columns = [
    { key: 'mealDate', label: 'Meal Date' },
    { key: 'meal', label: 'Meal Type' },
    { key: 'overallRating', label: 'Overall (1-5)', align: 'right' },
    { key: 'tasteRating', label: 'Taste', align: 'right' },
    { key: 'foodQualityRating', label: 'Quality', align: 'right' },
    { key: 'hygieneRating', label: 'Hygiene', align: 'right' },
    { key: 'portionSizeRating', label: 'Portion', align: 'right' },
    { key: 'comment', label: 'Written Feedback' },
    { key: 'submittedAt', label: 'Submission Date' },
    ...(includeDemoData ? [{ key: 'dataSource', label: 'Data Source' }] : []),
  ]

  const rows = feedbackList.map(fb => ({
    mealDate: fb.mealDate,
    meal: normalizeMealName(fb.mealId),
    overallRating: fb.overallRating,
    tasteRating: fb.tasteRating,
    foodQualityRating: fb.foodQualityRating,
    hygieneRating: fb.hygieneRating,
    portionSizeRating: fb.portionSizeRating,
    comment: fb.comment || '—',
    submittedAt: fb.createdAt ? toLocalDateStr(new Date(fb.createdAt)) : 'N/A',
    dataSource: fb.source === 'demo' ? 'Demo' : 'Student',
  }))

  const starDistSummary = dist.stars.map(s => `${s.star}★:${s.count}`).join(', ')
  const catAvgSummary = avg.categoryAverages.map(c => `${c.category}: ${c.avg}`).join(' | ')

  return {
    reportType: 'feedback',
    title: 'Meal Feedback Report',
    subtitle: 'Student satisfaction ratings, category averages, star distribution, and written reviews',
    dateBounds: bounds,
    isSnapshot: false,
    includeDemoData,
    hasDemoRecords,
    demoNotice: getDemoNotice(includeDemoData, hasDemoRecords),
    limitations: [
      'Student names, emails, and roll numbers are excluded from Meal Feedback Reports for privacy.',
      avg.count > 0
        ? `Category averages — ${catAvgSummary}. Star distribution — ${starDistSummary}.`
        : 'No feedback submissions matched the selected filters.',
    ],
    summaryCards: [
      {
        label: 'Average Overall Rating',
        value: avg.overallAvg !== null ? `${avg.overallAvg} / 5` : 'N/A',
        detail: `${avg.count} submission(s)`,
      },
      {
        label: 'Positive / Negative',
        value:
          dist.positivePercent !== null
            ? `${dist.positivePercent}% / ${dist.negativePercent}%`
            : 'N/A',
        detail: `${dist.positiveCount} pos · ${dist.neutralCount} neu · ${dist.negativeCount} neg`,
      },
      {
        label: 'Participation Rate',
        value: participation.participationRate !== null ? `${participation.participationRate}%` : 'N/A',
        detail: `${participation.feedbackCount} / ${participation.attendedCount} attended`,
      },
      {
        label: 'Highest / Lowest Meal',
        value:
          mealWise.highestRatedMeal && mealWise.lowestRatedMeal
            ? `${mealWise.highestRatedMeal.mealName} / ${mealWise.lowestRatedMeal.mealName}`
            : 'N/A',
        detail: mealWise.highestRatedMeal
          ? `${mealWise.highestRatedMeal.overallAvg}★ vs ${mealWise.lowestRatedMeal.overallAvg}★`
          : 'Insufficient data',
      },
    ],
    columns,
    rows,
    chartData: mealWise.meals.some(m => m.hasData)
      ? {
          title: 'Meal-Wise Average Rating (1-5)',
          type: 'bar',
          xKey: 'mealName',
          data: mealWise.meals,
          series: [{ key: 'overallAvg', label: 'Avg Rating', color: '#138052' }],
        }
      : null,
    recordCount: rows.length,
  }
}

function buildBeyondThePlateReport({
  bounds,
  mealFilter,
  partnerFilter = 'All',
  partnerCategoryFilter = 'All',
  donationStatusFilter = 'All',
  includeDemoData,
}) {
  if (includeDemoData) {
    ensureBeyondDemoSeeded()
  }

  const allBatches = getSurplusBatches(includeDemoData).filter(b => {
    if (!b.mealDate || b.mealDate < bounds.startDate || b.mealDate > bounds.endDate) return false
    if (mealFilter !== 'All' && String(b.mealType || '').toLowerCase() !== mealFilter.toLowerCase()) {
      return false
    }
    return true
  })

  const allDonations = getDonationRecords(includeDemoData).filter(d => {
    if (!d.mealDate || d.mealDate < bounds.startDate || d.mealDate > bounds.endDate) return false
    if (mealFilter !== 'All' && String(d.mealType || '').toLowerCase() !== mealFilter.toLowerCase()) {
      return false
    }
    if (partnerFilter !== 'All' && d.partnerId !== partnerFilter) return false
    if (partnerCategoryFilter !== 'All' && d.partnerCategory !== partnerCategoryFilter) return false
    if (donationStatusFilter !== 'All' && d.lifecycleStatus !== donationStatusFilter) return false
    return true
  })

  const delivered = allDonations.filter(d => d.lifecycleStatus === 'Delivered')
  const registeredKg = +allBatches.reduce((s, b) => s + (Number(b.totalQuantityKg) || 0), 0).toFixed(1)
  const confirmedDonatedKg = +delivered
    .reduce((s, d) => s + (Number(d.deliveredKg || d.quantityKg) || 0), 0)
    .toFixed(1)
  const discardedKg = +allBatches.reduce((s, b) => s + (Number(b.discardedKg) || 0), 0).toFixed(1)
  const pendingKg = +allBatches
    .reduce((s, b) => s + (Number(b.reservedKg || 0) + Number(b.acceptedKg || 0)), 0)
    .toFixed(1)
  const rescueRate =
    registeredKg > 0 ? +Math.min(100, (confirmedDonatedKg / registeredKg) * 100).toFixed(1) : null
  const estimatedMealEquivalents =
    confirmedDonatedKg > 0 ? Math.round(confirmedDonatedKg / AVG_MEAL_EQUIVALENT_KG) : 0

  const partnerIds = new Set(delivered.map(d => d.partnerId).filter(Boolean))
  const hasDemoRecords =
    allBatches.some(b => b.source === 'demo') || allDonations.some(d => d.source === 'demo')

  // Meal-wise summary for chart
  const mealChartData = MEAL_TYPES.map(m => {
    const mBatches = allBatches.filter(b => String(b.mealType || '').toLowerCase() === m.id)
    const mDelivered = delivered.filter(d => String(d.mealType || '').toLowerCase() === m.id)
    return {
      mealName: m.name,
      registeredKg: +mBatches.reduce((s, b) => s + (Number(b.totalQuantityKg) || 0), 0).toFixed(1),
      donatedKg: +mDelivered
        .reduce((s, d) => s + (Number(d.deliveredKg || d.quantityKg) || 0), 0)
        .toFixed(1),
    }
  })

  const columns = [
    { key: 'id', label: 'Donation ID' },
    { key: 'mealDate', label: 'Meal Date' },
    { key: 'mealType', label: 'Meal' },
    { key: 'partnerName', label: 'Recipient Partner' },
    { key: 'partnerCategory', label: 'Category' },
    { key: 'allocatedKg', label: 'Allocated (kg)' },
    { key: 'acceptedKg', label: 'Accepted (kg)' },
    { key: 'deliveredKg', label: 'Delivered (kg)' },
    { key: 'lifecycleStatus', label: 'Status' },
    { key: 'itemsSummary', label: 'Food Items' },
    { key: 'dataSource', label: 'Data Source' },
  ]

  const rows = allDonations.map(d => ({
    id: d.id,
    mealDate: d.mealDate,
    mealType: d.mealType,
    partnerName: d.partnerName,
    partnerCategory: d.partnerCategory,
    allocatedKg: Number(d.allocatedKg || d.quantityKg || 0),
    acceptedKg: Number(d.acceptedKg || 0),
    deliveredKg: Number(d.deliveredKg || 0),
    lifecycleStatus: d.lifecycleStatus,
    itemsSummary: Array.isArray(d.items)
      ? d.items.map(i => `${i.foodName} (${i.deliveredKg || i.allocatedKg} kg)`).join(', ')
      : 'N/A',
    dataSource: d.source === 'demo' ? 'Demo' : 'Actual',
  }))

  return {
    reportType: 'beyond_the_plate',
    title: 'Beyond the Plate — Surplus Redistribution Report',
    subtitle: 'Surplus food batches, confirmed deliveries, partner contributions, and lifecycle tracking',
    dateBounds: bounds,
    isSnapshot: false,
    includeDemoData,
    hasDemoRecords,
    demoNotice: getDemoNotice(includeDemoData, hasDemoRecords),
    limitations: [
      `Estimated meal equivalents use ${AVG_MEAL_EQUIVALENT_KG} kg per meal equivalent as a planning estimate — not verified people fed.`,
      'Private partner contact details, internal staff notes, and delivery attachments are excluded from exports by default.',
      'Delivery confirmations are recorded locally by mess admins in browser localStorage without independent third-party verification.',
    ],
    summaryCards: [
      { label: 'Registered Surplus', value: `${registeredKg} kg`, detail: `${allBatches.length} batch(es)` },
      { label: 'Confirmed Donated', value: `${confirmedDonatedKg} kg`, detail: `${delivered.length} delivered` },
      { label: 'Participating Partners', value: `${partnerIds.size}`, detail: 'With confirmed deliveries' },
      { label: 'Est. Meal Equivalents', value: `${estimatedMealEquivalents}`, detail: `At ${AVG_MEAL_EQUIVALENT_KG} kg/meal` },
      { label: 'Food Rescue Rate', value: rescueRate !== null ? `${rescueRate}%` : 'N/A', detail: 'Delivered / registered surplus' },
      { label: 'Pending / Discarded', value: `${pendingKg} / ${discardedKg} kg`, detail: 'In-flight vs. expired/unsuitable' },
    ],
    columns,
    rows,
    chartData: mealChartData.some(m => m.registeredKg > 0 || m.donatedKg > 0)
      ? {
          title: 'Meal-Wise Surplus Registered vs. Confirmed Donated (kg)',
          type: 'bar',
          xKey: 'mealName',
          data: mealChartData,
          series: [
            { key: 'registeredKg', label: 'Registered (kg)', color: '#64748b' },
            { key: 'donatedKg', label: 'Donated (kg)', color: '#138052' },
          ],
        }
      : null,
    recordCount: rows.length,
  }
}

function buildComprehensiveReport(params) {
  const booking = buildBookingReport(params)
  const attendance = buildAttendanceReport(params)
  const waste = buildWasteReport(params)
  const sustainability = buildSustainabilityReport(params)
  const inventory = buildInventoryReport(params)
  const transactions = buildStockTransactionReport(params)
  const mealConsumption = buildMealConsumptionReport(params)
  const issues = buildIssueReport(params)
  const feedback = buildFeedbackReport(params)
  const beyond = buildBeyondThePlateReport(params)

  const hasDemoRecords =
    booking.hasDemoRecords ||
    attendance.hasDemoRecords ||
    waste.hasDemoRecords ||
    feedback.hasDemoRecords ||
    beyond.hasDemoRecords

  const allLimitations = Array.from(
    new Set([
      ...booking.limitations,
      ...attendance.limitations,
      ...inventory.limitations,
      ...sustainability.limitations,
      ...issues.limitations,
      ...feedback.limitations,
      ...beyond.limitations,
    ])
  )

  const sections = [
    { id: 'booking', title: '2. Meal Booking Statistics', ...booking },
    { id: 'attendance', title: '3. Attendance Statistics', ...attendance },
    { id: 'waste', title: '4. Food Waste Analysis', ...waste },
    { id: 'sustainability', title: '5. Sustainability Metrics', ...sustainability },
    { id: 'inventory', title: '6. Current Inventory Snapshot', ...inventory },
    { id: 'transactions', title: '7. Stock Movement Summary', ...transactions },
    { id: 'meal_consumption', title: '8. Meal-Wise Ingredient Consumption', ...mealConsumption },
    { id: 'issues', title: '9. Issue Resolution Statistics', ...issues },
    { id: 'feedback', title: '10. Meal Feedback & Satisfaction', ...feedback },
    { id: 'beyond_the_plate', title: '11. Beyond the Plate (Surplus Redistribution)', ...beyond },
  ]

  const totalRecordCount = sections.reduce((sum, sec) => sum + sec.recordCount, 0)

  return {
    reportType: 'comprehensive',
    title: 'Comprehensive Mess Operations Report',
    subtitle: 'Combined executive summary across bookings, attendance, waste, sustainability, inventory, and issues',
    dateBounds: params.bounds,
    isSnapshot: false,
    includeDemoData: params.includeDemoData,
    hasDemoRecords,
    demoNotice: getDemoNotice(params.includeDemoData, hasDemoRecords),
    limitations: allLimitations,
    summaryCards: [
      { label: 'Confirmed Bookings', value: booking.summaryCards[0].value, detail: 'Period total' },
      { label: 'Attendance Rate', value: attendance.summaryCards[2].value, detail: `${attendance.summaryCards[1].value} served` },
      { label: 'Food Waste Rate', value: waste.summaryCards[1].value, detail: `${waste.summaryCards[0].value} cooked` },
      { label: 'Inventory Value (Snapshot)', value: inventory.summaryCards[1].value, detail: `${inventory.summaryCards[0].value} active items` },
      { label: 'Stock Transactions', value: transactions.summaryCards[0].value, detail: `${mealConsumption.summaryCards[0].value} meal batches` },
      { label: 'Issue Resolution', value: issues.summaryCards[3].value, detail: `${issues.summaryCards[2].value} of ${issues.summaryCards[0].value} resolved` },
      { label: 'Surplus Rescued', value: beyond.summaryCards[1].value, detail: `${beyond.summaryCards[3].value} est. meal eq.` },
    ],
    columns: [],
    rows: [],
    sections,
    chartData: waste.chartData || attendance.chartData || inventory.chartData,
    recordCount: totalRecordCount,
  }
}

// ── Public Entry Point ───────────────────────────────────────────────────────

export function generateReportData({
  reportType = 'attendance',
  rangeKey = '7d',
  customStart = '',
  customEnd = '',
  mealFilter = 'All',
  categoryFilter = 'All',
  stockStatusFilter = 'All',
  transactionTypeFilter = 'All',
  transactionSourceFilter = 'All',
  issueStatusFilter = 'All',
  issuePriorityFilter = 'All',
  partnerFilter = 'All',
  partnerCategoryFilter = 'All',
  donationStatusFilter = 'All',
  includeDemoData = false,
  now = new Date(),
} = {}) {
  const bounds = getReportDateBounds(rangeKey, customStart, customEnd, now)
  const params = {
    bounds,
    mealFilter,
    categoryFilter,
    stockStatusFilter,
    transactionTypeFilter,
    transactionSourceFilter,
    issueStatusFilter,
    issuePriorityFilter,
    partnerFilter,
    partnerCategoryFilter,
    donationStatusFilter,
    includeDemoData: Boolean(includeDemoData),
  }

  let report
  switch (reportType) {
    case 'booking':
      report = buildBookingReport(params)
      break
    case 'attendance':
      report = buildAttendanceReport(params)
      break
    case 'waste':
      report = buildWasteReport(params)
      break
    case 'inventory':
      report = buildInventoryReport(params)
      break
    case 'transactions':
      report = buildStockTransactionReport(params)
      break
    case 'meal_consumption':
      report = buildMealConsumptionReport(params)
      break
    case 'sustainability':
      report = buildSustainabilityReport(params)
      break
    case 'issues':
      report = buildIssueReport(params)
      break
    case 'feedback':
      report = buildFeedbackReport(params)
      break
    case 'beyond_the_plate':
      report = buildBeyondThePlateReport(params)
      break
    case 'comprehensive':
      report = buildComprehensiveReport(params)
      break
    default:
      report = buildAttendanceReport(params)
      break
  }

  return {
    ...report,
    generatedAt: now.toISOString(),
    appliedFilters: {
      rangeKey,
      mealFilter,
      categoryFilter,
      stockStatusFilter,
      transactionTypeFilter,
      transactionSourceFilter,
      issueStatusFilter,
      issuePriorityFilter,
      includeDemoData: Boolean(includeDemoData),
    },
  }
}

export {
  ALL_STATUSES,
  SEVERITIES,
  INVENTORY_CATEGORIES,
  TRANSACTION_TYPES,
  PARTNER_CATEGORIES,
  DONATION_LIFECYCLE_STATUSES,
  getAllPartners,
}

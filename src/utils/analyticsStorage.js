// ─── Advanced Analytics Storage & Calculation Utility ────────────────────────
// Centralizes localStorage persistence, validation, date-range filtering,
// meal performance, food waste tracking, historical trends, and sustainability
// estimates for the PlateSync Admin Analytics module.
// ---------------------------------------------------------------------------

import {
  DEFAULT_BOOKINGS,
  DEFAULT_HISTORICAL_ATTENDANCE,
} from './attendanceStorage'
import { getConfirmedBookings } from './bookingStorage'
import {
  AVG_MEAL_EQUIVALENT_KG,
  ensureBeyondDemoSeeded,
  getDonationRecords,
  getSurplusBatches,
} from './donationStorage'
import { DEFAULT_MEALS } from './menuStorage'

const WASTE_RECORDS_KEY = 'plateSyncWasteRecords'
const ATTENDANCE_LOGS_KEY = 'plateSyncAttendanceLogs'
const DAILY_SESSIONS_KEY = 'plateSyncDailySessions'
const ANALYTICS_PREFS_KEY = 'plateSyncAnalyticsPrefs'

export const MEAL_TYPES = [
  { id: 'breakfast', name: 'Breakfast' },
  { id: 'lunch', name: 'Lunch' },
  { id: 'snacks', name: 'Snacks' },
  { id: 'dinner', name: 'Dinner' },
]

// Pre-PlateSync baseline daily waste from DEFAULT_MEALS (60 + 60 + 14 + 60 = 194 kg/day)
export const BASELINE_MEAL_WASTE_KG = DEFAULT_MEALS.reduce((acc, m) => {
  const parsed = parseFloat(m.waste)
  acc[m.id] = Number.isFinite(parsed) ? parsed : 0
  return acc
}, {})

export const BASELINE_DAILY_WASTE_KG = Object.values(BASELINE_MEAL_WASTE_KG).reduce(
  (sum, val) => sum + val,
  0
)

// Standard estimation factors (explicitly disclosed in Sustainability UI)
export const SUSTAINABILITY_ASSUMPTIONS = {
  co2PerKgWaste: 2.5, // kg CO2e per kg of food waste (FAO/WRAP estimate)
  waterLitersPerKgWaste: 1000, // liters of water footprint per kg of food
  avgMealWeightKg: 0.45, // average plated meal weight in kg
  baselineDailyWasteKg: BASELINE_DAILY_WASTE_KG,
}

// ── Date Helpers (Consistent Local YYYY-MM-DD) ───────────────────────────────

export function toLocalDateStr(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return toLocalDateStr(new Date())
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseLocalDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return null
  }
  const [y, m, d] = dateStr.split('-').map(Number)
  const parsed = new Date(y, m - 1, d)
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null
  }
  return parsed
}

export function getWeekStartStr(dateStr) {
  const d = parseLocalDate(dateStr)
  if (!d) return dateStr
  const day = d.getDay()
  const diffToMonday = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diffToMonday)
  return toLocalDateStr(d)
}

export function formatShortDate(dateStr) {
  const d = parseLocalDate(dateStr)
  if (!d) return dateStr
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// ── Safe localStorage Helpers ────────────────────────────────────────────────

function readStorageArray(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // silently ignore storage quota / privacy mode errors
  }
}

export function getAnalyticsPrefs() {
  try {
    const raw = localStorage.getItem(ANALYTICS_PREFS_KEY)
    if (!raw) return { includeDemoData: true }
    const parsed = JSON.parse(raw)
    return {
      includeDemoData: parsed?.includeDemoData !== false,
    }
  } catch {
    return { includeDemoData: true }
  }
}

export function saveAnalyticsPrefs(prefs) {
  writeStorage(ANALYTICS_PREFS_KEY, {
    includeDemoData: prefs?.includeDemoData !== false,
  })
}

// ── Deterministic Demo Data Seeding (Explicitly Tagged `source: 'demo'`) ─────

function buildDemoSeedData(days = 30, now = new Date()) {
  const sessions = []
  const wasteRecords = []

  // Typical cooked kg per meal in hostel mess
  const typicalCookedKg = {
    breakfast: 95,
    lunch: 140,
    snacks: 48,
    dinner: 120,
  }

  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(now)
    d.setDate(d.getDate() - offset)
    const dateStr = toLocalDateStr(d)
    const dayOfWeek = d.getDay() // 0 Sun .. 6 Sat
    const weekendFactor = dayOfWeek === 0 || dayOfWeek === 6 ? 0.92 : 1.0

    MEAL_TYPES.forEach((meal, mealIdx) => {
      // Deterministic wave so numbers vary naturally across days without Math.random()
      const wave = Math.sin((offset + 1) * 0.7 + mealIdx * 1.3)
      const baseBookings = DEFAULT_BOOKINGS[meal.id] || 150
      const bookings = Math.max(
        20,
        Math.round(baseBookings * weekendFactor + wave * 12)
      )

      const histArr = DEFAULT_HISTORICAL_ATTENDANCE[meal.id] || [150]
      const histAvg = histArr.reduce((a, b) => a + b, 0) / histArr.length
      const baseRate = Math.min(0.96, Math.max(0.78, histAvg / baseBookings))
      const actualAttendance = Math.min(
        bookings,
        Math.max(10, Math.round(bookings * (baseRate + wave * 0.03)))
      )

      sessions.push({
        id: `demo_sess_${dateStr}_${meal.id}`,
        date: dateStr,
        mealId: meal.id,
        bookings,
        actualAttendance,
        source: 'demo',
      })

      // Waste gradually improves in more recent days (smaller offset = more recent)
      const improvementFactor = 1 - ((days - 1 - offset) / days) * 0.18
      const baseCooked = typicalCookedKg[meal.id] || 80
      const foodCookedKg = +(baseCooked * weekendFactor + wave * 4).toFixed(1)
      const baselineWaste = BASELINE_MEAL_WASTE_KG[meal.id] || 30
      // Seeded waste is realistic (~65-75% of old baseline) and improves slightly over time
      const rawWasted = baselineWaste * 0.68 * improvementFactor + wave * 2.2
      const foodWastedKg = +Math.min(
        foodCookedKg * 0.45,
        Math.max(3, rawWasted)
      ).toFixed(1)
      const foodConsumedKg = +(foodCookedKg - foodWastedKg).toFixed(1)
      const wastePercent = +((foodWastedKg / foodCookedKg) * 100).toFixed(1)
      const utilizationPercent = +(100 - wastePercent).toFixed(1)

      wasteRecords.push({
        id: `demo_waste_${dateStr}_${meal.id}`,
        date: dateStr,
        mealId: meal.id,
        foodCookedKg,
        foodWastedKg,
        foodConsumedKg,
        wastePercent,
        utilizationPercent,
        notes: 'Seeded historical demo record',
        source: 'demo',
        createdAt: d.toISOString(),
      })
    })
  }

  return { sessions, wasteRecords }
}

function ensureSeededData() {
  const existingWaste = readStorageArray(WASTE_RECORDS_KEY)
  const existingSessions = readStorageArray(DAILY_SESSIONS_KEY)

  if (existingWaste === null || existingSessions === null) {
    const seed = buildDemoSeedData(30, new Date())
    if (existingWaste === null) {
      writeStorage(WASTE_RECORDS_KEY, seed.wasteRecords)
    }
    if (existingSessions === null) {
      writeStorage(DAILY_SESSIONS_KEY, seed.sessions)
    }
  }
}

export function resetDemoAnalyticsData() {
  const currentWaste = (readStorageArray(WASTE_RECORDS_KEY) || []).filter(
    r => r.source !== 'demo'
  )
  const currentSessions = (readStorageArray(DAILY_SESSIONS_KEY) || []).filter(
    s => s.source !== 'demo'
  )
  const seed = buildDemoSeedData(30, new Date())
  writeStorage(WASTE_RECORDS_KEY, [...currentWaste, ...seed.wasteRecords])
  writeStorage(DAILY_SESSIONS_KEY, [...currentSessions, ...seed.sessions])
}

// ── Waste Records CRUD & Validation ──────────────────────────────────────────

export function getWasteRecords(includeDemo = true) {
  ensureSeededData()
  const all = readStorageArray(WASTE_RECORDS_KEY) || []
  const filtered = includeDemo ? all : all.filter(r => r.source !== 'demo')
  return filtered.sort((a, b) => b.date.localeCompare(a.date))
}

export function addWasteRecord({ date, mealId, foodCookedKg, foodWastedKg, notes = '' }) {
  ensureSeededData()

  const validMeal = MEAL_TYPES.some(m => m.id === mealId)
  if (!validMeal) {
    return { success: false, error: 'Please select a valid meal type.' }
  }

  if (!parseLocalDate(date)) {
    return { success: false, error: 'Please enter a valid date (YYYY-MM-DD).' }
  }

  const cooked = Number(foodCookedKg)
  const wasted = Number(foodWastedKg)

  if (!Number.isFinite(cooked) || cooked < 0) {
    return { success: false, error: 'Food cooked must be a non-negative number.' }
  }
  if (!Number.isFinite(wasted) || wasted < 0) {
    return { success: false, error: 'Food wasted must be a non-negative number.' }
  }
  if (wasted > cooked) {
    return {
      success: false,
      error: 'Food wasted cannot exceed the quantity of food cooked.',
    }
  }

  const roundedCooked = +cooked.toFixed(2)
  const roundedWasted = +wasted.toFixed(2)
  const foodConsumedKg = +(roundedCooked - roundedWasted).toFixed(2)
  const wastePercent =
    roundedCooked > 0 ? +((roundedWasted / roundedCooked) * 100).toFixed(1) : 0
  const utilizationPercent =
    roundedCooked > 0 ? +((foodConsumedKg / roundedCooked) * 100).toFixed(1) : 0

  const record = {
    id: `waste_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date,
    mealId,
    foodCookedKg: roundedCooked,
    foodWastedKg: roundedWasted,
    foodConsumedKg,
    wastePercent,
    utilizationPercent,
    notes: String(notes || '').trim(),
    source: 'admin',
    createdAt: new Date().toISOString(),
  }

  const existing = readStorageArray(WASTE_RECORDS_KEY) || []
  writeStorage(WASTE_RECORDS_KEY, [record, ...existing])

  return { success: true, record }
}

export function deleteWasteRecord(id) {
  const existing = readStorageArray(WASTE_RECORDS_KEY) || []
  const next = existing.filter(r => r.id !== id)
  writeStorage(WASTE_RECORDS_KEY, next)
  return next
}

// ── Persistent Student Attendance Check-in & Sessions ────────────────────────

export function getDailySessions(includeDemo = true) {
  ensureSeededData()
  const all = readStorageArray(DAILY_SESSIONS_KEY) || []
  const filtered = includeDemo ? all : all.filter(s => s.source !== 'demo')
  return filtered.sort((a, b) => b.date.localeCompare(a.date))
}

export function getAttendanceLogs({ date, mealId } = {}) {
  const logs = readStorageArray(ATTENDANCE_LOGS_KEY) || []
  return logs.filter(log => {
    if (date && log.date !== date) return false
    if (mealId && log.mealId !== mealId) return false
    return true
  })
}

export function recordStudentAttendance({
  rollNo,
  mealId,
  date = toLocalDateStr(new Date()),
}) {
  ensureSeededData()

  const cleanRoll = String(rollNo || '').trim()
  if (!cleanRoll) {
    return { success: false, error: 'Please enter a valid student roll number.' }
  }
  if (!MEAL_TYPES.some(m => m.id === mealId)) {
    return { success: false, error: 'Please select a valid meal session.' }
  }
  if (!parseLocalDate(date)) {
    return { success: false, error: 'Invalid attendance date.' }
  }

  const logs = readStorageArray(ATTENDANCE_LOGS_KEY) || []
  const normalizedRoll = cleanRoll.toLowerCase()

  const duplicate = logs.some(
    l =>
      l.date === date &&
      l.mealId === mealId &&
      String(l.rollNo || '').trim().toLowerCase() === normalizedRoll
  )

  if (duplicate) {
    return {
      success: false,
      duplicate: true,
      error: `Student ${cleanRoll} is already marked attended for ${mealId} on ${date}.`,
    }
  }

  const confirmedForSession = getConfirmedBookings({ mealDate: date, mealId })
  const matchedBooking = confirmedForSession.find(
    b => b.studentRollNo && b.studentRollNo.toLowerCase() === normalizedRoll
  )

  const newLog = {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date,
    mealId,
    rollNo: cleanRoll,
    bookingStatus: matchedBooking ? 'booked' : 'walk-in',
    bookingId: matchedBooking ? matchedBooking.id : null,
    timestamp: new Date().toISOString(),
    source: 'admin',
  }

  const updatedLogs = [newLog, ...logs]
  writeStorage(ATTENDANCE_LOGS_KEY, updatedLogs)

  // Count total, booked, and walk-in admin-marked logs for this (date, mealId)
  const sessionLogs = updatedLogs.filter(l => l.date === date && l.mealId === mealId)
  const sessionLogsCount = sessionLogs.length
  const bookedAttendanceCount = sessionLogs.filter(l => l.bookingStatus === 'booked').length
  const walkInAttendanceCount = sessionLogs.filter(l => l.bookingStatus !== 'booked').length

  // Update or create an admin-sourced session snapshot for this date + mealId
  const sessions = readStorageArray(DAILY_SESSIONS_KEY) || []
  const adminIdx = sessions.findIndex(
    s => s.date === date && s.mealId === mealId && s.source === 'admin'
  )

  const confirmedCount = confirmedForSession.length
  if (adminIdx >= 0) {
    sessions[adminIdx] = {
      ...sessions[adminIdx],
      bookings: confirmedCount,
      actualAttendance: sessionLogsCount,
      bookedAttendanceCount,
      walkInAttendanceCount,
      snapshotAt: new Date().toISOString(),
    }
  } else {
    // Replace any demo session for that exact date+mealId when admin begins live tracking
    const filteredSessions = sessions.filter(
      s => !(s.date === date && s.mealId === mealId && s.source === 'demo')
    )
    filteredSessions.unshift({
      id: `admin_sess_${date}_${mealId}`,
      date,
      mealId,
      bookings: confirmedCount,
      actualAttendance: sessionLogsCount,
      bookedAttendanceCount,
      walkInAttendanceCount,
      snapshotAt: new Date().toISOString(),
      source: 'admin',
    })
    writeStorage(DAILY_SESSIONS_KEY, filteredSessions)
    return {
      success: true,
      log: newLog,
      sessionCount: sessionLogsCount,
    }
  }

  writeStorage(DAILY_SESSIONS_KEY, sessions)
  return {
    success: true,
    log: newLog,
    sessionCount: sessionLogsCount,
  }
}

// ── Date-Range Filtering ─────────────────────────────────────────────────────

export function getDateRangeBounds(rangeKey, customStart, customEnd, now = new Date()) {
  const todayStr = toLocalDateStr(now)
  const todayDate = parseLocalDate(todayStr)

  switch (rangeKey) {
    case 'today':
      return { startDate: todayStr, endDate: todayStr, label: 'Today' }
    case '7d': {
      const start = new Date(todayDate)
      start.setDate(start.getDate() - 6)
      return { startDate: toLocalDateStr(start), endDate: todayStr, label: 'Last 7 Days' }
    }
    case '30d': {
      const start = new Date(todayDate)
      start.setDate(start.getDate() - 29)
      return { startDate: toLocalDateStr(start), endDate: todayStr, label: 'Last 30 Days' }
    }
    case 'month': {
      const start = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1)
      return { startDate: toLocalDateStr(start), endDate: todayStr, label: 'This Month' }
    }
    case 'custom': {
      const validStart = parseLocalDate(customStart) ? customStart : todayStr
      const validEnd = parseLocalDate(customEnd) ? customEnd : todayStr
      const [s, e] = validStart <= validEnd ? [validStart, validEnd] : [validEnd, validStart]
      return { startDate: s, endDate: e, label: `${s} to ${e}` }
    }
    default:
      return { startDate: todayStr, endDate: todayStr, label: 'Today' }
  }
}

export function filterRecordsByDateRange(records, rangeKey, customStart, customEnd, now = new Date()) {
  if (!Array.isArray(records)) return []
  const { startDate, endDate } = getDateRangeBounds(rangeKey, customStart, customEnd, now)
  return records.filter(r => r?.date && r.date >= startDate && r.date <= endDate)
}

// ── Analytics Aggregations ───────────────────────────────────────────────────

export function calculateAnalyticsKPIs({
  sessions = [],
  wasteRecords = [],
  bookings = null,
  attendanceLogs = null,
  includeDemoData = true,
}) {
  const sessionBookings = sessions.reduce((sum, s) => sum + (Number(s.bookings) || 0), 0)
  const confirmedFromStore = Array.isArray(bookings)
    ? bookings.filter(b => b.status === 'confirmed').length
    : null
  const cancelledBookings = Array.isArray(bookings)
    ? bookings.filter(b => b.status === 'cancelled').length
    : 0

  // When demo data is excluded and bookingStorage records exist, use genuine confirmed bookings
  const totalBookings =
    !includeDemoData && confirmedFromStore !== null
      ? Math.max(confirmedFromStore, sessionBookings)
      : sessionBookings

  const actualAttendance = sessions.reduce(
    (sum, s) => sum + (Number(s.actualAttendance) || 0),
    0
  )
  const attendancePercent =
    totalBookings > 0 ? +((actualAttendance / totalBookings) * 100).toFixed(1) : 0

  const walkInCount = Array.isArray(attendanceLogs)
    ? attendanceLogs.filter(l => l.bookingStatus === 'walk-in').length
    : sessions.reduce((sum, s) => sum + (Number(s.walkInAttendanceCount) || 0), 0)

  // Compute no-shows only for completed past sessions (date < today) with bookings > 0
  const todayStr = toLocalDateStr(new Date())
  const completedSessions = sessions.filter(s => s.date && s.date < todayStr && Number(s.bookings) > 0)
  const noShowCount =
    completedSessions.length > 0
      ? completedSessions.reduce((sum, s) => {
          const attendedBooked =
            s.bookedAttendanceCount !== undefined
              ? Number(s.bookedAttendanceCount)
              : Number(s.actualAttendance) || 0
          return sum + Math.max(0, Number(s.bookings) - attendedBooked)
        }, 0)
      : null

  const totalFoodCookedKg = +wasteRecords
    .reduce((sum, w) => sum + (Number(w.foodCookedKg) || 0), 0)
    .toFixed(1)
  const totalFoodWastedKg = +wasteRecords
    .reduce((sum, w) => sum + (Number(w.foodWastedKg) || 0), 0)
    .toFixed(1)
  const foodWastePercent =
    totalFoodCookedKg > 0
      ? +((totalFoodWastedKg / totalFoodCookedKg) * 100).toFixed(1)
      : 0

  const adminRecordCount =
    sessions.filter(s => s.source === 'admin').length +
    wasteRecords.filter(w => w.source === 'admin').length +
    (Array.isArray(bookings) ? bookings.length : 0)
  const demoRecordCount =
    sessions.filter(s => s.source === 'demo').length +
    wasteRecords.filter(w => w.source === 'demo').length

  return {
    totalBookings,
    cancelledBookings,
    actualAttendance,
    attendancePercent,
    walkInCount,
    noShowCount,
    totalFoodCookedKg,
    totalFoodWastedKg,
    foodWastePercent,
    adminRecordCount,
    demoRecordCount,
  }
}

export function calculateMealPerformance(sessions = []) {
  const byMeal = MEAL_TYPES.map(meal => {
    const mealSessions = sessions.filter(s => s.mealId === meal.id)
    const bookings = mealSessions.reduce((sum, s) => sum + (Number(s.bookings) || 0), 0)
    const attendance = mealSessions.reduce(
      (sum, s) => sum + (Number(s.actualAttendance) || 0),
      0
    )
    const attendanceRate =
      bookings > 0 ? +((attendance / bookings) * 100).toFixed(1) : 0

    return {
      mealId: meal.id,
      mealName: meal.name,
      bookings,
      attendance,
      attendanceRate,
      sessionCount: mealSessions.length,
    }
  })

  const activeMeals = byMeal.filter(m => m.bookings > 0 || m.attendance > 0)
  let mostPopularMeal = null
  let leastPopularMeal = null

  if (activeMeals.length > 0) {
    mostPopularMeal = [...activeMeals].sort((a, b) => b.attendance - a.attendance)[0]
    leastPopularMeal = [...activeMeals].sort((a, b) => a.attendance - b.attendance)[0]
  }

  return {
    meals: byMeal,
    mostPopularMeal,
    leastPopularMeal,
  }
}

export function calculateWasteAnalytics(wasteRecords = []) {
  const byMeal = MEAL_TYPES.map(meal => {
    const records = wasteRecords.filter(w => w.mealId === meal.id)
    const cookedKg = +records.reduce((s, r) => s + (Number(r.foodCookedKg) || 0), 0).toFixed(1)
    const wastedKg = +records.reduce((s, r) => s + (Number(r.foodWastedKg) || 0), 0).toFixed(1)
    const consumedKg = +Math.max(0, cookedKg - wastedKg).toFixed(1)
    const wastePercent = cookedKg > 0 ? +((wastedKg / cookedKg) * 100).toFixed(1) : 0
    const utilizationPercent = cookedKg > 0 ? +((consumedKg / cookedKg) * 100).toFixed(1) : 0

    return {
      mealId: meal.id,
      mealName: meal.name,
      cookedKg,
      wastedKg,
      consumedKg,
      wastePercent,
      utilizationPercent,
      entryCount: records.length,
    }
  })

  // Daily waste trend
  const dailyMap = new Map()
  wasteRecords.forEach(r => {
    if (!r.date) return
    const cur = dailyMap.get(r.date) || { date: r.date, cookedKg: 0, wastedKg: 0, consumedKg: 0 }
    cur.cookedKg += Number(r.foodCookedKg) || 0
    cur.wastedKg += Number(r.foodWastedKg) || 0
    cur.consumedKg += Number(r.foodConsumedKg) || 0
    dailyMap.set(r.date, cur)
  })

  const dailyTrend = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(d => ({
      ...d,
      label: formatShortDate(d.date),
      cookedKg: +d.cookedKg.toFixed(1),
      wastedKg: +d.wastedKg.toFixed(1),
      consumedKg: +d.consumedKg.toFixed(1),
      wastePercent: d.cookedKg > 0 ? +((d.wastedKg / d.cookedKg) * 100).toFixed(1) : 0,
    }))

  // Weekly waste trend
  const weeklyMap = new Map()
  dailyTrend.forEach(d => {
    const wk = getWeekStartStr(d.date)
    const cur = weeklyMap.get(wk) || { weekStart: wk, cookedKg: 0, wastedKg: 0, consumedKg: 0 }
    cur.cookedKg += d.cookedKg
    cur.wastedKg += d.wastedKg
    cur.consumedKg += d.consumedKg
    weeklyMap.set(wk, cur)
  })

  const weeklyTrend = Array.from(weeklyMap.values())
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .map(w => ({
      ...w,
      label: `Wk ${formatShortDate(w.weekStart)}`,
      cookedKg: +w.cookedKg.toFixed(1),
      wastedKg: +w.wastedKg.toFixed(1),
      consumedKg: +w.consumedKg.toFixed(1),
      wastePercent: w.cookedKg > 0 ? +((w.wastedKg / w.cookedKg) * 100).toFixed(1) : 0,
    }))

  const totalCookedKg = +byMeal.reduce((s, m) => s + m.cookedKg, 0).toFixed(1)
  const totalWastedKg = +byMeal.reduce((s, m) => s + m.wastedKg, 0).toFixed(1)
  const totalConsumedKg = +Math.max(0, totalCookedKg - totalWastedKg).toFixed(1)
  const overallWastePercent =
    totalCookedKg > 0 ? +((totalWastedKg / totalCookedKg) * 100).toFixed(1) : 0

  // Insights
  const insights = []
  const mealsWithData = byMeal.filter(m => m.cookedKg > 0)
  if (mealsWithData.length > 0) {
    const highestWasteMeal = [...mealsWithData].sort((a, b) => b.wastePercent - a.wastePercent)[0]
    const lowestWasteMeal = [...mealsWithData].sort((a, b) => a.wastePercent - b.wastePercent)[0]
    insights.push(
      `${highestWasteMeal.mealName} has the highest waste rate at ${highestWasteMeal.wastePercent}% (${highestWasteMeal.wastedKg} kg wasted).`
    )
    if (lowestWasteMeal.mealId !== highestWasteMeal.mealId) {
      insights.push(
        `${lowestWasteMeal.mealName} achieves the best food utilization at ${lowestWasteMeal.utilizationPercent}%.`
      )
    }
  }
  if (dailyTrend.length >= 4) {
    const mid = Math.floor(dailyTrend.length / 2)
    const firstHalfAvg =
      dailyTrend.slice(0, mid).reduce((s, d) => s + d.wastePercent, 0) / mid
    const secondHalfAvg =
      dailyTrend.slice(mid).reduce((s, d) => s + d.wastePercent, 0) /
      (dailyTrend.length - mid)
    const delta = +(firstHalfAvg - secondHalfAvg).toFixed(1)
    if (delta > 0.5) {
      insights.push(
        `Waste percentage improved by ${delta} percentage points in the second half of this period.`
      )
    } else if (delta < -0.5) {
      insights.push(
        `Waste percentage rose by ${Math.abs(delta)} percentage points recently; consider tightening batch sizes.`
      )
    }
  }

  return {
    byMeal,
    dailyTrend,
    weeklyTrend,
    totalCookedKg,
    totalWastedKg,
    totalConsumedKg,
    overallWastePercent,
    insights,
  }
}

export function calculateHistoricalTrends({ sessions = [], wasteRecords = [] }) {
  const dailyMap = new Map()

  sessions.forEach(s => {
    if (!s.date) return
    const cur = dailyMap.get(s.date) || {
      date: s.date,
      bookings: 0,
      attendance: 0,
      cookedKg: 0,
      wastedKg: 0,
    }
    cur.bookings += Number(s.bookings) || 0
    cur.attendance += Number(s.actualAttendance) || 0
    dailyMap.set(s.date, cur)
  })

  wasteRecords.forEach(w => {
    if (!w.date) return
    const cur = dailyMap.get(w.date) || {
      date: w.date,
      bookings: 0,
      attendance: 0,
      cookedKg: 0,
      wastedKg: 0,
    }
    cur.cookedKg += Number(w.foodCookedKg) || 0
    cur.wastedKg += Number(w.foodWastedKg) || 0
    dailyMap.set(w.date, cur)
  })

  const daily = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(d => ({
      ...d,
      label: formatShortDate(d.date),
      cookedKg: +d.cookedKg.toFixed(1),
      wastedKg: +d.wastedKg.toFixed(1),
      attendanceRate: d.bookings > 0 ? +((d.attendance / d.bookings) * 100).toFixed(1) : 0,
    }))

  const weeklyMap = new Map()
  daily.forEach(d => {
    const wk = getWeekStartStr(d.date)
    const cur = weeklyMap.get(wk) || {
      weekStart: wk,
      bookings: 0,
      attendance: 0,
      cookedKg: 0,
      wastedKg: 0,
    }
    cur.bookings += d.bookings
    cur.attendance += d.attendance
    cur.cookedKg += d.cookedKg
    cur.wastedKg += d.wastedKg
    weeklyMap.set(wk, cur)
  })

  const weekly = Array.from(weeklyMap.values())
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .map(w => ({
      ...w,
      label: `Wk ${formatShortDate(w.weekStart)}`,
      cookedKg: +w.cookedKg.toFixed(1),
      wastedKg: +w.wastedKg.toFixed(1),
      attendanceRate: w.bookings > 0 ? +((w.attendance / w.bookings) * 100).toFixed(1) : 0,
    }))

  return { daily, weekly }
}

export function calculateBeyondAnalyticsIntegration({
  wasteRecords = [],
  startDate = '',
  endDate = '',
  includeDemoData = true,
} = {}) {
  if (includeDemoData) {
    ensureBeyondDemoSeeded()
  }

  const inRange = (dateStr) => {
    if (!dateStr) return false
    if (startDate && dateStr < startDate) return false
    if (endDate && dateStr > endDate) return false
    return true
  }

  const batches = getSurplusBatches(includeDemoData).filter(b => inRange(b.mealDate))
  const donations = getDonationRecords(includeDemoData).filter(d => inRange(d.mealDate))
  const delivered = donations.filter(d => d.lifecycleStatus === 'Delivered')

  const totalPreparedKg = +wasteRecords
    .reduce((sum, w) => sum + (Number(w.foodCookedKg) || 0), 0)
    .toFixed(1)
  const messWasteLoggedKg = +wasteRecords
    .reduce((sum, w) => sum + (Number(w.foodWastedKg) || 0), 0)
    .toFixed(1)
  const messConsumedKg = +Math.max(0, totalPreparedKg - messWasteLoggedKg).toFixed(1)

  const registeredSurplusKg = +batches
    .reduce((sum, b) => sum + (Number(b.totalQuantityKg) || 0), 0)
    .toFixed(1)
  const confirmedDonatedKg = +delivered
    .reduce((sum, d) => sum + (Number(d.deliveredKg || d.quantityKg) || 0), 0)
    .toFixed(1)
  const discardedSurplusKg = +batches
    .reduce((sum, b) => sum + (Number(b.discardedKg) || 0), 0)
    .toFixed(1)
  const pendingOrReservedKg = +batches
    .reduce((sum, b) => sum + (Number(b.reservedKg || 0) + Number(b.acceptedKg || 0)), 0)
    .toFixed(1)
  const remainingSurplusKg = +batches
    .reduce((sum, b) => sum + (Number(b.availableKg) || 0), 0)
    .toFixed(1)

  const surplusRescueRate =
    registeredSurplusKg > 0
      ? +Math.min(100, (confirmedDonatedKg / registeredSurplusKg) * 100).toFixed(1)
      : null

  // Double-counting guard: legacy wasteRecords derive messConsumedKg = cooked - wasted.
  // We cap (messConsumedKg + confirmedDonatedKg) at totalPreparedKg so utilization never exceeds 100%.
  const foodUtilizationPercent =
    totalPreparedKg > 0
      ? +((Math.min(totalPreparedKg, messConsumedKg + confirmedDonatedKg) / totalPreparedKg) * 100).toFixed(1)
      : null

  const actualWastePercent =
    totalPreparedKg > 0
      ? +((messWasteLoggedKg / totalPreparedKg) * 100).toFixed(1)
      : null

  const byMeal = MEAL_TYPES.map(meal => {
    const mBatches = batches.filter(
      b => String(b.mealId || b.mealType || '').toLowerCase() === meal.id
    )
    const mDelivered = delivered.filter(
      d => String(d.mealId || d.mealType || '').toLowerCase() === meal.id
    )
    const reg = +mBatches.reduce((s, b) => s + (Number(b.totalQuantityKg) || 0), 0).toFixed(1)
    const don = +mDelivered.reduce((s, d) => s + (Number(d.deliveredKg || d.quantityKg) || 0), 0).toFixed(1)
    const disc = +mBatches.reduce((s, b) => s + (Number(b.discardedKg) || 0), 0).toFixed(1)
    return {
      mealId: meal.id,
      mealName: meal.name,
      registeredKg: reg,
      donatedKg: don,
      discardedKg: disc,
      rescueRate: reg > 0 ? +Math.min(100, (don / reg) * 100).toFixed(1) : null,
    }
  })

  const dailyMap = new Map()
  delivered.forEach(d => {
    if (!d.mealDate) return
    const cur = dailyMap.get(d.mealDate) || { date: d.mealDate, donatedKg: 0, count: 0 }
    cur.donatedKg = +(cur.donatedKg + (Number(d.deliveredKg || d.quantityKg) || 0)).toFixed(1)
    cur.count += 1
    dailyMap.set(d.mealDate, cur)
  })
  const dailyTrends = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(row => ({ ...row, label: formatShortDate(row.date) }))

  const weeklyMap = new Map()
  dailyTrends.forEach(d => {
    const wk = getWeekStartStr(d.date)
    const cur = weeklyMap.get(wk) || { weekStart: wk, donatedKg: 0, count: 0 }
    cur.donatedKg = +(cur.donatedKg + d.donatedKg).toFixed(1)
    cur.count += d.count
    weeklyMap.set(wk, cur)
  })
  const weeklyTrends = Array.from(weeklyMap.values())
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .map(w => ({ ...w, label: `Wk ${formatShortDate(w.weekStart)}` }))

  const participatingPartnersCount = new Set(delivered.map(d => d.partnerId).filter(Boolean)).size
  const estimatedMealEquivalents =
    confirmedDonatedKg > 0 ? Math.round(confirmedDonatedKg / AVG_MEAL_EQUIVALENT_KG) : 0

  return {
    totalPreparedKg,
    messConsumedKg,
    messWasteLoggedKg,
    registeredSurplusKg,
    confirmedDonatedKg,
    discardedSurplusKg,
    pendingOrReservedKg,
    remainingSurplusKg,
    surplusRescueRate,
    foodUtilizationPercent,
    actualWastePercent,
    completedDonationsCount: delivered.length,
    participatingPartnersCount,
    estimatedMealEquivalents,
    byMeal,
    dailyTrends,
    weeklyTrends,
    hasSurplusData: batches.length > 0 || delivered.length > 0,
    reconciliationNote:
      'Legacy Waste Analysis logs compute consumed food as (Cooked - Wasted). Beyond the Plate tracks unserved surplus batches separately; combined utilization is capped at 100% of prepared food to prevent double-counting.',
  }
}

export function calculateSustainabilityMetrics({ wasteRecords = [], beyondMetrics = null }) {
  const totalCookedKg = +wasteRecords
    .reduce((sum, w) => sum + (Number(w.foodCookedKg) || 0), 0)
    .toFixed(1)
  const totalWastedKg = +wasteRecords
    .reduce((sum, w) => sum + (Number(w.foodWastedKg) || 0), 0)
    .toFixed(1)
  const totalConsumedKg = +Math.max(0, totalCookedKg - totalWastedKg).toFixed(1)

  // Compute baseline expected waste across the exact meal entries recorded
  const baselineExpectedWasteKg = +wasteRecords
    .reduce((sum, w) => sum + (BASELINE_MEAL_WASTE_KG[w.mealId] || 0), 0)
    .toFixed(1)

  const estimatedFoodSavedKg = +Math.max(0, baselineExpectedWasteKg - totalWastedKg).toFixed(1)
  const wasteReductionPercent =
    baselineExpectedWasteKg > 0
      ? +(
          ((baselineExpectedWasteKg - totalWastedKg) / baselineExpectedWasteKg) *
          100
        ).toFixed(1)
      : 0

  const surplusRescuedKg = +(beyondMetrics?.confirmedDonatedKg || 0).toFixed(1)
  const discardedSurplusKg = +(beyondMetrics?.discardedSurplusKg || 0).toFixed(1)
  const actualDiscardedKg = +(totalWastedKg + discardedSurplusKg).toFixed(1)

  const estimatedCo2SavedKg = +(
    estimatedFoodSavedKg * SUSTAINABILITY_ASSUMPTIONS.co2PerKgWaste
  ).toFixed(1)
  const estimatedWaterSavedLiters = Math.round(
    estimatedFoodSavedKg * SUSTAINABILITY_ASSUMPTIONS.waterLitersPerKgWaste
  )
  const rescueCo2SavedKg = +(
    surplusRescuedKg * SUSTAINABILITY_ASSUMPTIONS.co2PerKgWaste
  ).toFixed(1)
  const rescueWaterSavedLiters = Math.round(
    surplusRescuedKg * SUSTAINABILITY_ASSUMPTIONS.waterLitersPerKgWaste
  )

  const estimatedMealsEquivalent = Math.round(
    estimatedFoodSavedKg / SUSTAINABILITY_ASSUMPTIONS.avgMealWeightKg
  )
  const estimatedSocialMealEquivalents =
    beyondMetrics?.estimatedMealEquivalents ||
    (surplusRescuedKg > 0 ? Math.round(surplusRescuedKg / AVG_MEAL_EQUIVALENT_KG) : 0)

  return {
    totalCookedKg,
    totalWastedKg,
    totalConsumedKg,
    baselineExpectedWasteKg,
    estimatedFoodSavedKg,
    wasteReductionPercent,
    estimatedCo2SavedKg,
    estimatedWaterSavedLiters,
    estimatedMealsEquivalent,
    // Beyond the Plate sustainability breakdown (distinct from prevention)
    surplusRescuedKg,
    discardedSurplusKg,
    actualDiscardedKg,
    rescueCo2SavedKg,
    rescueWaterSavedLiters,
    estimatedSocialMealEquivalents,
    hasData: wasteRecords.length > 0 || surplusRescuedKg > 0,
    assumptions: SUSTAINABILITY_ASSUMPTIONS,
  }
}

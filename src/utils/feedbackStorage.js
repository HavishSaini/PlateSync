// ─── Centralized Meal Feedback & Ratings Storage Utility ─────────────────────
// Pure JS module — no React. Manages student meal feedback in localStorage
// under `plateSyncMealFeedback`, enforces attendance & 24-hour post-meal
// eligibility rules, and provides shared satisfaction analytics calculations.
// ---------------------------------------------------------------------------

import {
  MEAL_TYPES,
  formatShortDate,
  getAttendanceLogs,
  parseLocalDate,
  toLocalDateStr,
} from './analyticsStorage'
import { getStudentIdentifier } from './bookingStorage'
import { DEFAULT_MEALS, getMealMenu } from './menuStorage'

export const FEEDBACK_STORAGE_KEY = 'plateSyncMealFeedback'
export const FEEDBACK_WINDOW_HOURS = 24
export const MAX_COMMENT_LENGTH = 500

export const RATING_CATEGORIES = [
  { key: 'overallRating', label: 'Overall Experience' },
  { key: 'tasteRating', label: 'Taste' },
  { key: 'foodQualityRating', label: 'Food Quality' },
  { key: 'hygieneRating', label: 'Hygiene' },
  { key: 'portionSizeRating', label: 'Portion Size' },
]

// ── Safe localStorage Helpers ────────────────────────────────────────────────

function readFeedbackArray() {
  try {
    const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(x => x && typeof x === 'object') : []
  } catch {
    return []
  }
}

function writeFeedbackArray(entries) {
  try {
    localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

function emitFeedbackUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('plateSyncFeedbackUpdate'))
  }
}

function generateFeedbackId(existingIds = new Set()) {
  const datePart = toLocalDateStr(new Date()).replace(/-/g, '')
  let id = ''
  let attempts = 0
  do {
    const rand = Math.random().toString(36).slice(2, 7).toUpperCase()
    id = `FBK-${datePart}-${rand}`
    attempts += 1
  } while (existingIds.has(id) && attempts < 25)
  if (existingIds.has(id)) {
    id = `FBK-${datePart}-${Date.now().toString(36).toUpperCase()}`
  }
  existingIds.add(id)
  return id
}

// ── Meal Schedule & Time Helpers ─────────────────────────────────────────────

export function getMealEndDateTime(mealId, mealDate) {
  const dateObj = parseLocalDate(mealDate)
  const mealDef = DEFAULT_MEALS.find(m => m.id === String(mealId || '').toLowerCase())
  if (!dateObj || !mealDef) return null
  const [h, m] = (mealDef.endTime || mealDef.startTime).split(':').map(Number)
  const end = new Date(dateObj)
  end.setHours(h, m, 0, 0)
  return end
}

export function getFeedbackDeadline(mealId, mealDate) {
  const end = getMealEndDateTime(mealId, mealDate)
  if (!end) return null
  return new Date(end.getTime() + FEEDBACK_WINDOW_HOURS * 60 * 60 * 1000)
}

function isValidRating(val) {
  const n = Number(val)
  return Number.isInteger(n) && n >= 1 && n <= 5
}

function sanitizeFeedbackRecord(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id || !raw.mealId || !raw.studentId) return null
  if (
    !isValidRating(raw.overallRating) ||
    !isValidRating(raw.tasteRating) ||
    !isValidRating(raw.foodQualityRating) ||
    !isValidRating(raw.hygieneRating) ||
    !isValidRating(raw.portionSizeRating)
  ) {
    return null
  }
  const mealDate = parseLocalDate(raw.mealDate) ? raw.mealDate : toLocalDateStr(new Date())
  return {
    id: String(raw.id),
    studentId: String(raw.studentId).trim().toLowerCase(),
    attendanceId: String(raw.attendanceId || ''),
    mealId: String(raw.mealId).trim().toLowerCase(),
    mealDate,
    menuSnapshot: String(raw.menuSnapshot || '').trim(),
    overallRating: Number(raw.overallRating),
    tasteRating: Number(raw.tasteRating),
    foodQualityRating: Number(raw.foodQualityRating),
    hygieneRating: Number(raw.hygieneRating),
    portionSizeRating: Number(raw.portionSizeRating),
    comment: String(raw.comment || '').slice(0, MAX_COMMENT_LENGTH),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
    source: raw.source === 'demo' ? 'demo' : 'student',
  }
}

// ── Queries ──────────────────────────────────────────────────────────────────

export function getAllFeedback(includeDemo = false) {
  const all = readFeedbackArray()
    .map(sanitizeFeedbackRecord)
    .filter(Boolean)
  const filtered = includeDemo ? all : all.filter(f => f.source !== 'demo')
  return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

export function getStudentFeedback(userOrId) {
  const sid = getStudentIdentifier(userOrId)
  if (!sid) return []
  return getAllFeedback(false).filter(f => f.studentId === sid)
}

export function getMealFeedback(mealId, includeDemo = false) {
  const target = String(mealId || '').trim().toLowerCase()
  if (!target) return []
  return getAllFeedback(includeDemo).filter(f => f.mealId === target)
}

export function getFeedbackByDateRange({ startDate = null, endDate = null, includeDemo = false } = {}) {
  return getAllFeedback(includeDemo).filter(f => {
    if (startDate && f.mealDate < startDate) return false
    if (endDate && f.mealDate > endDate) return false
    return true
  })
}

export function hasDuplicateFeedback(userOrId, mealId, mealDate) {
  const sid = getStudentIdentifier(userOrId)
  const targetMeal = String(mealId || '').trim().toLowerCase()
  if (!sid || !targetMeal || !parseLocalDate(mealDate)) return false
  return getAllFeedback(false).some(
    f => f.studentId === sid && f.mealId === targetMeal && f.mealDate === mealDate
  )
}

// ── Eligibility & Student Meal Resolution ────────────────────────────────────

export function checkFeedbackEligibility({ user, mealId, mealDate, now = new Date() }) {
  if (!user || user.role !== 'student') {
    return {
      eligible: false,
      canSubmit: false,
      canEdit: false,
      status: 'not_authenticated',
      reason: 'Only authenticated students can submit meal feedback.',
    }
  }

  const cleanMeal = String(mealId || '').trim().toLowerCase()
  const studentId = getStudentIdentifier(user)
  const rollNorm = String(user.rollNo || '').trim().toLowerCase()

  if (!cleanMeal || !parseLocalDate(mealDate)) {
    return {
      eligible: false,
      canSubmit: false,
      canEdit: false,
      status: 'invalid_meal',
      reason: 'Invalid meal or date.',
    }
  }

  // Verify individual attendance record (confirmed booking alone is NOT sufficient)
  const logs = getAttendanceLogs({ date: mealDate, mealId: cleanMeal })
  const attendanceRecord = rollNorm
    ? logs.find(l => String(l.rollNo || '').trim().toLowerCase() === rollNorm)
    : null

  const existingFeedback =
    getAllFeedback(false).find(
      f => f.studentId === studentId && f.mealId === cleanMeal && f.mealDate === mealDate
    ) || null

  if (!attendanceRecord) {
    return {
      eligible: false,
      canSubmit: false,
      canEdit: false,
      status: 'no_attendance',
      reason: 'Attendance must be recorded at the mess counter before you can submit feedback.',
      existingFeedback,
    }
  }

  const mealEnd = getMealEndDateTime(cleanMeal, mealDate)
  const deadline = getFeedbackDeadline(cleanMeal, mealDate)
  const menuSnapshot = existingFeedback?.menuSnapshot || getMealMenu(cleanMeal, mealDate)

  if (!mealEnd || !deadline) {
    return {
      eligible: false,
      canSubmit: false,
      canEdit: false,
      status: 'invalid_meal',
      reason: 'Meal schedule information is unavailable.',
    }
  }

  if (now < mealEnd) {
    return {
      eligible: false,
      canSubmit: false,
      canEdit: false,
      status: 'meal_in_progress',
      reason: `Feedback opens after ${DEFAULT_MEALS.find(m => m.id === cleanMeal)?.name || cleanMeal} ends.`,
      attendanceRecord,
      existingFeedback,
      mealEnd,
      deadline,
      menuSnapshot,
    }
  }

  if (now > deadline) {
    return {
      eligible: false,
      canSubmit: false,
      canEdit: false,
      status: existingFeedback ? 'expired_submitted' : 'expired_missed',
      reason: `The ${FEEDBACK_WINDOW_HOURS}-hour feedback window for this meal has expired.`,
      attendanceRecord,
      existingFeedback,
      mealEnd,
      deadline,
      menuSnapshot,
    }
  }

  if (existingFeedback) {
    return {
      eligible: true,
      canSubmit: false,
      canEdit: true,
      status: 'eligible_edit',
      reason: 'You can edit your feedback until the 24-hour window closes.',
      attendanceRecord,
      existingFeedback,
      mealEnd,
      deadline,
      menuSnapshot,
    }
  }

  return {
    eligible: true,
    canSubmit: true,
    canEdit: false,
    status: 'eligible_pending',
    reason: 'Feedback is open for this attended meal.',
    attendanceRecord,
    existingFeedback: null,
    mealEnd,
    deadline,
    menuSnapshot,
  }
}

/**
 * Returns categorized attended meals & feedback history for a student.
 */
export function getStudentEligibleMeals({ user, now = new Date() }) {
  if (!user || user.role !== 'student') {
    return { pending: [], awaitingMealEnd: [], submitted: [], expiredMissed: [] }
  }

  const rollNorm = String(user.rollNo || '').trim().toLowerCase()
  const myLogs = rollNorm
    ? getAttendanceLogs().filter(l => String(l.rollNo || '').trim().toLowerCase() === rollNorm)
    : []

  const pending = []
  const awaitingMealEnd = []
  const expiredMissed = []
  const seenKeys = new Set()

  myLogs.forEach(log => {
    const key = `${log.date}_${String(log.mealId || '').toLowerCase()}`
    if (seenKeys.has(key)) return
    seenKeys.add(key)

    const check = checkFeedbackEligibility({
      user,
      mealId: log.mealId,
      mealDate: log.date,
      now,
    })

    const mealDef = DEFAULT_MEALS.find(m => m.id === String(log.mealId || '').toLowerCase())
    const entry = {
      key,
      mealId: String(log.mealId || '').toLowerCase(),
      mealName: mealDef?.name || log.mealId,
      mealDate: log.date,
      attendanceRecord: log,
      menuSnapshot: check.menuSnapshot || getMealMenu(log.mealId, log.date),
      mealEnd: check.mealEnd,
      deadline: check.deadline,
      status: check.status,
      existingFeedback: check.existingFeedback,
    }

    if (check.status === 'eligible_pending') pending.push(entry)
    else if (check.status === 'meal_in_progress') awaitingMealEnd.push(entry)
    else if (check.status === 'expired_missed') expiredMissed.push(entry)
  })

  const submitted = getStudentFeedback(user).map(fb => {
    const deadline = getFeedbackDeadline(fb.mealId, fb.mealDate)
    const mealDef = DEFAULT_MEALS.find(m => m.id === fb.mealId)
    const canEdit = Boolean(deadline && now <= deadline)
    return {
      ...fb,
      mealName: mealDef?.name || fb.mealId,
      deadline,
      canEdit,
    }
  })

  return { pending, awaitingMealEnd, submitted, expiredMissed }
}

export function getPendingFeedbackReminders(user, now = new Date()) {
  const { pending } = getStudentEligibleMeals({ user, now })
  return pending
}

// ── Submit & Update ──────────────────────────────────────────────────────────

function validateRatingsAndComment(ratings, comment) {
  for (const cat of RATING_CATEGORIES) {
    if (!isValidRating(ratings?.[cat.key])) {
      return `Please provide a 1–5 star rating for ${cat.label}.`
    }
  }
  const cleanComment = String(comment || '').trim()
  if (cleanComment.length > MAX_COMMENT_LENGTH) {
    return `Written feedback cannot exceed ${MAX_COMMENT_LENGTH} characters.`
  }
  return null
}

export function submitFeedback({ user, mealId, mealDate, ratings, comment = '', now = new Date() }) {
  const validationError = validateRatingsAndComment(ratings, comment)
  if (validationError) return { success: false, error: validationError }

  const check = checkFeedbackEligibility({ user, mealId, mealDate, now })
  if (!check.canSubmit) {
    return {
      success: false,
      duplicate: check.status === 'eligible_edit' || check.status === 'expired_submitted',
      error: check.reason,
    }
  }

  const allRaw = readFeedbackArray()
  const existingIds = new Set(allRaw.map(r => r.id))
  const nowIso = now.toISOString()

  const record = {
    id: generateFeedbackId(existingIds),
    studentId: getStudentIdentifier(user),
    attendanceId: check.attendanceRecord.id,
    mealId: String(mealId).trim().toLowerCase(),
    mealDate,
    menuSnapshot: check.menuSnapshot || getMealMenu(mealId, mealDate),
    overallRating: Number(ratings.overallRating),
    tasteRating: Number(ratings.tasteRating),
    foodQualityRating: Number(ratings.foodQualityRating),
    hygieneRating: Number(ratings.hygieneRating),
    portionSizeRating: Number(ratings.portionSizeRating),
    comment: String(comment || '').trim().slice(0, MAX_COMMENT_LENGTH),
    createdAt: nowIso,
    updatedAt: nowIso,
    source: 'student',
  }

  if (!writeFeedbackArray([record, ...allRaw])) {
    return { success: false, error: 'Unable to save feedback to browser storage.' }
  }

  emitFeedbackUpdate()
  return { success: true, feedback: record }
}

export function updateFeedback({ user, feedbackId, ratings, comment = '', now = new Date() }) {
  const validationError = validateRatingsAndComment(ratings, comment)
  if (validationError) return { success: false, error: validationError }

  const studentId = getStudentIdentifier(user)
  if (!studentId) {
    return { success: false, error: 'Authenticated student account is required.' }
  }

  const allRaw = readFeedbackArray()
  const idx = allRaw.findIndex(
    r => r.id === feedbackId && String(r.studentId || '').trim().toLowerCase() === studentId && r.source !== 'demo'
  )
  if (idx === -1) {
    return { success: false, error: 'Feedback record not found.' }
  }

  const existing = sanitizeFeedbackRecord(allRaw[idx])
  if (!existing) {
    return { success: false, error: 'Existing feedback record is invalid.' }
  }

  const deadline = getFeedbackDeadline(existing.mealId, existing.mealDate)
  if (!deadline || now > deadline) {
    return {
      success: false,
      expired: true,
      error: `Cannot edit feedback after the ${FEEDBACK_WINDOW_HOURS}-hour window has expired.`,
    }
  }

  const updated = {
    ...existing,
    overallRating: Number(ratings.overallRating),
    tasteRating: Number(ratings.tasteRating),
    foodQualityRating: Number(ratings.foodQualityRating),
    hygieneRating: Number(ratings.hygieneRating),
    portionSizeRating: Number(ratings.portionSizeRating),
    comment: String(comment || '').trim().slice(0, MAX_COMMENT_LENGTH),
    updatedAt: now.toISOString(),
  }

  const next = [...allRaw]
  next[idx] = updated
  if (!writeFeedbackArray(next)) {
    return { success: false, error: 'Unable to update feedback in browser storage.' }
  }

  emitFeedbackUpdate()
  return { success: true, feedback: updated }
}

// ── Shared Analytics & Distribution Calculations ─────────────────────────────

export function calculateAverageRatings(feedbackList = []) {
  const valid = feedbackList.map(sanitizeFeedbackRecord).filter(Boolean)
  const count = valid.length
  if (count === 0) {
    return {
      count: 0,
      overallAvg: null,
      tasteAvg: null,
      foodQualityAvg: null,
      hygieneAvg: null,
      portionSizeAvg: null,
      lowestCategory: null,
      categoryAverages: [],
    }
  }

  const avg = (key) => +(valid.reduce((s, f) => s + f[key], 0) / count).toFixed(2)
  const overallAvg = avg('overallRating')
  const tasteAvg = avg('tasteRating')
  const foodQualityAvg = avg('foodQualityRating')
  const hygieneAvg = avg('hygieneRating')
  const portionSizeAvg = avg('portionSizeRating')

  const categoryAverages = [
    { key: 'tasteRating', category: 'Taste', avg: tasteAvg },
    { key: 'foodQualityRating', category: 'Food Quality', avg: foodQualityAvg },
    { key: 'hygieneRating', category: 'Hygiene', avg: hygieneAvg },
    { key: 'portionSizeRating', category: 'Portion Size', avg: portionSizeAvg },
  ]

  const lowestCategory = [...categoryAverages].sort((a, b) => a.avg - b.avg)[0]

  return {
    count,
    overallAvg,
    tasteAvg,
    foodQualityAvg,
    hygieneAvg,
    portionSizeAvg,
    lowestCategory,
    categoryAverages,
  }
}

export function calculateRatingDistribution(feedbackList = []) {
  const valid = feedbackList.map(sanitizeFeedbackRecord).filter(Boolean)
  const total = valid.length

  const stars = [5, 4, 3, 2, 1].map(star => {
    const count = valid.filter(f => f.overallRating === star).length
    return {
      star,
      label: `${star} Star${star > 1 ? 's' : ''}`,
      count,
      percent: total > 0 ? +((count / total) * 100).toFixed(1) : 0,
    }
  })

  const positiveCount = valid.filter(f => f.overallRating >= 4).length
  const neutralCount = valid.filter(f => f.overallRating === 3).length
  const negativeCount = valid.filter(f => f.overallRating <= 2).length

  return {
    total,
    stars,
    positiveCount,
    positivePercent: total > 0 ? +((positiveCount / total) * 100).toFixed(1) : null,
    neutralCount,
    neutralPercent: total > 0 ? +((neutralCount / total) * 100).toFixed(1) : null,
    negativeCount,
    negativePercent: total > 0 ? +((negativeCount / total) * 100).toFixed(1) : null,
  }
}

export function calculateMealWiseFeedback(feedbackList = []) {
  const valid = feedbackList.map(sanitizeFeedbackRecord).filter(Boolean)

  const meals = MEAL_TYPES.map(meal => {
    const list = valid.filter(f => f.mealId === meal.id)
    const count = list.length
    const overallAvg = count > 0 ? +(list.reduce((s, f) => s + f.overallRating, 0) / count).toFixed(2) : null
    const positiveCount = list.filter(f => f.overallRating >= 4).length
    const positivePercent = count > 0 ? +((positiveCount / count) * 100).toFixed(1) : null
    return {
      mealId: meal.id,
      mealName: meal.name,
      count,
      overallAvg: overallAvg ?? 0,
      hasData: count > 0,
      positivePercent,
    }
  })

  const withData = meals.filter(m => m.hasData)
  const highestRatedMeal =
    withData.length > 0 ? [...withData].sort((a, b) => b.overallAvg - a.overallAvg)[0] : null
  const lowestRatedMeal =
    withData.length > 0 ? [...withData].sort((a, b) => a.overallAvg - b.overallAvg)[0] : null

  return { meals, highestRatedMeal, lowestRatedMeal }
}

export function calculateFeedbackTrends(feedbackList = []) {
  const valid = feedbackList.map(sanitizeFeedbackRecord).filter(Boolean)
  const dailyMap = new Map()

  valid.forEach(f => {
    const cur = dailyMap.get(f.mealDate) || { date: f.mealDate, sum: 0, count: 0 }
    cur.sum += f.overallRating
    cur.count += 1
    dailyMap.set(f.mealDate, cur)
  })

  return Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(d => ({
      date: d.date,
      label: formatShortDate(d.date),
      count: d.count,
      overallAvg: +(d.sum / d.count).toFixed(2),
    }))
}

export function calculateFeedbackParticipation({ feedbackList = [], attendanceLogs = [] }) {
  const attendedCount = Array.isArray(attendanceLogs) ? attendanceLogs.length : 0
  const feedbackCount = Array.isArray(feedbackList) ? feedbackList.length : 0
  const participationRate =
    attendedCount > 0 ? +Math.min(100, (feedbackCount / attendedCount) * 100).toFixed(1) : null
  return { attendedCount, feedbackCount, participationRate }
}

// ── Optional Demonstration Feedback Seeder ───────────────────────────────────

export function seedDemoFeedback() {
  const existing = readFeedbackArray()
  if (existing.some(r => r.source === 'demo')) {
    return { success: false, error: 'Demonstration feedback is already loaded.' }
  }

  const today = new Date()
  const offsetDate = (days) => {
    const d = new Date(today)
    d.setDate(d.getDate() - days)
    return toLocalDateStr(d)
  }

  const demoRows = [
    { mealId: 'breakfast', daysAgo: 2, overall: 4, taste: 4, quality: 5, hygiene: 5, portion: 4, comment: 'Paranthas were fresh and served hot.' },
    { mealId: 'lunch', daysAgo: 2, overall: 5, taste: 5, quality: 5, hygiene: 4, portion: 5, comment: 'Soya chaap and dal tasted great today.' },
    { mealId: 'snacks', daysAgo: 2, overall: 3, taste: 3, quality: 4, hygiene: 4, portion: 3, comment: 'Pasta was decent, cold coffee slightly sweet.' },
    { mealId: 'dinner', daysAgo: 1, overall: 2, taste: 2, quality: 3, hygiene: 3, portion: 2, comment: 'Rotis were dry towards the end of serving.' },
    { mealId: 'lunch', daysAgo: 1, overall: 4, taste: 4, quality: 4, hygiene: 5, portion: 4, comment: 'Clean dining tables and good raita.' },
    { mealId: 'breakfast', daysAgo: 1, overall: 5, taste: 5, quality: 5, hygiene: 5, portion: 5, comment: 'Loved the curd and chutney pairing.' },
  ]

  const existingIds = new Set(existing.map(r => r.id))
  const seeded = demoRows.map((row, idx) => {
    const mealDate = offsetDate(row.daysAgo)
    const ts = new Date(today.getTime() - row.daysAgo * 86400000).toISOString()
    return {
      id: generateFeedbackId(existingIds),
      studentId: `demo_student_${idx + 1}@chitkara.edu.in`,
      attendanceId: `demo_att_${idx + 1}`,
      mealId: row.mealId,
      mealDate,
      menuSnapshot: getMealMenu(row.mealId, mealDate),
      overallRating: row.overall,
      tasteRating: row.taste,
      foodQualityRating: row.quality,
      hygieneRating: row.hygiene,
      portionSizeRating: row.portion,
      comment: row.comment,
      createdAt: ts,
      updatedAt: ts,
      source: 'demo',
    }
  })

  writeFeedbackArray([...existing, ...seeded])
  emitFeedbackUpdate()
  return { success: true, count: seeded.length }
}

export function clearDemoFeedback() {
  const existing = readFeedbackArray()
  const actualOnly = existing.filter(r => r.source !== 'demo')
  writeFeedbackArray(actualOnly)
  emitFeedbackUpdate()
  return { success: true }
}

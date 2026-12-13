// ─── Centralized Booking Storage & Legacy Migration Utility ──────────────────
// Pure JS module — no React. Manages structured student meal bookings in
// localStorage under `plateSyncBookingRecords`, with idempotent migration of
// legacy `plateSyncBookings` meal-ID arrays into `plateSyncLegacyBookings`.
// ---------------------------------------------------------------------------

function toLocalDateStr(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return toLocalDateStr(new Date())
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseLocalDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  const parsed = new Date(y, m - 1, d)
  if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) return null
  return parsed
}

export const BOOKING_RECORDS_KEY = 'plateSyncBookingRecords'
export const LEGACY_BOOKINGS_KEY = 'plateSyncLegacyBookings'
export const BOOKING_MIGRATION_KEY = 'plateSyncBookingMigrationVersion'
const LEGACY_SOURCE_KEY = 'plateSyncBookings'
const CURRENT_MIGRATION_VERSION = '1'

// ── Safe localStorage Helpers ────────────────────────────────────────────────

function readArray(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(x => x && typeof x === 'object') : []
  } catch {
    return []
  }
}

function writeValue(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function emitBookingUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('plateSyncBookingUpdate'))
  }
}

function generateBookingId(existingIds = new Set()) {
  const datePart = toLocalDateStr(new Date()).replace(/-/g, '')
  let id = ''
  let attempts = 0
  do {
    const rand = Math.random().toString(36).slice(2, 7).toUpperCase()
    id = `BKG-${datePart}-${rand}`
    attempts += 1
  } while (existingIds.has(id) && attempts < 25)
  if (existingIds.has(id)) {
    id = `BKG-${datePart}-${Date.now().toString(36).toUpperCase()}`
  }
  existingIds.add(id)
  return id
}

// ── Student Identifier Helper ────────────────────────────────────────────────

export function getStudentIdentifier(user) {
  if (!user) return ''
  if (typeof user === 'string') return user.trim().toLowerCase()
  const raw = user.id || user.email || user.rollNo || ''
  return String(raw).trim().toLowerCase()
}

// ── Idempotent Legacy Data Migration ─────────────────────────────────────────

/**
 * Inspects legacy `plateSyncBookings` (meal-ID-only array) and preserves any
 * unattributable items under `plateSyncLegacyBookings` without fabricating
 * student identities, dates, or timestamps. Idempotent across reloads.
 */
export function migrateLegacyBookings() {
  try {
    if (localStorage.getItem(BOOKING_MIGRATION_KEY) === CURRENT_MIGRATION_VERSION) {
      return { migrated: false, alreadyDone: true }
    }

    const rawLegacy = localStorage.getItem(LEGACY_SOURCE_KEY)
    if (rawLegacy) {
      let parsed = null
      try {
        parsed = JSON.parse(rawLegacy)
      } catch {
        parsed = null
      }

      if (Array.isArray(parsed) && parsed.length > 0) {
        const existingLegacy = (() => {
          try {
            const raw = localStorage.getItem(LEGACY_BOOKINGS_KEY)
            return raw ? JSON.parse(raw) : null
          } catch {
            return null
          }
        })()

        if (!existingLegacy) {
          writeValue(LEGACY_BOOKINGS_KEY, {
            migratedAt: new Date().toISOString(),
            sourceKey: LEGACY_SOURCE_KEY,
            items: parsed,
            limitationNote:
              'Legacy device-local meal-ID array cannot be reliably attributed to a student identity, calendar date, or timestamp; excluded from verified operational counts.',
          })
        }
      }
    }

    localStorage.setItem(BOOKING_MIGRATION_KEY, CURRENT_MIGRATION_VERSION)
    return { migrated: true, alreadyDone: false }
  } catch {
    return { migrated: false, error: true }
  }
}

export function getLegacyBookingsInfo() {
  migrateLegacyBookings()
  try {
    const raw = localStorage.getItem(LEGACY_BOOKINGS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

// ── Record Normalization ─────────────────────────────────────────────────────

function sanitizeBookingRecord(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id || !raw.mealId) return null
  const status = raw.status === 'cancelled' ? 'cancelled' : 'confirmed'
  const mealDate = parseLocalDate(raw.mealDate) ? raw.mealDate : toLocalDateStr(new Date())
  return {
    id: String(raw.id),
    studentId: String(raw.studentId || raw.studentEmail || '').trim().toLowerCase(),
    studentEmail: String(raw.studentEmail || '').trim().toLowerCase(),
    studentRollNo: String(raw.studentRollNo || '').trim(),
    studentName: String(raw.studentName || '').trim(),
    mealId: String(raw.mealId).trim().toLowerCase(),
    mealDate,
    status,
    bookedAt: raw.bookedAt || new Date().toISOString(),
    cancelledAt: status === 'cancelled' ? raw.cancelledAt || raw.bookedAt || new Date().toISOString() : null,
  }
}

// ── Read Queries ─────────────────────────────────────────────────────────────

export function getAllBookings() {
  migrateLegacyBookings()
  return readArray(BOOKING_RECORDS_KEY)
    .map(sanitizeBookingRecord)
    .filter(Boolean)
    .sort((a, b) => new Date(b.bookedAt).getTime() - new Date(a.bookedAt).getTime())
}

export function getBookingsByStudent(userOrId) {
  const sid = getStudentIdentifier(userOrId)
  if (!sid) return []
  return getAllBookings().filter(b => b.studentId === sid)
}

export function getBookingsByDate(mealDate) {
  if (!parseLocalDate(mealDate)) return []
  return getAllBookings().filter(b => b.mealDate === mealDate)
}

export function getBookingsByMeal(mealId, mealDate = null) {
  const targetMeal = String(mealId || '').trim().toLowerCase()
  if (!targetMeal) return []
  return getAllBookings().filter(
    b => b.mealId === targetMeal && (!mealDate || b.mealDate === mealDate)
  )
}

export function getConfirmedBookings({ mealDate = null, mealId = null, studentId = null } = {}) {
  const targetMeal = mealId ? String(mealId).trim().toLowerCase() : null
  const targetStudent = studentId ? String(studentId).trim().toLowerCase() : null
  return getAllBookings().filter(b => {
    if (b.status !== 'confirmed') return false
    if (mealDate && b.mealDate !== mealDate) return false
    if (targetMeal && b.mealId !== targetMeal) return false
    if (targetStudent && b.studentId !== targetStudent) return false
    return true
  })
}

export function getCancelledBookings({ mealDate = null, mealId = null, studentId = null } = {}) {
  const targetMeal = mealId ? String(mealId).trim().toLowerCase() : null
  const targetStudent = studentId ? String(studentId).trim().toLowerCase() : null
  return getAllBookings().filter(b => {
    if (b.status !== 'cancelled') return false
    if (mealDate && b.mealDate !== mealDate) return false
    if (targetMeal && b.mealId !== targetMeal) return false
    if (targetStudent && b.studentId !== targetStudent) return false
    return true
  })
}

export function countConfirmedBookings({ mealDate = null, mealId = null } = {}) {
  return getConfirmedBookings({ mealDate, mealId }).length
}

export function hasStudentBookedMeal(userOrId, mealId, mealDate = toLocalDateStr(new Date())) {
  const sid = getStudentIdentifier(userOrId)
  const targetMeal = String(mealId || '').trim().toLowerCase()
  if (!sid || !targetMeal || !parseLocalDate(mealDate)) return false
  return getAllBookings().some(
    b =>
      b.studentId === sid &&
      b.mealId === targetMeal &&
      b.mealDate === mealDate &&
      b.status === 'confirmed'
  )
}

export function getStudentBookingHistory(userOrId) {
  return getBookingsByStudent(userOrId)
}

export function getHistoricalBookingRecords({ startDate = null, endDate = null } = {}) {
  return getAllBookings().filter(b => {
    if (startDate && b.mealDate < startDate) return false
    if (endDate && b.mealDate > endDate) return false
    return true
  })
}

// ── Write Operations ─────────────────────────────────────────────────────────

/**
 * Create a new confirmed booking for (student, mealId, mealDate).
 * Prevents duplicate active bookings while preserving any prior cancelled
 * records for the same student/meal/date.
 */
export function createBooking({ user, mealId, mealDate = toLocalDateStr(new Date()) }) {
  migrateLegacyBookings()
  const studentId = getStudentIdentifier(user)
  const cleanMeal = String(mealId || '').trim().toLowerCase()

  if (!studentId) {
    return { success: false, error: 'Authenticated student account is required to book a meal.' }
  }
  if (!cleanMeal) {
    return { success: false, error: 'Please select a valid meal.' }
  }
  if (!parseLocalDate(mealDate)) {
    return { success: false, error: 'Invalid meal date.' }
  }

  const all = readArray(BOOKING_RECORDS_KEY).map(sanitizeBookingRecord).filter(Boolean)
  const alreadyConfirmed = all.some(
    b =>
      b.studentId === studentId &&
      b.mealId === cleanMeal &&
      b.mealDate === mealDate &&
      b.status === 'confirmed'
  )

  if (alreadyConfirmed) {
    return {
      success: false,
      duplicate: true,
      error: 'You already have a confirmed booking for this meal today.',
    }
  }

  const existingIds = new Set(all.map(b => b.id))
  const record = {
    id: generateBookingId(existingIds),
    studentId,
    studentEmail: String(user?.email || studentId).trim().toLowerCase(),
    studentRollNo: String(user?.rollNo || '').trim(),
    studentName: String(user?.fullName || '').trim(),
    mealId: cleanMeal,
    mealDate,
    status: 'confirmed',
    bookedAt: new Date().toISOString(),
    cancelledAt: null,
  }

  const ok = writeValue(BOOKING_RECORDS_KEY, [record, ...all])
  if (!ok) {
    return { success: false, error: 'Unable to save booking to browser storage.' }
  }

  emitBookingUpdate()
  return { success: true, booking: record }
}

/**
 * Cancel an active confirmed booking for (student, mealId, mealDate).
 * Preserves the record with status: 'cancelled' and cancelledAt timestamp.
 */
export function cancelBooking({ user, mealId, mealDate = toLocalDateStr(new Date()) }) {
  migrateLegacyBookings()
  const studentId = getStudentIdentifier(user)
  const cleanMeal = String(mealId || '').trim().toLowerCase()

  if (!studentId || !cleanMeal || !parseLocalDate(mealDate)) {
    return { success: false, error: 'Invalid booking cancellation request.' }
  }

  const all = readArray(BOOKING_RECORDS_KEY).map(sanitizeBookingRecord).filter(Boolean)
  const idx = all.findIndex(
    b =>
      b.studentId === studentId &&
      b.mealId === cleanMeal &&
      b.mealDate === mealDate &&
      b.status === 'confirmed'
  )

  if (idx === -1) {
    return { success: false, error: 'No active confirmed booking found to cancel.' }
  }

  const updated = {
    ...all[idx],
    status: 'cancelled',
    cancelledAt: new Date().toISOString(),
  }

  const next = [...all]
  next[idx] = updated
  const ok = writeValue(BOOKING_RECORDS_KEY, next)
  if (!ok) {
    return { success: false, error: 'Unable to update booking cancellation in browser storage.' }
  }

  emitBookingUpdate()
  return { success: true, booking: updated }
}

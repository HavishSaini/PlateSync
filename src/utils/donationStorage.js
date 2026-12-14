// ─── Surplus Food & Donation Storage Utility (Phase 1 + Phase 2) ────────────
// Pure JS module — no React. Manages surplus food batches, item-level
// quantities, mandatory food safety assessments, and donation lifecycle
// foundations in localStorage.
// ---------------------------------------------------------------------------

import { DONATION_PARTNERS_KEY, getAllPartners, getParticipatingPartnerCount } from './donationPartnerStorage'

export const SURPLUS_BATCHES_KEY = 'plateSyncSurplusBatches'
export const SAFETY_ASSESSMENTS_KEY = 'plateSyncFoodSafetyRecords'
export const DONATION_RECORDS_KEY = 'plateSyncDonationRecords'
export const DONATION_ALLOCATIONS_KEY = 'plateSyncDonationAllocations'
export const DONATION_DEMO_PREFS_KEY = 'plateSyncDonationDemoPrefs'

export const AVG_MEAL_EQUIVALENT_KG = 0.4

export const SURPLUS_STATUSES = [
  'Pending Assessment',
  'Approved for Donation',
  'Unsuitable for Donation',
  'Expired',
  'Fully Allocated',
]

export const SAFETY_CHECK_STATUSES = [
  'pending',
  'approved',
  'unsuitable',
]

export const DONATION_LIFECYCLE_STATUSES = [
  'Awaiting Acceptance',
  'Accepted',
  'Partially Accepted',
  'Ready for Pickup',
  'In Transit',
  'Delivered',
  'Rejected',
  'Cancelled',
  'Expired',
]

export const VALID_DONATION_TRANSITIONS = {
  'Awaiting Acceptance': ['Accepted', 'Partially Accepted', 'Rejected', 'Cancelled', 'Expired'],
  Accepted: ['Ready for Pickup', 'Cancelled', 'Expired'],
  'Partially Accepted': ['Ready for Pickup', 'Cancelled', 'Expired'],
  'Ready for Pickup': ['In Transit', 'Cancelled', 'Expired'],
  'In Transit': ['Delivered', 'Cancelled', 'Expired'],
  Delivered: [],
  Rejected: [],
  Cancelled: [],
  Expired: [],
}

export const DIETARY_CLASSIFICATIONS = [
  'Vegetarian',
  'Vegan',
  'Eggitarian',
  'Non-Vegetarian',
  'Mixed',
]

// ── Precision & Date Helpers ─────────────────────────────────────────────────

export function roundKg(val) {
  const num = Number(val)
  if (!Number.isFinite(num)) return 0
  return Math.round(num * 100) / 100
}

export function toLocalDateStr(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return toLocalDateStr(new Date())
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseLocalDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  const parsed = new Date(y, m - 1, d)
  if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) {
    return null
  }
  return parsed
}

function generateUniqueId(prefix, existingIds = new Set()) {
  const datePart = toLocalDateStr(new Date()).replace(/-/g, '')
  let id = ''
  let attempts = 0
  do {
    const rand = Math.random().toString(36).slice(2, 7).toUpperCase()
    id = `${prefix}-${datePart}-${rand}`
    attempts += 1
  } while (existingIds.has(id) && attempts < 25)
  if (existingIds.has(id)) {
    id = `${prefix}-${datePart}-${Date.now().toString(36).toUpperCase()}`
  }
  existingIds.add(id)
  return id
}

function emitSurplusUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('plateSyncSurplusUpdate'))
  }
}

// ── Safe localStorage Helpers ────────────────────────────────────────────────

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

function safeWriteArray(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(Array.isArray(data) ? data : []))
    return true
  } catch {
    return false
  }
}

export function getDonationDemoPrefs() {
  try {
    const raw = localStorage.getItem(DONATION_DEMO_PREFS_KEY)
    if (!raw) return { includeDemoData: true } // Enabled by default on first use
    const parsed = JSON.parse(raw)
    return { includeDemoData: parsed?.includeDemoData !== false }
  } catch {
    return { includeDemoData: true }
  }
}

export function setDonationDemoPrefs(prefs) {
  try {
    localStorage.setItem(
      DONATION_DEMO_PREFS_KEY,
      JSON.stringify({ includeDemoData: Boolean(prefs?.includeDemoData) })
    )
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('plateSyncSurplusUpdate'))
    }
    return true
  } catch {
    return false
  }
}

// ── Normalizers ──────────────────────────────────────────────────────────────

function sanitizeSurplusItem(raw, idx = 0) {
  if (!raw || typeof raw !== 'object' || !raw.name) return null
  const registeredKg = Math.max(0, roundKg(raw.registeredKg ?? raw.quantityKg ?? 0))
  const availableKg = Math.max(
    0,
    roundKg(raw.availableKg !== undefined ? raw.availableKg : registeredKg)
  )
  return {
    itemId: String(raw.itemId || `ITEM-${idx + 1}`),
    name: String(raw.name).trim(),
    dietaryType: DIETARY_CLASSIFICATIONS.includes(raw.dietaryType)
      ? raw.dietaryType
      : 'Vegetarian',
    allergens: String(raw.allergens || '').trim(),
    registeredKg,
    availableKg,
    reservedKg: Math.max(0, roundKg(raw.reservedKg || 0)),
    acceptedKg: Math.max(0, roundKg(raw.acceptedKg || 0)),
    deliveredKg: Math.max(0, roundKg(raw.deliveredKg || 0)),
    discardedKg: Math.max(0, roundKg(raw.discardedKg || 0)),
  }
}

function sanitizeSurplusBatch(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null
  const items = (Array.isArray(raw.items) ? raw.items : [])
    .map((it, idx) => sanitizeSurplusItem(it, idx))
    .filter(Boolean)

  const sumFromItems = (field) => roundKg(items.reduce((s, it) => s + (it[field] || 0), 0))
  const totalQuantityKg = items.length > 0
    ? sumFromItems('registeredKg')
    : Math.max(0, roundKg(raw.totalQuantityKg || 0))

  return {
    id: String(raw.id),
    mealDate: parseLocalDate(raw.mealDate) ? raw.mealDate : toLocalDateStr(new Date()),
    mealId: String(raw.mealId || '').trim().toLowerCase(),
    mealSessionId: raw.mealSessionId ? String(raw.mealSessionId) : null,
    menuSnapshot: String(raw.menuSnapshot || '').trim(),
    items,
    totalQuantityKg,
    registeredKg: totalQuantityKg,
    availableKg: items.length > 0 ? sumFromItems('availableKg') : Math.max(0, roundKg(raw.availableKg ?? totalQuantityKg)),
    reservedKg: items.length > 0 ? sumFromItems('reservedKg') : Math.max(0, roundKg(raw.reservedKg || 0)),
    acceptedKg: items.length > 0 ? sumFromItems('acceptedKg') : Math.max(0, roundKg(raw.acceptedKg || 0)),
    deliveredKg: items.length > 0 ? sumFromItems('deliveredKg') : Math.max(0, roundKg(raw.deliveredKg || 0)),
    discardedKg: items.length > 0 ? sumFromItems('discardedKg') : Math.max(0, roundKg(raw.discardedKg || 0)),
    preparationTime: String(raw.preparationTime || '').trim(),
    assessmentTime: String(raw.assessmentTime || '').trim(),
    safeUseDeadline: String(raw.safeUseDeadline || '').trim(),
    storageConditions: String(raw.storageConditions || '').trim(),
    packagingInfo: String(raw.packagingInfo || '').trim(),
    dietaryClassification: DIETARY_CLASSIFICATIONS.includes(raw.dietaryClassification)
      ? raw.dietaryClassification
      : 'Vegetarian',
    allergens: String(raw.allergens || '').trim(),
    notes: String(raw.notes || '').trim(),
    staffRef: String(raw.staffRef || '').trim(),
    safetyAssessmentId: raw.safetyAssessmentId ? String(raw.safetyAssessmentId) : null,
    submissionKey: raw.submissionKey ? String(raw.submissionKey) : null,
    status: String(raw.status || 'Pending Assessment'),
    source: raw.source === 'demo' ? 'demo' : 'admin',
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
  }
}

function normalizeLifecycleStatus(rawStatus) {
  const s = String(rawStatus || '').trim()
  if (DONATION_LIFECYCLE_STATUSES.includes(s)) return s
  const lower = s.toLowerCase()
  if (lower === 'scheduled') return 'Awaiting Acceptance'
  if (lower === 'dispatched') return 'In Transit'
  if (lower === 'delivered' || lower === 'acknowledged') return 'Delivered'
  if (lower === 'cancelled') return 'Cancelled'
  return 'Awaiting Acceptance'
}

function sanitizeDonationRecord(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null
  const qtyKg = Number(raw.allocatedKg ?? raw.quantityKg)
  const lifecycleStatus = normalizeLifecycleStatus(raw.lifecycleStatus)
  const allocatedKg = Number.isFinite(qtyKg) && qtyKg >= 0 ? roundKg(qtyKg) : 0
  const acceptedKg =
    raw.acceptedKg !== undefined
      ? Math.max(0, roundKg(raw.acceptedKg))
      : lifecycleStatus === 'Delivered' || lifecycleStatus === 'Accepted' || lifecycleStatus === 'Ready for Pickup' || lifecycleStatus === 'In Transit'
      ? allocatedKg
      : 0
  const deliveredKg =
    raw.deliveredKg !== undefined
      ? Math.max(0, roundKg(raw.deliveredKg))
      : lifecycleStatus === 'Delivered'
      ? allocatedKg
      : 0

  return {
    id: String(raw.id),
    allocationId: String(raw.allocationId || ''),
    surplusBatchId: String(raw.surplusBatchId || ''),
    partnerId: String(raw.partnerId || ''),
    partnerName: String(raw.partnerName || 'Community Partner').trim(),
    partnerCategory: String(raw.partnerCategory || 'NGO').trim(),
    partnerSnapshot: raw.partnerSnapshot || {
      id: String(raw.partnerId || ''),
      name: String(raw.partnerName || 'Community Partner').trim(),
      category: String(raw.partnerCategory || 'NGO').trim(),
    },
    mealDate: parseLocalDate(raw.mealDate) ? raw.mealDate : toLocalDateStr(new Date()),
    mealType: String(raw.mealType || 'Meal').trim(),
    dietaryClassification: String(raw.dietaryClassification || 'Vegetarian').trim(),
    items: Array.isArray(raw.items) ? raw.items : [],
    allocatedKg,
    acceptedKg,
    deliveredKg,
    // quantityKg reflects confirmed delivered kg once Delivered, else allocatedKg
    quantityKg: lifecycleStatus === 'Delivered' ? deliveredKg : allocatedKg,
    pickupOrDeliveryMethod: String(raw.pickupOrDeliveryMethod || 'Partner Pickup'),
    safeUseDeadline: String(raw.safeUseDeadline || ''),
    lifecycleStatus,
    acceptanceConfirmation: raw.acceptanceConfirmation || null,
    transportDetails: raw.transportDetails || null,
    deliveryAcknowledgement: raw.deliveryAcknowledgement || null,
    cancellationOrRejectionReason: String(raw.cancellationOrRejectionReason || '').trim(),
    statusHistory: Array.isArray(raw.statusHistory) ? raw.statusHistory : [],
    source: raw.source === 'demo' ? 'demo' : 'admin',
    createdAt: raw.createdAt || new Date().toISOString(),
    completedAt: raw.completedAt || null,
  }
}

// ── Surplus Status & Safety Assessment Helpers ───────────────────────────────

export function getSurplusBatchStatus(batch, assessment, now = new Date()) {
  if (!batch) return 'Pending Assessment'
  if (assessment?.decision === 'unsuitable') return 'Unsuitable for Donation'

  if (batch.safeUseDeadline) {
    const deadline = new Date(batch.safeUseDeadline)
    if (!Number.isNaN(deadline.getTime()) && now > deadline) {
      return 'Expired'
    }
  }

  if (!assessment || assessment.decision === 'pending') {
    return 'Pending Assessment'
  }

  if (
    roundKg(batch.availableKg) <= 0 &&
    roundKg(batch.reservedKg + batch.acceptedKg + batch.deliveredKg) > 0
  ) {
    return 'Fully Allocated'
  }

  if (roundKg(batch.availableKg) <= 0 && roundKg(batch.discardedKg) > 0) {
    return 'Unsuitable for Donation'
  }

  return 'Approved for Donation'
}

// ── Read-Only Selectors ──────────────────────────────────────────────────────

export function getSafetyAssessments() {
  return safeReadArray(SAFETY_ASSESSMENTS_KEY)
}

export function getSurplusBatches(includeDemo = false, now = new Date()) {
  const assessments = new Map(getSafetyAssessments().map(a => [a.id, a]))
  const list = safeReadArray(SURPLUS_BATCHES_KEY)
    .map(sanitizeSurplusBatch)
    .filter(Boolean)
    .map(b => {
      const assessment = assessments.get(b.safetyAssessmentId) || null
      return {
        ...b,
        safetyAssessment: assessment,
        computedStatus: getSurplusBatchStatus(b, assessment, now),
      }
    })

  const filtered = includeDemo ? list : list.filter(b => b.source !== 'demo')
  return filtered.sort((a, b) => b.mealDate.localeCompare(a.mealDate))
}

export function getDonationAllocations() {
  return safeReadArray(DONATION_ALLOCATIONS_KEY)
}

export function getDonationRecords(includeDemo = false) {
  const list = safeReadArray(DONATION_RECORDS_KEY)
    .map(sanitizeDonationRecord)
    .filter(Boolean)
  const filtered = includeDemo ? list : list.filter(d => d.source !== 'demo')
  return filtered.sort((a, b) => b.mealDate.localeCompare(a.mealDate))
}

export function getCompletedDonations(includeDemo = false) {
  return getDonationRecords(includeDemo).filter(
    d => d.lifecycleStatus === 'Delivered'
  )
}

export function getActiveDonations(includeDemo = false) {
  const activeStatuses = [
    'Awaiting Acceptance',
    'Accepted',
    'Partially Accepted',
    'Ready for Pickup',
    'In Transit',
  ]
  return getDonationRecords(includeDemo).filter(
    d => activeStatuses.includes(d.lifecycleStatus)
  )
}

// ── Surplus Registration & Safety Assessment Writes (Phase 2) ────────────────

export function registerSurplusBatch({
  mealDate,
  mealId,
  mealSessionId = null,
  menuSnapshot = '',
  items = [],
  preparationTime = '',
  assessmentTime = '',
  safeUseDeadline = '',
  storageConditions = '',
  packagingInfo = '',
  dietaryClassification = 'Vegetarian',
  allergens = '',
  notes = '',
  staffRef = '',
  safetyAssessment = {},
  submissionKey = '',
  now = new Date(),
}) {
  if (!parseLocalDate(mealDate)) {
    return { success: false, error: 'Please select a valid meal date.' }
  }
  if (!mealId || !String(mealId).trim()) {
    return { success: false, error: 'Please select a meal type.' }
  }
  if (!Array.isArray(items) || items.length === 0) {
    return { success: false, error: 'Please add at least one surplus food item.' }
  }
  if (!String(staffRef || '').trim()) {
    return { success: false, error: 'Responsible staff reference is required.' }
  }
  if (!safeUseDeadline || Number.isNaN(new Date(safeUseDeadline).getTime())) {
    return { success: false, error: 'Please specify a valid safe-use deadline.' }
  }
  if (!String(storageConditions || '').trim()) {
    return { success: false, error: 'Storage conditions are required.' }
  }
  if (!String(packagingInfo || '').trim()) {
    return { success: false, error: 'Packaging information is required.' }
  }

  const existingBatches = safeReadArray(SURPLUS_BATCHES_KEY)
  if (submissionKey && existingBatches.some(b => b.submissionKey === submissionKey)) {
    return {
      success: false,
      duplicate: true,
      error: 'Duplicate submission prevented: this surplus batch was already registered.',
    }
  }

  const cleanItems = []
  for (let i = 0; i < items.length; i += 1) {
    const row = items[i]
    const name = String(row?.name || '').trim()
    const qty = Number(row?.quantityKg ?? row?.registeredKg)
    if (!name) {
      return { success: false, error: `Item ${i + 1}: Food item name is required.` }
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      return { success: false, error: `${name}: Quantity in kg must be greater than 0.` }
    }
    cleanItems.push({
      itemId: `ITEM-${i + 1}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      name,
      dietaryType: DIETARY_CLASSIFICATIONS.includes(row?.dietaryType)
        ? row.dietaryType
        : dietaryClassification,
      allergens: String(row?.allergens || '').trim(),
      registeredKg: roundKg(qty),
      availableKg: roundKg(qty),
      reservedKg: 0,
      acceptedKg: 0,
      deliveredKg: 0,
      discardedKg: 0,
    })
  }

  const decision = SAFETY_CHECK_STATUSES.includes(safetyAssessment?.decision)
    ? safetyAssessment.decision
    : 'pending'

  const notServed = Boolean(safetyAssessment?.notServedToConsumers)
  const storageOk = Boolean(safetyAssessment?.storageAndHandlingOk)
  const packagingOk = Boolean(safetyAssessment?.packagingSuitability)
  const deadlineDate = new Date(safeUseDeadline)

  // Block plate waste / served food or expired deadlines from being approved
  if (decision === 'approved') {
    if (!notServed) {
      return {
        success: false,
        error: 'Cannot approve surplus: staff must confirm the food has NOT been served to consumers (no plate waste).',
      }
    }
    if (!storageOk || !packagingOk) {
      return {
        success: false,
        error: 'Cannot approve surplus: storage handling and packaging suitability checks must be confirmed.',
      }
    }
    if (now > deadlineDate) {
      return {
        success: false,
        error: 'Cannot approve surplus whose safe-use deadline has already passed.',
      }
    }
  }

  const totalQuantityKg = roundKg(cleanItems.reduce((s, it) => s + it.registeredKg, 0))
  const batchIds = new Set(existingBatches.map(b => b.id))
  const batchId = generateUniqueId('SUR', batchIds)

  const existingAssessments = safeReadArray(SAFETY_ASSESSMENTS_KEY)
  const assessIds = new Set(existingAssessments.map(a => a.id))
  const assessmentId = generateUniqueId('SAF', assessIds)
  const nowIso = now.toISOString()

  const assessmentRecord = {
    id: assessmentId,
    surplusBatchId: batchId,
    notServedToConsumers: notServed,
    storageAndHandlingOk: storageOk,
    preparationTime: String(preparationTime || '').trim(),
    holdingTime: String(safetyAssessment?.holdingTime || '').trim(),
    temperatureRecord: String(safetyAssessment?.temperatureRecord || '').trim(),
    packagingSuitability: packagingOk,
    dietaryClassification,
    allergens: String(allergens || '').trim(),
    safeUseDeadline,
    decision,
    assessorRef: String(safetyAssessment?.assessorRef || staffRef).trim(),
    assessedAt: nowIso,
    notes: String(safetyAssessment?.notes || '').trim(),
  }

  // If marked unsuitable at registration, move quantities to discardedKg so they cannot be allocated
  const finalItems =
    decision === 'unsuitable'
      ? cleanItems.map(it => ({
          ...it,
          availableKg: 0,
          discardedKg: it.registeredKg,
        }))
      : cleanItems

  const batchRecord = {
    id: batchId,
    mealDate,
    mealId: String(mealId).trim().toLowerCase(),
    mealSessionId,
    menuSnapshot: String(menuSnapshot || '').trim(),
    items: finalItems,
    totalQuantityKg,
    preparationTime: String(preparationTime || '').trim(),
    assessmentTime: String(assessmentTime || '').trim(),
    safeUseDeadline,
    storageConditions: String(storageConditions || '').trim(),
    packagingInfo: String(packagingInfo || '').trim(),
    dietaryClassification,
    allergens: String(allergens || '').trim(),
    notes: String(notes || '').trim(),
    staffRef: String(staffRef).trim(),
    safetyAssessmentId: assessmentId,
    submissionKey: submissionKey || `${mealDate}_${mealId}_${nowIso}`,
    source: 'admin',
    createdAt: nowIso,
    updatedAt: nowIso,
  }

  safeWriteArray(SAFETY_ASSESSMENTS_KEY, [assessmentRecord, ...existingAssessments])
  safeWriteArray(SURPLUS_BATCHES_KEY, [batchRecord, ...existingBatches])
  emitSurplusUpdate()

  return {
    success: true,
    batch: {
      ...sanitizeSurplusBatch(batchRecord),
      safetyAssessment: assessmentRecord,
      computedStatus: getSurplusBatchStatus(batchRecord, assessmentRecord, now),
    },
  }
}

export function updateSafetyAssessment(surplusBatchId, patch, now = new Date()) {
  const batches = safeReadArray(SURPLUS_BATCHES_KEY)
  const bIdx = batches.findIndex(b => b.id === surplusBatchId)
  if (bIdx === -1) return { success: false, error: 'Surplus batch not found.' }

  const batch = sanitizeSurplusBatch(batches[bIdx])
  const assessments = safeReadArray(SAFETY_ASSESSMENTS_KEY)
  const aIdx = assessments.findIndex(a => a.id === batch.safetyAssessmentId)
  if (aIdx === -1) return { success: false, error: 'Safety assessment record not found.' }

  const existingAssess = assessments[aIdx]
  const nextDecision = SAFETY_CHECK_STATUSES.includes(patch?.decision)
    ? patch.decision
    : existingAssess.decision
  const notServed =
    patch?.notServedToConsumers !== undefined
      ? Boolean(patch.notServedToConsumers)
      : Boolean(existingAssess.notServedToConsumers)
  const storageOk =
    patch?.storageAndHandlingOk !== undefined
      ? Boolean(patch.storageAndHandlingOk)
      : Boolean(existingAssess.storageAndHandlingOk)
  const packagingOk =
    patch?.packagingSuitability !== undefined
      ? Boolean(patch.packagingSuitability)
      : Boolean(existingAssess.packagingSuitability)

  if (nextDecision === 'approved') {
    if (!notServed || !storageOk || !packagingOk) {
      return {
        success: false,
        error: 'All safety confirmations (unserved food, storage handling, packaging) must be checked to approve.',
      }
    }
    const deadline = new Date(batch.safeUseDeadline)
    if (!Number.isNaN(deadline.getTime()) && now > deadline) {
      return {
        success: false,
        error: 'Cannot approve an expired surplus batch.',
      }
    }
  }

  const nowIso = now.toISOString()
  const updatedAssess = {
    ...existingAssess,
    ...patch,
    notServedToConsumers: notServed,
    storageAndHandlingOk: storageOk,
    packagingSuitability: packagingOk,
    decision: nextDecision,
    assessedAt: nowIso,
  }

  const nextBatches = [...batches]
  if (nextDecision === 'unsuitable') {
    const discardedItems = batch.items.map(it => ({
      ...it,
      discardedKg: roundKg(it.discardedKg + it.availableKg),
      availableKg: 0,
    }))
    nextBatches[bIdx] = { ...batches[bIdx], items: discardedItems, updatedAt: nowIso }
  } else {
    nextBatches[bIdx] = { ...batches[bIdx], updatedAt: nowIso }
  }

  const nextAssessments = [...assessments]
  nextAssessments[aIdx] = updatedAssess

  safeWriteArray(SAFETY_ASSESSMENTS_KEY, nextAssessments)
  safeWriteArray(SURPLUS_BATCHES_KEY, nextBatches)
  emitSurplusUpdate()

  return { success: true, assessment: updatedAssess }
}

/**
 * Explicitly discard remaining available stock (e.g. expired or spoiled).
 * Never returns discarded or expired food to available stock.
 */
export function markSurplusDiscarded(surplusBatchId, reason = 'Expired / unsafe to donate') {
  const batches = safeReadArray(SURPLUS_BATCHES_KEY)
  const idx = batches.findIndex(b => b.id === surplusBatchId)
  if (idx === -1) return { success: false, error: 'Surplus batch not found.' }

  const batch = sanitizeSurplusBatch(batches[idx])
  const nowIso = new Date().toISOString()
  const updatedItems = batch.items.map(it => ({
    ...it,
    discardedKg: roundKg(it.discardedKg + it.availableKg),
    availableKg: 0,
  }))

  batches[idx] = {
    ...batches[idx],
    items: updatedItems,
    notes: [batch.notes, `Discarded: ${reason}`].filter(Boolean).join(' · '),
    updatedAt: nowIso,
  }

  safeWriteArray(SURPLUS_BATCHES_KEY, batches)
  emitSurplusUpdate()
  return { success: true }
}

/**
 * Phase 3 allocation guard: blocks unapproved, unsuitable, expired, or
 * over-requested allocations without mutating stock.
 */
export function validateAllocationReadiness(batch, requestedItems = [], now = new Date()) {
  if (!batch) return { valid: false, error: 'Surplus batch not found.' }
  const status = getSurplusBatchStatus(batch, batch.safetyAssessment, now)
  if (status !== 'Approved for Donation') {
    return {
      valid: false,
      error: `Batch ${batch.id} cannot be allocated (current status: ${status}).`,
    }
  }
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    return { valid: false, error: 'Select at least one food item to allocate.' }
  }

  const itemById = new Map(batch.items.map(it => [it.itemId, it]))
  for (const req of requestedItems) {
    const target = itemById.get(req.itemId)
    const qty = Number(req.quantityKg)
    if (!target) return { valid: false, error: `Food item ${req.itemId} not found in batch.` }
    if (!Number.isFinite(qty) || qty <= 0) {
      return { valid: false, error: `${target.name}: Allocation quantity must be greater than 0.` }
    }
    if (qty > target.availableKg) {
      return {
        valid: false,
        error: `${target.name}: Requested ${qty} kg exceeds available ${target.availableKg} kg.`,
      }
    }
  }
  return { valid: true }
}

/**
 * Atomically validate and confirm multi-partner surplus allocations.
 * Revalidates safety, expiry, partner verification & capacity, and item
 * available quantities immediately before reserving stock.
 * Never marks donations as accepted or delivered automatically (starts as 'scheduled').
 */
export function confirmMultiPartnerAllocation({
  surplusBatchId,
  partnerAllocations = [],
  staffRef = 'Mess Admin',
  submissionKey = '',
  now = new Date(),
}) {
  if (!surplusBatchId) return { success: false, error: 'Please select a surplus batch.' }
  if (!Array.isArray(partnerAllocations) || partnerAllocations.length === 0) {
    return { success: false, error: 'Please add at least one partner allocation.' }
  }

  const existingAllocations = safeReadArray(DONATION_ALLOCATIONS_KEY)
  if (submissionKey && existingAllocations.some(a => a.submissionKey === submissionKey)) {
    return {
      success: false,
      duplicate: true,
      error: 'Duplicate allocation prevented: this reservation has already been confirmed.',
    }
  }

  const rawBatches = safeReadArray(SURPLUS_BATCHES_KEY)
  const bIdx = rawBatches.findIndex(b => b.id === surplusBatchId)
  if (bIdx === -1) return { success: false, error: 'Surplus batch not found.' }

  const assessments = new Map(getSafetyAssessments().map(a => [a.id, a]))
  const batch = sanitizeSurplusBatch(rawBatches[bIdx])
  const assessment = assessments.get(batch.safetyAssessmentId) || null
  const status = getSurplusBatchStatus(batch, assessment, now)

  if (status !== 'Approved for Donation') {
    return {
      success: false,
      error: `Cannot allocate batch ${batch.id}: current status is "${status}".`,
    }
  }

  const partnersById = new Map(getAllPartners(true).map(p => [p.id, p]))
  const itemById = new Map(batch.items.map(it => [it.itemId, it]))
  const totalRequestedByItem = new Map()
  const partnerTotals = new Map()

  for (const pa of partnerAllocations) {
    const partner = partnersById.get(pa.partnerId)
    if (!partner || partner.verificationStatus !== 'Verified' || !partner.isActive) {
      return {
        success: false,
        error: `Partner "${pa.partnerName || pa.partnerId}" is not Verified and active.`,
      }
    }

    const itemsList = Array.isArray(pa.items) ? pa.items.filter(it => Number(it.quantityKg) > 0) : []
    if (itemsList.length === 0) {
      return {
        success: false,
        error: `Please specify at least one positive item quantity for ${partner.name}.`,
      }
    }

    let partnerSum = 0
    for (const reqItem of itemsList) {
      const batchItem = itemById.get(reqItem.itemId)
      const qty = roundKg(reqItem.quantityKg)
      if (!batchItem) {
        return { success: false, error: `Food item ${reqItem.itemId} does not belong to this batch.` }
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        return { success: false, error: `${batchItem.name}: Quantity must be greater than 0.` }
      }

      // Check dietary compatibility at item level
      const rest = String(partner.dietaryRestrictions || '').toLowerCase()
      const itemDiet = String(batchItem.dietaryType || '').toLowerCase()
      if (
        (rest.includes('vegetarian only') || rest.includes('strict vegetarian') || rest.includes('pure veg')) &&
        (itemDiet.includes('non-vegetarian') || itemDiet.includes('eggitarian') || itemDiet.includes('mixed'))
      ) {
        return {
          success: false,
          error: `Incompatible food item "${batchItem.name}" (${batchItem.dietaryType}) for ${partner.name}.`,
        }
      }

      partnerSum = roundKg(partnerSum + qty)
      totalRequestedByItem.set(
        reqItem.itemId,
        roundKg((totalRequestedByItem.get(reqItem.itemId) || 0) + qty)
      )
    }

    const prevPartnerTotal = partnerTotals.get(partner.id) || 0
    const combinedPartnerTotal = roundKg(prevPartnerTotal + partnerSum)
    if (combinedPartnerTotal > partner.capacityEstimateKg) {
      return {
        success: false,
        error: `Allocation (${combinedPartnerTotal} kg) exceeds ${partner.name}'s confirmed capacity (${partner.capacityEstimateKg} kg).`,
      }
    }
    partnerTotals.set(partner.id, combinedPartnerTotal)
  }

  // Validate total requested across all partners does not exceed any item's availableKg
  for (const [itemId, totalReq] of totalRequestedByItem.entries()) {
    const item = itemById.get(itemId)
    if (totalReq > item.availableKg) {
      return {
        success: false,
        error: `Total allocated for "${item.name}" (${totalReq} kg) exceeds available (${item.availableKg} kg).`,
      }
    }
  }

  // Commit reservations atomically
  const nowIso = now.toISOString()
  const updatedItems = batch.items.map(it => {
    const req = totalRequestedByItem.get(it.itemId) || 0
    if (req <= 0) return it
    return {
      ...it,
      availableKg: roundKg(it.availableKg - req),
      reservedKg: roundKg(it.reservedKg + req),
    }
  })

  rawBatches[bIdx] = {
    ...rawBatches[bIdx],
    items: updatedItems,
    updatedAt: nowIso,
  }

  const existingDonations = safeReadArray(DONATION_RECORDS_KEY)
  const allocIds = new Set(existingAllocations.map(a => a.id))
  const donIds = new Set(existingDonations.map(d => d.id))

  const newAllocations = []
  const newDonations = []

  for (const pa of partnerAllocations) {
    const partner = partnersById.get(pa.partnerId)
    const itemsList = pa.items
      .filter(it => Number(it.quantityKg) > 0)
      .map(it => ({
        itemId: it.itemId,
        name: itemById.get(it.itemId)?.name || it.name,
        quantityKg: roundKg(it.quantityKg),
      }))
    const totalKg = roundKg(itemsList.reduce((s, it) => s + it.quantityKg, 0))
    const allocId = generateUniqueId('ALC', allocIds)
    const donId = generateUniqueId('DON', donIds)

    newAllocations.push({
      id: allocId,
      donationRecordId: donId,
      surplusBatchId: batch.id,
      partnerId: partner.id,
      partnerName: partner.name,
      items: itemsList,
      totalQuantityKg: totalKg,
      status: 'reserved',
      staffRef: String(staffRef).trim(),
      submissionKey: submissionKey || `${batch.id}_${nowIso}`,
      createdAt: nowIso,
    })

    newDonations.push({
      id: donId,
      allocationId: allocId,
      surplusBatchId: batch.id,
      partnerId: partner.id,
      partnerName: partner.name,
      partnerCategory: partner.category,
      partnerSnapshot: {
        id: partner.id,
        name: partner.name,
        category: partner.category,
        city: partner.city || '',
        area: partner.area || '',
        pickupAvailable: Boolean(partner.pickupAvailable),
        deliveryRequirements: partner.deliveryRequirements || '',
      },
      mealDate: batch.mealDate,
      mealType: batch.mealId.charAt(0).toUpperCase() + batch.mealId.slice(1),
      dietaryClassification: batch.dietaryClassification || 'Vegetarian',
      items: itemsList.map(it => ({
        ...it,
        allocatedKg: it.quantityKg,
        acceptedKg: 0,
        deliveredKg: 0,
      })),
      allocatedKg: totalKg,
      acceptedKg: 0,
      deliveredKg: 0,
      quantityKg: totalKg,
      pickupOrDeliveryMethod: partner.pickupAvailable ? 'Partner Pickup' : 'Campus Delivery',
      safeUseDeadline: batch.safeUseDeadline || '',
      lifecycleStatus: 'Awaiting Acceptance',
      acceptanceConfirmation: null,
      transportDetails: null,
      deliveryAcknowledgement: null,
      cancellationOrRejectionReason: '',
      statusHistory: [
        {
          fromStatus: null,
          toStatus: 'Awaiting Acceptance',
          timestamp: nowIso,
          actor: String(staffRef).trim(),
          remarks: 'Multi-partner allocation reserved; awaiting partner acceptance confirmation.',
        },
      ],
      source: 'admin',
      createdAt: nowIso,
      completedAt: null,
    })
  }

  safeWriteArray(SURPLUS_BATCHES_KEY, rawBatches)
  safeWriteArray(DONATION_ALLOCATIONS_KEY, [...newAllocations, ...existingAllocations])
  safeWriteArray(DONATION_RECORDS_KEY, [...newDonations, ...existingDonations])
  emitSurplusUpdate()

  return {
    success: true,
    allocations: newAllocations,
    donations: newDonations,
  }
}

/**
 * Validated Donation Lifecycle Transition Engine (Phase 4).
 * Enforces VALID_DONATION_TRANSITIONS, partial acceptance & partial delivery
 * quantity reconciliation, and batch stock release/discard rules.
 */
export function transitionDonationLifecycle(
  donationId,
  nextStatus,
  {
    actor = 'Mess Admin',
    remarks = '',
    acceptedItems = null,   // [{ itemId, acceptedKg }] for Accepted / Partially Accepted
    deliveredItems = null,  // [{ itemId, deliveredKg }] for Delivered
    acceptanceRef = '',
    transportDetails = null,
    acknowledgementRef = '',
    attachmentDataUrl = '',
    attachmentName = '',
    reason = '',
    now = new Date(),
  } = {}
) {
  if (!DONATION_LIFECYCLE_STATUSES.includes(nextStatus)) {
    return { success: false, error: `Invalid donation status "${nextStatus}".` }
  }

  const rawDonations = safeReadArray(DONATION_RECORDS_KEY)
  const dIdx = rawDonations.findIndex(d => d.id === donationId)
  if (dIdx === -1) return { success: false, error: 'Donation record not found.' }

  const current = sanitizeDonationRecord(rawDonations[dIdx])
  const prevStatus = current.lifecycleStatus

  const allowed = VALID_DONATION_TRANSITIONS[prevStatus] || []
  if (!allowed.includes(nextStatus)) {
    return {
      success: false,
      error: `Invalid state transition: cannot move from "${prevStatus}" to "${nextStatus}".`,
    }
  }

  const nowIso = now.toISOString()
  const rawBatches = safeReadArray(SURPLUS_BATCHES_KEY)
  const bIdx = rawBatches.findIndex(b => b.id === current.surplusBatchId)
  const batch = bIdx !== -1 ? sanitizeSurplusBatch(rawBatches[bIdx]) : null
  const assessments = new Map(getSafetyAssessments().map(a => [a.id, a]))
  const assessment = batch ? assessments.get(batch.safetyAssessmentId) || null : null

  const deadline = batch?.safeUseDeadline ? new Date(batch.safeUseDeadline) : null
  const isExpired = Boolean(deadline && !Number.isNaN(deadline.getTime()) && now > deadline)
  const isSuitable = assessment?.decision === 'approved'

  let updatedItems = current.items.map(it => ({
    ...it,
    allocatedKg: roundKg(it.allocatedKg ?? it.quantityKg),
    acceptedKg: roundKg(it.acceptedKg ?? 0),
    deliveredKg: roundKg(it.deliveredKg ?? 0),
  }))
  let nextAcceptedKg = current.acceptedKg
  let nextDeliveredKg = current.deliveredKg
  let resolvedNextStatus = nextStatus

  // ── 1. Acceptance / Partial Acceptance ──────────────────────────────────
  if (nextStatus === 'Accepted' || nextStatus === 'Partially Accepted') {
    if (isExpired) {
      return {
        success: false,
        error: 'Cannot accept donation: safe-use deadline has expired. Mark as Expired instead.',
      }
    }
    const accMap = Array.isArray(acceptedItems)
      ? new Map(acceptedItems.map(a => [a.itemId, roundKg(a.acceptedKg)]))
      : null

    let sumAccepted = 0
    let anyPartial = false
    for (const it of updatedItems) {
      const acc = accMap ? accMap.get(it.itemId) ?? 0 : it.allocatedKg
      if (!Number.isFinite(acc) || acc < 0) {
        return { success: false, error: `${it.name}: Accepted quantity cannot be negative.` }
      }
      if (acc > it.allocatedKg) {
        return {
          success: false,
          error: `${it.name}: Accepted quantity (${acc} kg) cannot exceed allocated (${it.allocatedKg} kg).`,
        }
      }
      if (acc < it.allocatedKg) anyPartial = true
      it.acceptedKg = acc
      sumAccepted = roundKg(sumAccepted + acc)
    }

    if (sumAccepted <= 0) {
      return {
        success: false,
        error: 'Total accepted quantity must be greater than 0 kg (otherwise mark as Rejected).',
      }
    }

    resolvedNextStatus = anyPartial ? 'Partially Accepted' : 'Accepted'
    nextAcceptedKg = sumAccepted

    // Reconcile batch: move reserved -> accepted, release unaccepted diff if suitable & not expired
    if (bIdx !== -1 && batch) {
      const itemById = new Map(updatedItems.map(it => [it.itemId, it]))
      const nextBatchItems = batch.items.map(bit => {
        const dItem = itemById.get(bit.itemId)
        if (!dItem) return bit
        const unaccepted = roundKg(dItem.allocatedKg - dItem.acceptedKg)
        return {
          ...bit,
          reservedKg: Math.max(0, roundKg(bit.reservedKg - dItem.allocatedKg)),
          acceptedKg: roundKg(bit.acceptedKg + dItem.acceptedKg),
          availableKg: isSuitable && !isExpired ? roundKg(bit.availableKg + unaccepted) : bit.availableKg,
          discardedKg: isSuitable && !isExpired ? bit.discardedKg : roundKg(bit.discardedKg + unaccepted),
        }
      })
      rawBatches[bIdx] = { ...rawBatches[bIdx], items: nextBatchItems, updatedAt: nowIso }
    }
  }

  // ── 2. Delivery Confirmation (Partial or Full) ──────────────────────────
  if (nextStatus === 'Delivered') {
    const delMap = Array.isArray(deliveredItems)
      ? new Map(deliveredItems.map(d => [d.itemId, roundKg(d.deliveredKg)]))
      : null

    let sumDelivered = 0
    for (const it of updatedItems) {
      const del = delMap ? delMap.get(it.itemId) ?? 0 : it.acceptedKg
      if (!Number.isFinite(del) || del < 0) {
        return { success: false, error: `${it.name}: Delivered quantity cannot be negative.` }
      }
      if (del > it.acceptedKg) {
        return {
          success: false,
          error: `${it.name}: Delivered quantity (${del} kg) cannot exceed accepted (${it.acceptedKg} kg).`,
        }
      }
      it.deliveredKg = del
      sumDelivered = roundKg(sumDelivered + del)
    }

    if (sumDelivered <= 0) {
      return { success: false, error: 'Total delivered quantity must be greater than 0 kg.' }
    }

    nextDeliveredKg = sumDelivered

    if (bIdx !== -1 && batch) {
      const itemById = new Map(updatedItems.map(it => [it.itemId, it]))
      const nextBatchItems = batch.items.map(bit => {
        const dItem = itemById.get(bit.itemId)
        if (!dItem) return bit
        const undelivered = roundKg(dItem.acceptedKg - dItem.deliveredKg)
        return {
          ...bit,
          acceptedKg: Math.max(0, roundKg(bit.acceptedKg - dItem.acceptedKg)),
          deliveredKg: roundKg(bit.deliveredKg + dItem.deliveredKg),
          // Any accepted food not delivered is marked discarded (never returned to available)
          discardedKg: roundKg(bit.discardedKg + undelivered),
        }
      })
      rawBatches[bIdx] = { ...rawBatches[bIdx], items: nextBatchItems, updatedAt: nowIso }
    }
  }

  // ── 3. Rejection / Cancellation / Expiry Reconciliation ───────────────────
  if (nextStatus === 'Rejected' || nextStatus === 'Cancelled' || nextStatus === 'Expired') {
    if ((nextStatus === 'Rejected' || nextStatus === 'Cancelled') && !String(reason || remarks).trim()) {
      return { success: false, error: `Please provide a reason for ${nextStatus.toLowerCase()}.` }
    }

    const wasAccepted =
      prevStatus === 'Accepted' ||
      prevStatus === 'Partially Accepted' ||
      prevStatus === 'Ready for Pickup' ||
      prevStatus === 'In Transit'

    if (bIdx !== -1 && batch) {
      const itemById = new Map(updatedItems.map(it => [it.itemId, it]))
      const canReleaseToAvailable = nextStatus !== 'Expired' && isSuitable && !isExpired

      const nextBatchItems = batch.items.map(bit => {
        const dItem = itemById.get(bit.itemId)
        if (!dItem) return bit
        const heldQty = wasAccepted ? dItem.acceptedKg : dItem.allocatedKg
        return {
          ...bit,
          reservedKg: wasAccepted ? bit.reservedKg : Math.max(0, roundKg(bit.reservedKg - heldQty)),
          acceptedKg: wasAccepted ? Math.max(0, roundKg(bit.acceptedKg - heldQty)) : bit.acceptedKg,
          availableKg: canReleaseToAvailable ? roundKg(bit.availableKg + heldQty) : bit.availableKg,
          discardedKg: canReleaseToAvailable ? bit.discardedKg : roundKg(bit.discardedKg + heldQty),
        }
      })
      rawBatches[bIdx] = { ...rawBatches[bIdx], items: nextBatchItems, updatedAt: nowIso }
    }
  }

  const historyEntry = {
    fromStatus: prevStatus,
    toStatus: resolvedNextStatus,
    timestamp: nowIso,
    actor: String(actor || 'Mess Admin').trim(),
    remarks: String(remarks || reason || '').trim(),
  }

  const updatedDonation = {
    ...current,
    items: updatedItems,
    acceptedKg: nextAcceptedKg,
    deliveredKg: nextDeliveredKg,
    quantityKg: resolvedNextStatus === 'Delivered' ? nextDeliveredKg : current.allocatedKg,
    lifecycleStatus: resolvedNextStatus,
    acceptanceConfirmation:
      resolvedNextStatus === 'Accepted' || resolvedNextStatus === 'Partially Accepted'
        ? {
            confirmedAt: nowIso,
            actor: String(actor).trim(),
            reference: String(acceptanceRef || '').trim(),
            notes: String(remarks || '').trim(),
          }
        : current.acceptanceConfirmation,
    transportDetails:
      resolvedNextStatus === 'In Transit'
        ? {
            vehicleOrPerson: String(transportDetails?.vehicleOrPerson || 'Partner Pickup / Mess Van').trim(),
            dispatchedAt: nowIso,
            notes: String(transportDetails?.notes || remarks || '').trim(),
          }
        : current.transportDetails,
    deliveryAcknowledgement:
      resolvedNextStatus === 'Delivered'
        ? {
            acknowledgedAt: nowIso,
            actor: String(actor).trim(),
            reference: String(acknowledgementRef || '').trim(),
            attachmentDataUrl: String(attachmentDataUrl || ''),
            attachmentName: String(attachmentName || ''),
            notes: String(remarks || 'Delivery confirmed').trim(),
          }
        : current.deliveryAcknowledgement,
    cancellationOrRejectionReason:
      resolvedNextStatus === 'Rejected' || resolvedNextStatus === 'Cancelled' || resolvedNextStatus === 'Expired'
        ? String(reason || remarks || resolvedNextStatus).trim()
        : current.cancellationOrRejectionReason,
    completedAt: resolvedNextStatus === 'Delivered' ? nowIso : current.completedAt,
    statusHistory: [...(current.statusHistory || []), historyEntry],
  }

  rawDonations[dIdx] = updatedDonation
  if (bIdx !== -1) {
    safeWriteArray(SURPLUS_BATCHES_KEY, rawBatches)
  }
  safeWriteArray(DONATION_RECORDS_KEY, rawDonations)
  emitSurplusUpdate()

  return { success: true, donation: updatedDonation }
}

// Backwards-compatible wrapper for Phase 3 callers
export function updateDonationLifecycleStatus(donationId, nextStatus, opts = {}) {
  const mapped =
    nextStatus === 'dispatched'
      ? 'In Transit'
      : nextStatus === 'acknowledged' || nextStatus === 'delivered'
      ? 'Delivered'
      : nextStatus === 'cancelled'
      ? 'Cancelled'
      : nextStatus
  return transitionDonationLifecycle(donationId, mapped, {
    ...opts,
    remarks: opts.acknowledgementNote || opts.remarks || '',
  })
}

// ── Community Impact & Trends ────────────────────────────────────────────────

export function getCommunityImpactSummary(includeDemo = false) {
  const batches = getSurplusBatches(includeDemo)
  const completed = getCompletedDonations(includeDemo)
  const partnerCountFromDirectory = getParticipatingPartnerCount(includeDemo)

  const totalFoodRescuedKg = +completed
    .reduce((sum, d) => sum + (Number(d.quantityKg) || 0), 0)
    .toFixed(1)

  const estimatedMealEquivalents =
    totalFoodRescuedKg > 0 ? Math.round(totalFoodRescuedKg / AVG_MEAL_EQUIVALENT_KG) : 0

  const uniquePartnerIds = new Set(completed.map(d => d.partnerId).filter(Boolean))
  const participatingOrganizations = Math.max(
    partnerCountFromDirectory,
    uniquePartnerIds.size
  )

  const totalIdentifiedSurplusKg = +batches
    .reduce((sum, b) => sum + (Number(b.totalQuantityKg) || 0), 0)
    .toFixed(1)

  const foodRescueRate =
    totalIdentifiedSurplusKg > 0
      ? +Math.min(100, (totalFoodRescuedKg / totalIdentifiedSurplusKg) * 100).toFixed(1)
      : null

  return {
    totalFoodRescuedKg,
    estimatedMealEquivalents,
    completedDonationsCount: completed.length,
    participatingOrganizations,
    foodRescueRate,
    hasData: completed.length > 0 || batches.length > 0,
  }
}

export function getDonationTrends(includeDemo = false, granularity = 'daily') {
  const completed = getCompletedDonations(includeDemo)
  const map = new Map()

  completed.forEach(d => {
    let key = d.mealDate
    if (granularity === 'weekly') {
      const dt = parseLocalDate(d.mealDate)
      if (dt) {
        const day = dt.getDay()
        const diff = day === 0 ? -6 : 1 - day
        dt.setDate(dt.getDate() + diff)
        key = toLocalDateStr(dt)
      }
    } else if (granularity === 'monthly') {
      key = String(d.mealDate || '').slice(0, 7) // YYYY-MM
    }

    const cur = map.get(key) || { date: key, quantityKg: 0, count: 0 }
    cur.quantityKg = +(cur.quantityKg + (Number(d.deliveredKg || d.quantityKg) || 0)).toFixed(1)
    cur.count += 1
    map.set(key, cur)
  })

  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date))
}

export function getMealWiseContributionSummary(includeDemo = false) {
  const completed = getCompletedDonations(includeDemo)
  const meals = ['Breakfast', 'Lunch', 'Snacks', 'Dinner']
  return meals.map(mealType => {
    const list = completed.filter(
      d => String(d.mealType || '').toLowerCase() === mealType.toLowerCase()
    )
    const quantityKg = +list
      .reduce((s, d) => s + (Number(d.deliveredKg || d.quantityKg) || 0), 0)
      .toFixed(1)
    return {
      mealType,
      count: list.length,
      quantityKg,
    }
  })
}

// ── Phase 4 Demo Mode Seeder (Idempotent & Logically Isolated) ───────────────

export function ensureBeyondDemoSeeded() {
  const existingPartners = safeReadArray(DONATION_PARTNERS_KEY)
  const existingDonations = safeReadArray(DONATION_RECORDS_KEY)
  if (
    existingPartners.some(p => p.source === 'demo') ||
    existingDonations.some(d => d.source === 'demo')
  ) {
    return { seeded: false }
  }

  const today = new Date()
  const offsetDate = (daysAgo) => {
    const d = new Date(today)
    d.setDate(d.getDate() - daysAgo)
    return toLocalDateStr(d)
  }

  const demoPartners = [
    {
      id: 'PTR-DEMO-1',
      name: 'Demo — Annapurna Community Kitchen',
      category: 'Community Kitchen',
      city: 'Rajpura',
      area: 'Central Sector',
      verificationStatus: 'Verified',
      publicSummary: 'Fictional demonstration partner serving daily community meals.',
      capacityEstimateKg: 45,
      pickupAvailable: true,
      isActive: true,
      source: 'demo',
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'PTR-DEMO-2',
      name: 'Demo — Ashiana Old Age Home',
      category: 'Old Age Home',
      city: 'Rajpura',
      area: 'Patiala Road',
      verificationStatus: 'Verified',
      publicSummary: 'Fictional demonstration residential elder care facility.',
      capacityEstimateKg: 30,
      pickupAvailable: true,
      isActive: true,
      source: 'demo',
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'PTR-DEMO-3',
      name: 'Demo — Udaan Bal Ashram',
      category: 'Orphanage',
      city: 'Rajpura',
      area: 'Model Town',
      verificationStatus: 'Verified',
      publicSummary: 'Fictional demonstration children care home.',
      capacityEstimateKg: 25,
      pickupAvailable: false,
      deliveryRequirements: 'Campus van delivery',
      isActive: true,
      source: 'demo',
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'PTR-DEMO-4',
      name: 'Demo — Hope Food Bank',
      category: 'Food Bank',
      city: 'Rajpura',
      area: 'GT Road',
      verificationStatus: 'Verified',
      publicSummary: 'Fictional demonstration regional food recovery hub.',
      capacityEstimateKg: 50,
      pickupAvailable: true,
      isActive: true,
      source: 'demo',
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
  ]

  const demoBatches = [
    {
      id: 'SUR-DEMO-1',
      mealDate: offsetDate(10),
      mealId: 'lunch',
      menuSnapshot: 'Rajmah · Jeera Aloo · Rice · Roti',
      items: [{ itemId: 'ITEM-D1', name: 'Rajmah & Rice', dietaryType: 'Vegetarian', registeredKg: 28, availableKg: 0, reservedKg: 0, acceptedKg: 0, deliveredKg: 28, discardedKg: 0 }],
      totalQuantityKg: 28,
      safetyAssessmentId: 'SAF-DEMO-1',
      staffRef: 'Demo Staff',
      source: 'demo',
      createdAt: today.toISOString(),
    },
    {
      id: 'SUR-DEMO-2',
      mealDate: offsetDate(4),
      mealId: 'dinner',
      menuSnapshot: 'Yellow Dal Tadka · Rice · Roti',
      items: [{ itemId: 'ITEM-D2', name: 'Dal Tadka & Roti', dietaryType: 'Vegetarian', registeredKg: 22, availableKg: 0, reservedKg: 0, acceptedKg: 0, deliveredKg: 20, discardedKg: 2 }],
      totalQuantityKg: 22,
      safetyAssessmentId: 'SAF-DEMO-2',
      staffRef: 'Demo Staff',
      source: 'demo',
      createdAt: today.toISOString(),
    },
    {
      id: 'SUR-DEMO-3',
      mealDate: offsetDate(1),
      mealId: 'lunch',
      menuSnapshot: 'Kadhai Paneer · Dal · Rice',
      items: [{ itemId: 'ITEM-D3', name: 'Dal & Rice', dietaryType: 'Vegetarian', registeredKg: 18, availableKg: 6, reservedKg: 12, acceptedKg: 0, deliveredKg: 0, discardedKg: 0 }],
      totalQuantityKg: 18,
      safetyAssessmentId: 'SAF-DEMO-3',
      staffRef: 'Demo Staff',
      source: 'demo',
      createdAt: today.toISOString(),
    },
  ]

  const demoSafety = [
    { id: 'SAF-DEMO-1', surplusBatchId: 'SUR-DEMO-1', notServedToConsumers: true, storageAndHandlingOk: true, packagingSuitability: true, decision: 'approved' },
    { id: 'SAF-DEMO-2', surplusBatchId: 'SUR-DEMO-2', notServedToConsumers: true, storageAndHandlingOk: true, packagingSuitability: true, decision: 'approved' },
    { id: 'SAF-DEMO-3', surplusBatchId: 'SUR-DEMO-3', notServedToConsumers: true, storageAndHandlingOk: true, packagingSuitability: true, decision: 'approved' },
  ]

  const demoDonations = [
    {
      id: 'DON-DEMO-1',
      surplusBatchId: 'SUR-DEMO-1',
      partnerId: 'PTR-DEMO-1',
      partnerName: 'Demo — Annapurna Community Kitchen',
      partnerCategory: 'Community Kitchen',
      mealDate: offsetDate(10),
      mealType: 'Lunch',
      dietaryClassification: 'Vegetarian',
      allocatedKg: 28,
      acceptedKg: 28,
      deliveredKg: 28,
      quantityKg: 28,
      lifecycleStatus: 'Delivered',
      statusHistory: [{ fromStatus: 'In Transit', toStatus: 'Delivered', timestamp: today.toISOString(), actor: 'Demo Staff', remarks: 'Fictional demo delivery' }],
      source: 'demo',
      createdAt: today.toISOString(),
      completedAt: today.toISOString(),
    },
    {
      id: 'DON-DEMO-2',
      surplusBatchId: 'SUR-DEMO-2',
      partnerId: 'PTR-DEMO-2',
      partnerName: 'Demo — Ashiana Old Age Home',
      partnerCategory: 'Old Age Home',
      mealDate: offsetDate(4),
      mealType: 'Dinner',
      dietaryClassification: 'Vegetarian',
      allocatedKg: 20,
      acceptedKg: 20,
      deliveredKg: 20,
      quantityKg: 20,
      lifecycleStatus: 'Delivered',
      statusHistory: [{ fromStatus: 'In Transit', toStatus: 'Delivered', timestamp: today.toISOString(), actor: 'Demo Staff', remarks: 'Fictional demo delivery' }],
      source: 'demo',
      createdAt: today.toISOString(),
      completedAt: today.toISOString(),
    },
    {
      id: 'DON-DEMO-3',
      surplusBatchId: 'SUR-DEMO-3',
      partnerId: 'PTR-DEMO-3',
      partnerName: 'Demo — Udaan Bal Ashram',
      partnerCategory: 'Orphanage',
      mealDate: offsetDate(1),
      mealType: 'Lunch',
      dietaryClassification: 'Vegetarian',
      allocatedKg: 12,
      acceptedKg: 0,
      deliveredKg: 0,
      quantityKg: 12,
      lifecycleStatus: 'Awaiting Acceptance',
      statusHistory: [{ fromStatus: null, toStatus: 'Awaiting Acceptance', timestamp: today.toISOString(), actor: 'Demo Staff', remarks: 'Pending partner confirmation' }],
      source: 'demo',
      createdAt: today.toISOString(),
    },
    {
      id: 'DON-DEMO-4',
      surplusBatchId: 'SUR-DEMO-2',
      partnerId: 'PTR-DEMO-4',
      partnerName: 'Demo — Hope Food Bank',
      partnerCategory: 'Food Bank',
      mealDate: offsetDate(4),
      mealType: 'Dinner',
      dietaryClassification: 'Vegetarian',
      allocatedKg: 2,
      acceptedKg: 0,
      deliveredKg: 0,
      quantityKg: 2,
      lifecycleStatus: 'Rejected',
      cancellationOrRejectionReason: 'Demo — Transport unavailable at late hour',
      statusHistory: [{ fromStatus: 'Awaiting Acceptance', toStatus: 'Rejected', timestamp: today.toISOString(), actor: 'Demo Staff', remarks: 'Transport unavailable' }],
      source: 'demo',
      createdAt: today.toISOString(),
    },
  ]

  safeWriteArray(DONATION_PARTNERS_KEY, [...existingPartners, ...demoPartners])
  safeWriteArray(SURPLUS_BATCHES_KEY, [...safeReadArray(SURPLUS_BATCHES_KEY), ...demoBatches])
  safeWriteArray(SAFETY_ASSESSMENTS_KEY, [...safeReadArray(SAFETY_ASSESSMENTS_KEY), ...demoSafety])
  safeWriteArray(DONATION_RECORDS_KEY, [...existingDonations, ...demoDonations])
  return { seeded: true }
}

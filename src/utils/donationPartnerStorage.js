// ─── Donation Partner Storage Utility (Phase 1 + Phase 2) ───────────────────
// Pure JS module — no React. Manages food recovery organizations, explicit
// administrative verification workflows, and archiving in localStorage under
// `plateSyncDonationPartners`. Public selectors strip private contact details.
// ---------------------------------------------------------------------------

export const DONATION_PARTNERS_KEY = 'plateSyncDonationPartners'

export const PARTNER_CATEGORIES = [
  'Food Recovery Agency',
  'Food Bank',
  'NGO',
  'Orphanage',
  'Old Age Home',
  'Community Kitchen',
  'Homeless Shelter',
  'Other Eligible Charitable Organization',
]

export const PARTNER_VERIFICATION_STATUSES = [
  'Potential Partner',
  'Verification Pending',
  'Verified',
  'Temporarily Unavailable',
  'Archived',
]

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

function emitPartnerUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('plateSyncPartnerUpdate'))
  }
}

function generatePartnerId(existingIds = new Set()) {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  let id = ''
  let attempts = 0
  do {
    const rand = Math.random().toString(36).slice(2, 7).toUpperCase()
    id = `PTR-${datePart}-${rand}`
    attempts += 1
  } while (existingIds.has(id) && attempts < 25)
  if (existingIds.has(id)) {
    id = `PTR-${datePart}-${Date.now().toString(36).toUpperCase()}`
  }
  existingIds.add(id)
  return id
}

function normalizeVerificationStatus(rawStatus) {
  const s = String(rawStatus || '').trim()
  if (s.toLowerCase() === 'verified') return 'Verified'
  if (s.toLowerCase() === 'pending') return 'Verification Pending'
  if (s.toLowerCase() === 'potential') return 'Potential Partner'
  if (PARTNER_VERIFICATION_STATUSES.includes(s)) return s
  return 'Potential Partner'
}

function sanitizePartnerRecord(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id || !raw.name) return null
  const cap = Number(raw.capacityEstimateKg)
  const verificationStatus = normalizeVerificationStatus(raw.verificationStatus)
  return {
    id: String(raw.id),
    name: String(raw.name).trim(),
    category: PARTNER_CATEGORIES.includes(raw.category) ? raw.category : 'Other Eligible Charitable Organization',
    city: String(raw.city || '').trim(),
    area: String(raw.area || '').trim(),
    address: String(raw.address || '').trim(),
    latitude: raw.latitude !== undefined && raw.latitude !== '' ? String(raw.latitude).trim() : '',
    longitude: raw.longitude !== undefined && raw.longitude !== '' ? String(raw.longitude).trim() : '',
    registrationRef: String(raw.registrationRef || '').trim(),
    verificationStatus,
    publicSummary: String(raw.publicSummary || '').trim(),
    capacityEstimateKg: Number.isFinite(cap) && cap >= 0 ? cap : 0,
    operatingHours: String(raw.operatingHours || '').trim(),
    dietaryRestrictions: String(raw.dietaryRestrictions || '').trim(),
    acceptedFoodTypes: Array.isArray(raw.acceptedFoodTypes) ? raw.acceptedFoodTypes : [],
    allergenLimitations: String(raw.allergenLimitations || '').trim(),
    pickupAvailable: Boolean(raw.pickupAvailable),
    deliveryRequirements: String(raw.deliveryRequirements || '').trim(),
    isActive: verificationStatus !== 'Archived' && raw.isActive !== false,
    lastConfirmedAt: raw.lastConfirmedAt || null,
    archivedAt: raw.archivedAt || null,
    // Private internal fields (never returned by getPublicPartners)
    contactPerson: String(raw.contactPerson || '').trim(),
    contactPhone: String(raw.contactPhone || '').trim(),
    contactEmail: String(raw.contactEmail || '').trim(),
    internalNotes: String(raw.internalNotes || '').trim(),
    verificationHistory: Array.isArray(raw.verificationHistory) ? raw.verificationHistory : [],
    source: raw.source === 'demo' ? 'demo' : 'admin',
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
  }
}

// ── Queries ──────────────────────────────────────────────────────────────────

export function getAllPartners(includeDemo = false) {
  const list = safeReadArray(DONATION_PARTNERS_KEY)
    .map(sanitizePartnerRecord)
    .filter(Boolean)
  const filtered = includeDemo ? list : list.filter(p => p.source !== 'demo')
  return filtered.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
}

/**
 * Public-safe partner selector: returns only Verified, active partners
 * with all private contact details, coordinates, and internal notes stripped.
 */
export function getPublicPartners(includeDemo = false) {
  return getAllPartners(includeDemo)
    .filter(p => p.isActive && p.verificationStatus === 'Verified')
    .map(p => ({
      id: p.id,
      name: p.name,
      category: p.category,
      city: p.city,
      area: p.area,
      publicSummary: p.publicSummary,
      acceptedFoodTypes: p.acceptedFoodTypes,
      source: p.source,
    }))
}

export function getParticipatingPartnerCount(includeDemo = false) {
  return getPublicPartners(includeDemo).length
}

export function isPartnerReferencedInDonations(partnerId) {
  if (!partnerId) return false
  const donations = safeReadArray('plateSyncDonationRecords')
  const allocations = safeReadArray('plateSyncDonationAllocations')
  return (
    donations.some(d => d.partnerId === partnerId) ||
    allocations.some(a => a.partnerId === partnerId)
  )
}

// ── CRUD & Explicit Verification (Phase 2) ───────────────────────────────────

export function addPartner(payload) {
  const name = String(payload?.name || '').trim()
  if (!name) return { success: false, error: 'Organization name is required.' }
  if (!PARTNER_CATEGORIES.includes(payload?.category)) {
    return { success: false, error: 'Please select a valid organization category.' }
  }
  const capacity = Number(payload?.capacityEstimateKg ?? 0)
  if (!Number.isFinite(capacity) || capacity < 0) {
    return { success: false, error: 'Food acceptance capacity must be 0 or greater.' }
  }

  const existing = safeReadArray(DONATION_PARTNERS_KEY)
  const duplicate = existing.find(
    p =>
      p.verificationStatus !== 'Archived' &&
      String(p.name || '').trim().toLowerCase() === name.toLowerCase()
  )
  if (duplicate) {
    return { success: false, error: `An active partner named "${duplicate.name}" already exists.` }
  }

  const ids = new Set(existing.map(p => p.id))
  const nowIso = new Date().toISOString()

  // New partners cannot bypass verification simply by being added
  const requestedStatus = normalizeVerificationStatus(payload?.verificationStatus)
  const initialStatus =
    requestedStatus === 'Verified' ? 'Verification Pending' : requestedStatus

  const record = sanitizePartnerRecord({
    ...payload,
    id: generatePartnerId(ids),
    name,
    capacityEstimateKg: capacity,
    verificationStatus: initialStatus,
    verificationHistory: [
      {
        status: initialStatus,
        timestamp: nowIso,
        actor: String(payload?.createdBy || 'Admin').trim(),
        note: 'Partner profile created; administrative verification required before Verified status.',
      },
    ],
    source: 'admin',
    createdAt: nowIso,
    updatedAt: nowIso,
  })

  if (!safeWriteArray(DONATION_PARTNERS_KEY, [record, ...existing])) {
    return { success: false, error: 'Unable to save partner to browser storage.' }
  }

  emitPartnerUpdate()
  return { success: true, partner: record }
}

export function updatePartner(id, updates) {
  const existing = safeReadArray(DONATION_PARTNERS_KEY)
  const idx = existing.findIndex(p => p.id === id)
  if (idx === -1) return { success: false, error: 'Partner record not found.' }

  const current = sanitizePartnerRecord(existing[idx])
  const nextName = updates?.name !== undefined ? String(updates.name).trim() : current.name
  if (!nextName) return { success: false, error: 'Organization name is required.' }

  const cap =
    updates?.capacityEstimateKg !== undefined
      ? Number(updates.capacityEstimateKg)
      : current.capacityEstimateKg
  if (!Number.isFinite(cap) || cap < 0) {
    return { success: false, error: 'Food acceptance capacity must be 0 or greater.' }
  }

  // Prevent silently setting Verified via generic updatePartner without verifyPartner()
  const nextStatus =
    updates?.verificationStatus && updates.verificationStatus !== 'Verified'
      ? normalizeVerificationStatus(updates.verificationStatus)
      : current.verificationStatus

  const updated = sanitizePartnerRecord({
    ...current,
    ...updates,
    id: current.id,
    name: nextName,
    capacityEstimateKg: cap,
    verificationStatus: nextStatus,
    updatedAt: new Date().toISOString(),
  })

  const nextList = [...existing]
  nextList[idx] = updated
  safeWriteArray(DONATION_PARTNERS_KEY, nextList)
  emitPartnerUpdate()
  return { success: true, partner: updated }
}

/**
 * Explicit administrative verification requiring contact confirmation,
 * willingness to accept cooked surplus, and suitable handling arrangements.
 */
export function verifyPartner(
  id,
  {
    contactConfirmed = false,
    willingToAcceptCookedSurplus = false,
    handlingArrangementsConfirmed = false,
    verifiedBy = 'Mess Admin',
    notes = '',
  } = {}
) {
  if (!contactConfirmed || !willingToAcceptCookedSurplus || !handlingArrangementsConfirmed) {
    return {
      success: false,
      error:
        'All three verification confirmations (contact, willingness to accept cooked surplus, and handling arrangements) are required.',
    }
  }

  const existing = safeReadArray(DONATION_PARTNERS_KEY)
  const idx = existing.findIndex(p => p.id === id)
  if (idx === -1) return { success: false, error: 'Partner record not found.' }

  const current = sanitizePartnerRecord(existing[idx])
  if (current.verificationStatus === 'Archived') {
    return { success: false, error: 'Cannot verify an archived partner.' }
  }

  const nowIso = new Date().toISOString()
  const historyEntry = {
    status: 'Verified',
    timestamp: nowIso,
    actor: String(verifiedBy || 'Mess Admin').trim(),
    contactConfirmed: true,
    willingToAcceptCookedSurplus: true,
    handlingArrangementsConfirmed: true,
    note:
      String(notes || '').trim() ||
      'Administrative verification completed (not a government certification).',
  }

  const updated = sanitizePartnerRecord({
    ...current,
    verificationStatus: 'Verified',
    isActive: true,
    lastConfirmedAt: nowIso,
    updatedAt: nowIso,
    verificationHistory: [historyEntry, ...(current.verificationHistory || [])],
  })

  const nextList = [...existing]
  nextList[idx] = updated
  safeWriteArray(DONATION_PARTNERS_KEY, nextList)
  emitPartnerUpdate()
  return { success: true, partner: updated }
}

export function setPartnerAvailability(id, nextStatus, actor = 'Mess Admin') {
  if (nextStatus !== 'Verified' && nextStatus !== 'Temporarily Unavailable') {
    return { success: false, error: 'Invalid availability status.' }
  }
  const existing = safeReadArray(DONATION_PARTNERS_KEY)
  const idx = existing.findIndex(p => p.id === id)
  if (idx === -1) return { success: false, error: 'Partner record not found.' }

  const current = sanitizePartnerRecord(existing[idx])
  const nowIso = new Date().toISOString()
  const updated = sanitizePartnerRecord({
    ...current,
    verificationStatus: nextStatus,
    lastConfirmedAt: nextStatus === 'Verified' ? nowIso : current.lastConfirmedAt,
    updatedAt: nowIso,
    verificationHistory: [
      {
        status: nextStatus,
        timestamp: nowIso,
        actor,
        note: `Availability updated to ${nextStatus}.`,
      },
      ...(current.verificationHistory || []),
    ],
  })

  const nextList = [...existing]
  nextList[idx] = updated
  safeWriteArray(DONATION_PARTNERS_KEY, nextList)
  emitPartnerUpdate()
  return { success: true, partner: updated }
}

export function archivePartner(id, reason = 'Archived by administrator', actor = 'Mess Admin') {
  const existing = safeReadArray(DONATION_PARTNERS_KEY)
  const idx = existing.findIndex(p => p.id === id)
  if (idx === -1) return { success: false, error: 'Partner record not found.' }

  const current = sanitizePartnerRecord(existing[idx])
  const nowIso = new Date().toISOString()

  const updated = sanitizePartnerRecord({
    ...current,
    verificationStatus: 'Archived',
    isActive: false,
    archivedAt: nowIso,
    updatedAt: nowIso,
    verificationHistory: [
      {
        status: 'Archived',
        timestamp: nowIso,
        actor,
        note: String(reason || 'Archived by administrator').trim(),
      },
      ...(current.verificationHistory || []),
    ],
  })

  const nextList = [...existing]
  nextList[idx] = updated
  safeWriteArray(DONATION_PARTNERS_KEY, nextList)
  emitPartnerUpdate()
  return { success: true, partner: updated }
}

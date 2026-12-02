// ─── Inventory Management Storage & Calculation Utility ──────────────────────
// Pure JS module — no React. Handles localStorage persistence, validation,
// atomic meal-wise consumption, manual stock transactions, soft deletion,
// expiry/low-stock alerting, and unit-safe inventory summaries.
//
// localStorage keys:
//   - plateSyncInventory
//   - plateSyncInventoryTransactions
//   - plateSyncMealConsumption
// ---------------------------------------------------------------------------

export const INVENTORY_KEY = 'plateSyncInventory'
export const INVENTORY_TX_KEY = 'plateSyncInventoryTransactions'
export const MEAL_CONSUMPTION_KEY = 'plateSyncMealConsumption'

export const INVENTORY_CATEGORIES = [
  'Vegetables',
  'Fruits',
  'Dairy',
  'Grains',
  'Pulses',
  'Spices',
  'Oils',
  'Meat',
  'Other',
]

export const MEASUREMENT_UNITS = [
  'kg',
  'g',
  'litres',
  'ml',
  'pieces',
  'packets',
]

export const TRANSACTION_TYPES = [
  'Stock Added',
  'Stock Consumed',
  'Stock Adjustment',
]

export const MEAL_OPTIONS = [
  'Breakfast',
  'Lunch',
  'Snacks',
  'Dinner',
]

// ── Precision & Formatting Helpers ───────────────────────────────────────────

export function roundQty(val) {
  const num = Number(val)
  if (!Number.isFinite(num)) return 0
  return Math.round(num * 1000) / 1000
}

export function roundCurrency(val) {
  const num = Number(val)
  if (!Number.isFinite(num)) return 0
  return Math.round(num * 100) / 100
}

export function formatCurrencyINR(amount) {
  const num = Number(amount)
  if (!Number.isFinite(num)) return '₹0'
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num)
}

export function formatNumber(val) {
  const num = roundQty(val)
  return Number.isInteger(num) ? String(num) : num.toLocaleString('en-IN', { maximumFractionDigits: 3 })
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

export function getDaysUntilExpiry(expiryDate, refDate = new Date()) {
  if (!expiryDate) return null
  const exp = parseLocalDate(expiryDate)
  if (!exp) return null
  const todayStr = typeof refDate === 'string' ? refDate : toLocalDateStr(refDate)
  const today = parseLocalDate(todayStr)
  if (!today) return null
  return Math.round((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
}

function generateUniqueId(prefix, existingSet = new Set()) {
  const datePart = toLocalDateStr(new Date()).replace(/-/g, '')
  let id = ''
  let attempts = 0
  do {
    const rand = Math.random().toString(36).slice(2, 7).toUpperCase()
    id = `${prefix}-${datePart}-${rand}`
    attempts += 1
  } while (existingSet.has(id) && attempts < 25)

  if (existingSet.has(id)) {
    id = `${prefix}-${datePart}-${Date.now().toString(36).toUpperCase()}`
  }
  existingSet.add(id)
  return id
}

// ── Safe localStorage Helpers ────────────────────────────────────────────────

function readStorageArray(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(item => item && typeof item === 'object')
  } catch {
    return []
  }
}

function writeStorageArray(key, data) {
  try {
    const safeData = Array.isArray(data) ? data : []
    localStorage.setItem(key, JSON.stringify(safeData))
    return true
  } catch {
    return false
  }
}

function emitInventoryUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('plateSyncInventoryUpdate'))
  }
}

// ── Ingredient Normalization & Validation ────────────────────────────────────

function sanitizeIngredientRecord(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id || !raw.name) return null
  const qty = Number(raw.availableQuantity)
  const minT = Number(raw.minThreshold)
  const cost = Number(raw.unitCost)
  return {
    id: String(raw.id),
    name: String(raw.name).trim(),
    category: INVENTORY_CATEGORIES.includes(raw.category) ? raw.category : 'Other',
    availableQuantity: Number.isFinite(qty) && qty >= 0 ? roundQty(qty) : 0,
    unit: MEASUREMENT_UNITS.includes(raw.unit) ? raw.unit : 'kg',
    minThreshold: Number.isFinite(minT) && minT >= 0 ? roundQty(minT) : 0,
    unitCost: Number.isFinite(cost) && cost >= 0 ? roundCurrency(cost) : 0,
    expiryDate: typeof raw.expiryDate === 'string' && parseLocalDate(raw.expiryDate) ? raw.expiryDate : '',
    supplier: typeof raw.supplier === 'string' ? raw.supplier.trim() : '',
    dateAdded: raw.dateAdded || new Date().toISOString(),
    lastUpdated: raw.lastUpdated || raw.dateAdded || new Date().toISOString(),
    isDeleted: Boolean(raw.isDeleted),
    deletedAt: raw.deletedAt || null,
  }
}

// ── Core Inventory CRUD ──────────────────────────────────────────────────────

export function getInventoryItems(includeDeleted = false) {
  if (typeof localStorage !== 'undefined' && localStorage.getItem(INVENTORY_KEY) === null) {
    seedSampleInventory()
  }
  const raw = readStorageArray(INVENTORY_KEY)
  const sanitized = raw.map(sanitizeIngredientRecord).filter(Boolean)
  if (includeDeleted) return sanitized
  return sanitized.filter(item => !item.isDeleted)
}

export function saveInventoryItems(items) {
  const clean = (Array.isArray(items) ? items : [])
    .map(sanitizeIngredientRecord)
    .filter(Boolean)
  const ok = writeStorageArray(INVENTORY_KEY, clean)
  if (ok) emitInventoryUpdate()
  return ok
}

export function addIngredient(payload) {
  const name = typeof payload?.name === 'string' ? payload.name.trim() : ''
  const category = payload?.category
  const unit = payload?.unit
  const qty = Number(payload?.availableQuantity)
  const minThreshold = Number(payload?.minThreshold)
  const unitCost = Number(payload?.unitCost)
  const expiryDate = typeof payload?.expiryDate === 'string' ? payload.expiryDate.trim() : ''
  const supplier = typeof payload?.supplier === 'string' ? payload.supplier.trim() : ''

  if (!name) return { success: false, error: 'Ingredient name is required.' }
  if (!INVENTORY_CATEGORIES.includes(category)) {
    return { success: false, error: 'Please select a valid category.' }
  }
  if (!MEASUREMENT_UNITS.includes(unit)) {
    return { success: false, error: 'Please select a valid measurement unit.' }
  }
  if (!Number.isFinite(qty) || qty < 0) {
    return { success: false, error: 'Available quantity must be 0 or greater.' }
  }
  if (!Number.isFinite(minThreshold) || minThreshold < 0) {
    return { success: false, error: 'Minimum stock threshold must be 0 or greater.' }
  }
  if (!Number.isFinite(unitCost) || unitCost < 0) {
    return { success: false, error: 'Unit purchase cost must be 0 or greater.' }
  }
  if (expiryDate && !parseLocalDate(expiryDate)) {
    return { success: false, error: 'Expiry date must be a valid date.' }
  }

  const allItems = getInventoryItems(true)
  const duplicate = allItems.find(
    item => !item.isDeleted && item.name.toLowerCase() === name.toLowerCase()
  )
  if (duplicate) {
    return {
      success: false,
      error: `An active ingredient named "${duplicate.name}" already exists.`,
    }
  }

  const existingIds = new Set(allItems.map(i => i.id))
  const nowIso = new Date().toISOString()
  const newItem = {
    id: generateUniqueId('ING', existingIds),
    name,
    category,
    availableQuantity: roundQty(qty),
    unit,
    minThreshold: roundQty(minThreshold),
    unitCost: roundCurrency(unitCost),
    expiryDate,
    supplier,
    dateAdded: nowIso,
    lastUpdated: nowIso,
    isDeleted: false,
    deletedAt: null,
  }

  const nextItems = [newItem, ...allItems]
  writeStorageArray(INVENTORY_KEY, nextItems)

  // Log opening stock as an initial transaction if quantity > 0
  if (newItem.availableQuantity > 0) {
    const existingTxs = readStorageArray(INVENTORY_TX_KEY)
    const txIds = new Set(existingTxs.map(t => t.id))
    const openingTx = {
      id: generateUniqueId('TXN', txIds),
      ingredientId: newItem.id,
      ingredientName: newItem.name,
      unit: newItem.unit,
      type: 'Stock Added',
      quantity: newItem.availableQuantity,
      delta: newItem.availableQuantity,
      previousStock: 0,
      updatedStock: newItem.availableQuantity,
      date: toLocalDateStr(new Date()),
      timestamp: nowIso,
      mealType: null,
      mealDate: null,
      batchId: null,
      reason: 'Initial opening stock',
      notes: supplier ? `Supplier: ${supplier}` : '',
    }
    writeStorageArray(INVENTORY_TX_KEY, [openingTx, ...existingTxs])
  }

  emitInventoryUpdate()
  return { success: true, item: newItem }
}

export function updateIngredient(id, updates) {
  if (!id) return { success: false, error: 'Missing ingredient ID.' }
  const allItems = getInventoryItems(true)
  const idx = allItems.findIndex(item => item.id === id && !item.isDeleted)
  if (idx === -1) return { success: false, error: 'Ingredient not found.' }

  const existing = allItems[idx]
  const name = typeof updates?.name === 'string' ? updates.name.trim() : existing.name
  const category = updates?.category ?? existing.category
  const unit = updates?.unit ?? existing.unit
  const minThreshold =
    updates?.minThreshold !== undefined ? Number(updates.minThreshold) : existing.minThreshold
  const unitCost =
    updates?.unitCost !== undefined ? Number(updates.unitCost) : existing.unitCost
  const expiryDate =
    updates?.expiryDate !== undefined ? String(updates.expiryDate).trim() : existing.expiryDate
  const supplier =
    updates?.supplier !== undefined ? String(updates.supplier).trim() : existing.supplier

  if (!name) return { success: false, error: 'Ingredient name is required.' }
  if (!INVENTORY_CATEGORIES.includes(category)) {
    return { success: false, error: 'Please select a valid category.' }
  }
  if (!MEASUREMENT_UNITS.includes(unit)) {
    return { success: false, error: 'Please select a valid measurement unit.' }
  }
  if (!Number.isFinite(minThreshold) || minThreshold < 0) {
    return { success: false, error: 'Minimum stock threshold must be 0 or greater.' }
  }
  if (!Number.isFinite(unitCost) || unitCost < 0) {
    return { success: false, error: 'Unit purchase cost must be 0 or greater.' }
  }
  if (expiryDate && !parseLocalDate(expiryDate)) {
    return { success: false, error: 'Expiry date must be a valid date.' }
  }

  const duplicate = allItems.find(
    item => !item.isDeleted && item.id !== id && item.name.toLowerCase() === name.toLowerCase()
  )
  if (duplicate) {
    return {
      success: false,
      error: `Another active ingredient named "${duplicate.name}" already exists.`,
    }
  }

  const updated = {
    ...existing,
    name,
    category,
    unit,
    minThreshold: roundQty(minThreshold),
    unitCost: roundCurrency(unitCost),
    expiryDate,
    supplier,
    lastUpdated: new Date().toISOString(),
  }

  const nextItems = [...allItems]
  nextItems[idx] = updated
  writeStorageArray(INVENTORY_KEY, nextItems)
  emitInventoryUpdate()
  return { success: true, item: updated }
}

/**
 * Soft-deletes an ingredient so historical transaction and meal consumption
 * records remain completely intact and intelligible.
 */
export function deleteIngredient(id) {
  if (!id) return { success: false, error: 'Missing ingredient ID.' }
  const allItems = getInventoryItems(true)
  const idx = allItems.findIndex(item => item.id === id && !item.isDeleted)
  if (idx === -1) return { success: false, error: 'Ingredient not found or already deleted.' }

  const nowIso = new Date().toISOString()
  const updated = {
    ...allItems[idx],
    isDeleted: true,
    deletedAt: nowIso,
    lastUpdated: nowIso,
  }

  const nextItems = [...allItems]
  nextItems[idx] = updated
  writeStorageArray(INVENTORY_KEY, nextItems)
  emitInventoryUpdate()
  return { success: true, item: updated }
}

// ── Stock Transactions (Manual & Audit) ──────────────────────────────────────

export function getInventoryTransactions(filters = {}) {
  const all = readStorageArray(INVENTORY_TX_KEY)
  const itemsById = new Map(getInventoryItems(true).map(i => [i.id, i]))

  const enriched = all.map(tx => {
    const linked = itemsById.get(tx.ingredientId)
    return {
      ...tx,
      ingredientDeleted: Boolean(linked?.isDeleted),
    }
  })

  return enriched.filter(tx => {
    if (filters.type && filters.type !== 'All') {
      if (filters.type === 'Meal-wise Consumption') {
        if (!tx.mealType) return false
      } else if (tx.type !== filters.type) {
        return false
      }
    }
    if (filters.ingredientId && tx.ingredientId !== filters.ingredientId) {
      return false
    }
    if (filters.startDate && tx.date < filters.startDate) {
      return false
    }
    if (filters.endDate && tx.date > filters.endDate) {
      return false
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase()
      if (q) {
        const haystack = [
          tx.id,
          tx.ingredientName,
          tx.type,
          tx.mealType || '',
          tx.reason || '',
          tx.notes || '',
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
    }
    return true
  })
}

/**
 * Record a manual stock transaction and update ingredient quantity atomically.
 * Supports:
 *   - 'Stock Added' (positive quantity)
 *   - 'Stock Consumed' (positive quantity subtracted from available stock)
 *   - 'Stock Adjustment' with adjustmentMode: 'increase' | 'decrease' | 'set'
 */
export function addStockTransaction({
  ingredientId,
  type,
  quantity,
  adjustmentMode = 'increase',
  date,
  reason = '',
  notes = '',
  mealType = null,
  mealDate = null,
  batchId = null,
}) {
  if (!ingredientId) return { success: false, error: 'Please select an ingredient.' }
  if (!TRANSACTION_TYPES.includes(type)) {
    return { success: false, error: 'Invalid transaction type.' }
  }

  const allItems = getInventoryItems(true)
  const idx = allItems.findIndex(i => i.id === ingredientId && !i.isDeleted)
  if (idx === -1) {
    return { success: false, error: 'Selected ingredient was not found.' }
  }

  const item = allItems[idx]
  const prevStock = roundQty(item.availableQuantity)
  const numQty = Number(quantity)

  if (!Number.isFinite(numQty)) {
    return { success: false, error: 'Please enter a valid numeric quantity.' }
  }

  const txDate = typeof date === 'string' && parseLocalDate(date) ? date : toLocalDateStr(new Date())
  const trimmedReason = typeof reason === 'string' ? reason.trim() : ''
  const trimmedNotes = typeof notes === 'string' ? notes.trim() : ''

  if (!trimmedReason) {
    return { success: false, error: 'Please enter a reason or description.' }
  }

  let delta = 0
  let recordedQuantity = 0
  let updatedStock = prevStock

  if (type === 'Stock Added') {
    if (numQty <= 0) {
      return { success: false, error: 'Quantity to add must be greater than 0.' }
    }
    delta = roundQty(numQty)
    recordedQuantity = delta
    updatedStock = roundQty(prevStock + delta)
  } else if (type === 'Stock Consumed') {
    if (numQty <= 0) {
      return { success: false, error: 'Consumed quantity must be greater than 0.' }
    }
    if (numQty > prevStock) {
      return {
        success: false,
        error: `Insufficient stock for ${item.name}. Available: ${formatNumber(prevStock)} ${item.unit}, attempted to consume: ${formatNumber(numQty)} ${item.unit}.`,
      }
    }
    delta = roundQty(-numQty)
    recordedQuantity = roundQty(numQty)
    updatedStock = roundQty(prevStock - numQty)
  } else if (type === 'Stock Adjustment') {
    if (adjustmentMode === 'set') {
      if (numQty < 0) {
        return { success: false, error: 'Adjusted stock quantity cannot be negative.' }
      }
      delta = roundQty(numQty - prevStock)
      if (delta === 0) {
        return { success: false, error: 'New quantity matches the current stock level.' }
      }
      recordedQuantity = roundQty(Math.abs(delta))
      updatedStock = roundQty(numQty)
    } else if (adjustmentMode === 'decrease') {
      if (numQty <= 0) {
        return { success: false, error: 'Adjustment quantity must be greater than 0.' }
      }
      if (numQty > prevStock) {
        return {
          success: false,
          error: `Cannot reduce ${item.name} below 0. Current stock is ${formatNumber(prevStock)} ${item.unit}.`,
        }
      }
      delta = roundQty(-numQty)
      recordedQuantity = roundQty(numQty)
      updatedStock = roundQty(prevStock - numQty)
    } else {
      // 'increase'
      if (numQty <= 0) {
        return { success: false, error: 'Adjustment quantity must be greater than 0.' }
      }
      delta = roundQty(numQty)
      recordedQuantity = delta
      updatedStock = roundQty(prevStock + numQty)
    }
  }

  if (updatedStock < 0) {
    return { success: false, error: 'Resulting stock cannot be negative.' }
  }

  const nowIso = new Date().toISOString()
  const existingTxs = readStorageArray(INVENTORY_TX_KEY)
  const txIds = new Set(existingTxs.map(t => t.id))

  const transaction = {
    id: generateUniqueId('TXN', txIds),
    ingredientId: item.id,
    ingredientName: item.name,
    unit: item.unit,
    type,
    quantity: recordedQuantity,
    delta,
    previousStock: prevStock,
    updatedStock,
    date: txDate,
    timestamp: nowIso,
    mealType: mealType || null,
    mealDate: mealDate || null,
    batchId: batchId || null,
    reason: trimmedReason,
    notes: trimmedNotes,
  }

  const nextItems = [...allItems]
  nextItems[idx] = {
    ...item,
    availableQuantity: updatedStock,
    lastUpdated: nowIso,
  }

  writeStorageArray(INVENTORY_KEY, nextItems)
  writeStorageArray(INVENTORY_TX_KEY, [transaction, ...existingTxs])
  emitInventoryUpdate()

  return { success: true, transaction, item: nextItems[idx] }
}

// ── Optional Meal-Wise Consumption (Atomic Batch) ────────────────────────────

export function getMealConsumptions() {
  return readStorageArray(MEAL_CONSUMPTION_KEY)
}

/**
 * Atomically validate and record ingredient consumption for a single meal.
 * Rejects the entire transaction if any ingredient lacks sufficient stock
 * or if the submissionKey was already processed.
 */
export function recordMealConsumption({
  mealType,
  mealDate,
  items,
  notes = '',
  submissionKey = '',
}) {
  if (!MEAL_OPTIONS.includes(mealType)) {
    return { success: false, error: 'Please select a valid meal (Breakfast, Lunch, Snacks, or Dinner).' }
  }
  if (!parseLocalDate(mealDate)) {
    return { success: false, error: 'Please select a valid meal date.' }
  }
  if (!Array.isArray(items) || items.length === 0) {
    return { success: false, error: 'Please add at least one ingredient to record consumption.' }
  }

  const existingBatches = readStorageArray(MEAL_CONSUMPTION_KEY)
  if (submissionKey && existingBatches.some(b => b.submissionKey === submissionKey)) {
    return {
      success: false,
      error: 'Duplicate submission prevented: this meal consumption batch has already been recorded.',
    }
  }

  const allItems = getInventoryItems(true)
  const activeById = new Map(
    allItems.filter(i => !i.isDeleted).map(i => [i.id, i])
  )

  // Combine quantities if same ingredient appears multiple times in payload
  const requestedByIngredient = new Map()
  const validationErrors = []

  for (let i = 0; i < items.length; i += 1) {
    const row = items[i]
    if (!row?.ingredientId) {
      validationErrors.push(`Row ${i + 1}: Please select an ingredient.`)
      continue
    }
    const qty = Number(row.quantity)
    if (!Number.isFinite(qty) || qty <= 0) {
      const ing = activeById.get(row.ingredientId)
      validationErrors.push(`${ing ? ing.name : `Row ${i + 1}`}: Quantity must be greater than 0.`)
      continue
    }
    const currentTotal = requestedByIngredient.get(row.ingredientId) || 0
    requestedByIngredient.set(row.ingredientId, roundQty(currentTotal + qty))
  }

  if (validationErrors.length > 0) {
    return { success: false, error: validationErrors[0], errors: validationErrors }
  }

  // Atomic pre-validation across ALL requested ingredients
  const stockShortfalls = []
  for (const [ingredientId, totalQty] of requestedByIngredient.entries()) {
    const item = activeById.get(ingredientId)
    if (!item) {
      stockShortfalls.push(`Ingredient (${ingredientId}) is no longer available.`)
      continue
    }
    if (totalQty > item.availableQuantity) {
      stockShortfalls.push(
        `${item.name}: requested ${formatNumber(totalQty)} ${item.unit}, but only ${formatNumber(item.availableQuantity)} ${item.unit} available.`
      )
    }
  }

  if (stockShortfalls.length > 0) {
    return {
      success: false,
      error: `Insufficient stock — transaction cancelled with zero deductions. ${stockShortfalls[0]}`,
      errors: stockShortfalls,
    }
  }

  // All validations passed -> commit atomically
  const nowIso = new Date().toISOString()
  const batchIds = new Set(existingBatches.map(b => b.id))
  const batchId = generateUniqueId('MEAL', batchIds)

  const existingTxs = readStorageArray(INVENTORY_TX_KEY)
  const txIds = new Set(existingTxs.map(t => t.id))

  const nextItems = allItems.map(item => ({ ...item }))
  const indexById = new Map(nextItems.map((item, idx) => [item.id, idx]))

  const batchItems = []
  const newTransactions = []
  let totalEstimatedCost = 0
  const trimmedNotes = typeof notes === 'string' ? notes.trim() : ''

  for (const [ingredientId, totalQty] of requestedByIngredient.entries()) {
    const idx = indexById.get(ingredientId)
    const item = nextItems[idx]
    const prevStock = roundQty(item.availableQuantity)
    const updatedStock = roundQty(prevStock - totalQty)

    nextItems[idx] = {
      ...item,
      availableQuantity: updatedStock,
      lastUpdated: nowIso,
    }

    const itemCost = roundCurrency(totalQty * item.unitCost)
    totalEstimatedCost = roundCurrency(totalEstimatedCost + itemCost)

    batchItems.push({
      ingredientId: item.id,
      ingredientName: item.name,
      quantity: totalQty,
      unit: item.unit,
      unitCost: item.unitCost,
      estimatedCost: itemCost,
    })

    newTransactions.push({
      id: generateUniqueId('TXN', txIds),
      ingredientId: item.id,
      ingredientName: item.name,
      unit: item.unit,
      type: 'Stock Consumed',
      quantity: totalQty,
      delta: roundQty(-totalQty),
      previousStock: prevStock,
      updatedStock,
      date: mealDate,
      timestamp: nowIso,
      mealType,
      mealDate,
      batchId,
      reason: `${mealType} meal consumption`,
      notes: trimmedNotes,
    })
  }

  const batchRecord = {
    id: batchId,
    submissionKey: submissionKey || `${mealType}_${mealDate}_${nowIso}`,
    mealType,
    mealDate,
    items: batchItems,
    totalEstimatedCost,
    notes: trimmedNotes,
    createdAt: nowIso,
  }

  writeStorageArray(INVENTORY_KEY, nextItems)
  writeStorageArray(INVENTORY_TX_KEY, [...newTransactions, ...existingTxs])
  writeStorageArray(MEAL_CONSUMPTION_KEY, [batchRecord, ...existingBatches])
  emitInventoryUpdate()

  return { success: true, batch: batchRecord, transactions: newTransactions }
}

// ── Alerts, Expiry & Summaries ───────────────────────────────────────────────

export function getIngredientAlertStatus(item, refDate = new Date()) {
  const qty = Number(item?.availableQuantity || 0)
  const minT = Number(item?.minThreshold || 0)
  const daysLeft = getDaysUntilExpiry(item?.expiryDate, refDate)

  const isOutOfStock = qty === 0
  const isLowStock = qty > 0 && qty <= minT
  const isExpired = daysLeft !== null && daysLeft < 0
  const isExpiringSoon = daysLeft !== null && daysLeft >= 0 && daysLeft <= 7

  return {
    isOutOfStock,
    isLowStock,
    isExpired,
    isExpiringSoon,
    daysUntilExpiry: daysLeft,
    hasAnyAlert: isOutOfStock || isLowStock || isExpired || isExpiringSoon,
  }
}

export function getLowStockItems() {
  return getInventoryItems().filter(
    item => item.availableQuantity > 0 && item.availableQuantity <= item.minThreshold
  )
}

export function getOutOfStockItems() {
  return getInventoryItems().filter(item => item.availableQuantity === 0)
}

export function getExpiringItems(days = 7, refDate = new Date()) {
  const items = getInventoryItems()
  const expired = []
  const expiringSoon = []

  items.forEach(item => {
    const diff = getDaysUntilExpiry(item.expiryDate, refDate)
    if (diff === null) return
    if (diff < 0) {
      expired.push({ ...item, daysUntilExpiry: diff })
    } else if (diff <= days) {
      expiringSoon.push({ ...item, daysUntilExpiry: diff })
    }
  })

  expired.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry)
  expiringSoon.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry)

  return { expiringSoon, expired }
}

/**
 * Computes all dashboard summary KPIs strictly from active localStorage items.
 * Never combines incompatible measurement units (e.g., kg + litres + pieces).
 */
export function getInventorySummary() {
  const items = getInventoryItems()
  const lowStockItems = getLowStockItems()
  const outOfStockItems = getOutOfStockItems()
  const { expiringSoon, expired } = getExpiringItems(7)

  const stockByUnit = {}
  const categoryMap = {}
  let totalValue = 0

  INVENTORY_CATEGORIES.forEach(cat => {
    categoryMap[cat] = {
      category: cat,
      itemCount: 0,
      totalValue: 0,
      units: {},
    }
  })

  items.forEach(item => {
    const qty = roundQty(item.availableQuantity)
    const value = roundCurrency(qty * item.unitCost)
    totalValue = roundCurrency(totalValue + value)

    stockByUnit[item.unit] = roundQty((stockByUnit[item.unit] || 0) + qty)

    const cat = categoryMap[item.category] ? item.category : 'Other'
    categoryMap[cat].itemCount += 1
    categoryMap[cat].totalValue = roundCurrency(categoryMap[cat].totalValue + value)
    categoryMap[cat].units[item.unit] = roundQty((categoryMap[cat].units[item.unit] || 0) + qty)
  })

  // Comparable unit groups (only combine metric weight kg+g, or metric volume litres+ml)
  const comparableGroups = []
  const weightKg = roundQty((stockByUnit.kg || 0) + (stockByUnit.g || 0) / 1000)
  if (stockByUnit.kg !== undefined || stockByUnit.g !== undefined) {
    comparableGroups.push({
      label: 'Weight',
      value: weightKg,
      unit: 'kg',
      rawBreakdown: [
        stockByUnit.kg !== undefined ? `${formatNumber(stockByUnit.kg)} kg` : null,
        stockByUnit.g !== undefined ? `${formatNumber(stockByUnit.g)} g` : null,
      ].filter(Boolean).join(' + '),
    })
  }

  const volumeLitres = roundQty((stockByUnit.litres || 0) + (stockByUnit.ml || 0) / 1000)
  if (stockByUnit.litres !== undefined || stockByUnit.ml !== undefined) {
    comparableGroups.push({
      label: 'Volume',
      value: volumeLitres,
      unit: 'litres',
      rawBreakdown: [
        stockByUnit.litres !== undefined ? `${formatNumber(stockByUnit.litres)} litres` : null,
        stockByUnit.ml !== undefined ? `${formatNumber(stockByUnit.ml)} ml` : null,
      ].filter(Boolean).join(' + '),
    })
  }

  if (stockByUnit.pieces !== undefined) {
    comparableGroups.push({
      label: 'Countable',
      value: stockByUnit.pieces,
      unit: 'pieces',
      rawBreakdown: `${formatNumber(stockByUnit.pieces)} pieces`,
    })
  }

  if (stockByUnit.packets !== undefined) {
    comparableGroups.push({
      label: 'Packaged',
      value: stockByUnit.packets,
      unit: 'packets',
      rawBreakdown: `${formatNumber(stockByUnit.packets)} packets`,
    })
  }

  const categoryDistribution = Object.values(categoryMap).filter(c => c.itemCount > 0)

  return {
    totalIngredients: items.length,
    stockByUnit,
    comparableGroups,
    lowStockCount: lowStockItems.length,
    outOfStockCount: outOfStockItems.length,
    expiringSoonCount: expiringSoon.length,
    expiredCount: expired.length,
    totalAlertsCount:
      lowStockItems.length + outOfStockItems.length + expiringSoon.length + expired.length,
    totalValue,
    categoryDistribution,
  }
}

// ── Mess Menu-Aligned Hostel Inventory Seeder ───────────────────────────────

export function seedSampleInventory() {
  const rawExisting = readStorageArray(INVENTORY_KEY)
  if (rawExisting.some(i => i && !i.isDeleted)) {
    return { success: false, error: 'Inventory already contains active items.' }
  }

  const today = new Date()
  const offsetDate = (days) => {
    const d = new Date(today)
    d.setDate(d.getDate() + days)
    return toLocalDateStr(d)
  }

  const menuIngredients = [
    // Grains (Roti, Paratha, Poori, Rice, Poha, Macaroni, Daliya, Bread, Pav)
    { name: 'Basmati Rice', category: 'Grains', availableQuantity: 180, unit: 'kg', minThreshold: 50, unitCost: 88, expiryDate: offsetDate(180), supplier: 'Punjab Grain Mills' },
    { name: 'Whole Wheat Atta', category: 'Grains', availableQuantity: 220, unit: 'kg', minThreshold: 60, unitCost: 42, expiryDate: offsetDate(90), supplier: 'Shakti Flour Depot' },
    { name: 'Poha (Flattened Rice)', category: 'Grains', availableQuantity: 25, unit: 'kg', minThreshold: 10, unitCost: 58, expiryDate: offsetDate(120), supplier: 'Punjab Grain Mills' },
    { name: 'Macaroni & Pasta', category: 'Grains', availableQuantity: 30, unit: 'kg', minThreshold: 12, unitCost: 95, expiryDate: offsetDate(150), supplier: 'Metro Wholesale' },
    { name: 'Daliya (Broken Wheat)', category: 'Grains', availableQuantity: 18, unit: 'kg', minThreshold: 8, unitCost: 52, expiryDate: offsetDate(100), supplier: 'Shakti Flour Depot' },
    { name: 'Bread Loaves', category: 'Grains', availableQuantity: 40, unit: 'packets', minThreshold: 15, unitCost: 45, expiryDate: offsetDate(4), supplier: 'Harvest Bakers' },
    { name: 'Pav Buns', category: 'Grains', availableQuantity: 35, unit: 'packets', minThreshold: 12, unitCost: 40, expiryDate: offsetDate(3), supplier: 'Harvest Bakers' },

    // Pulses (Rajmah, Dal Makhani, Moong Masoor, Yellow Dal, White Chana, Black Chana, Besan)
    { name: 'Rajmah (Red Kidney Beans)', category: 'Pulses', availableQuantity: 45, unit: 'kg', minThreshold: 15, unitCost: 138, expiryDate: offsetDate(180), supplier: 'Apex Pulses Co.' },
    { name: 'Black Urad & Chana Dal', category: 'Pulses', availableQuantity: 55, unit: 'kg', minThreshold: 20, unitCost: 132, expiryDate: offsetDate(160), supplier: 'Apex Pulses Co.' },
    { name: 'Moong Masoor Dal', category: 'Pulses', availableQuantity: 22, unit: 'kg', minThreshold: 25, unitCost: 125, expiryDate: offsetDate(150), supplier: 'Apex Pulses Co.' },
    { name: 'Toor / Yellow Dal', category: 'Pulses', availableQuantity: 40, unit: 'kg', minThreshold: 15, unitCost: 145, expiryDate: offsetDate(150), supplier: 'Apex Pulses Co.' },
    { name: 'Kabuli Channa (White Chana)', category: 'Pulses', availableQuantity: 35, unit: 'kg', minThreshold: 15, unitCost: 140, expiryDate: offsetDate(170), supplier: 'Apex Pulses Co.' },
    { name: 'Kala Chana (Black Chana)', category: 'Pulses', availableQuantity: 30, unit: 'kg', minThreshold: 12, unitCost: 92, expiryDate: offsetDate(170), supplier: 'Apex Pulses Co.' },
    { name: 'Besan (Gram Flour)', category: 'Pulses', availableQuantity: 20, unit: 'kg', minThreshold: 8, unitCost: 96, expiryDate: offsetDate(90), supplier: 'Shakti Flour Depot' },

    // Vegetables (Aloo, Onion, Tomato, Shimla Mirch, Mutter, Giya, Green Chillies & Coriander)
    { name: 'Potatoes (Aloo)', category: 'Vegetables', availableQuantity: 150, unit: 'kg', minThreshold: 45, unitCost: 26, expiryDate: offsetDate(20), supplier: 'Kisan Mandi Fresh' },
    { name: 'Onions', category: 'Vegetables', availableQuantity: 110, unit: 'kg', minThreshold: 35, unitCost: 34, expiryDate: offsetDate(21), supplier: 'Kisan Mandi Fresh' },
    { name: 'Fresh Tomatoes', category: 'Vegetables', availableQuantity: 35, unit: 'kg', minThreshold: 20, unitCost: 38, expiryDate: offsetDate(3), supplier: 'Kisan Mandi Fresh' },
    { name: 'Capsicum (Shimla Mirch)', category: 'Vegetables', availableQuantity: 16, unit: 'kg', minThreshold: 18, unitCost: 65, expiryDate: offsetDate(4), supplier: 'Kisan Mandi Fresh' },
    { name: 'Green Peas (Mutter)', category: 'Vegetables', availableQuantity: 24, unit: 'kg', minThreshold: 10, unitCost: 85, expiryDate: offsetDate(12), supplier: 'Kisan Mandi Fresh' },
    { name: 'Bottle Gourd (Giya)', category: 'Vegetables', availableQuantity: 18, unit: 'kg', minThreshold: 8, unitCost: 32, expiryDate: offsetDate(3), supplier: 'Kisan Mandi Fresh' },
    { name: 'Green Chillies & Coriander', category: 'Vegetables', availableQuantity: 8, unit: 'kg', minThreshold: 3, unitCost: 70, expiryDate: offsetDate(2), supplier: 'Kisan Mandi Fresh' },

    // Dairy (Milk, Curd, Paneer, Butter)
    { name: 'Full Cream Milk', category: 'Dairy', availableQuantity: 120, unit: 'litres', minThreshold: 40, unitCost: 64, expiryDate: offsetDate(2), supplier: 'Verka Dairy Supply' },
    { name: 'Fresh Curd (Dahi)', category: 'Dairy', availableQuantity: 75, unit: 'kg', minThreshold: 25, unitCost: 72, expiryDate: offsetDate(2), supplier: 'Verka Dairy Supply' },
    { name: 'Paneer (Fresh Block)', category: 'Dairy', availableQuantity: 14, unit: 'kg', minThreshold: 18, unitCost: 340, expiryDate: offsetDate(2), supplier: 'Verka Dairy Supply' },
    { name: 'Table Butter', category: 'Dairy', availableQuantity: 12, unit: 'kg', minThreshold: 5, unitCost: 480, expiryDate: offsetDate(30), supplier: 'Amul Distributors' },

    // Fruits (Breakfast Fruit)
    { name: 'Seasonal Bananas', category: 'Fruits', availableQuantity: 240, unit: 'pieces', minThreshold: 80, unitCost: 5, expiryDate: offsetDate(3), supplier: 'Kisan Mandi Fresh' },

    // Oils (Refined Oil, Mustard Oil)
    { name: 'Refined Vegetable Oil', category: 'Oils', availableQuantity: 85, unit: 'litres', minThreshold: 25, unitCost: 148, expiryDate: offsetDate(180), supplier: 'Dhara Wholesale' },
    { name: 'Mustard Oil', category: 'Oils', availableQuantity: 40, unit: 'litres', minThreshold: 15, unitCost: 165, expiryDate: offsetDate(180), supplier: 'Dhara Wholesale' },

    // Spices & Beverages (Haldi, Chilli/Garam Masala, Jeera, Ajwain, Tea Leaves, Coffee)
    { name: 'Turmeric Powder (Haldi)', category: 'Spices', availableQuantity: 8, unit: 'kg', minThreshold: 3, unitCost: 220, expiryDate: offsetDate(240), supplier: 'MDH Distributors' },
    { name: 'Red Chilli & Garam Masala', category: 'Spices', availableQuantity: 10, unit: 'kg', minThreshold: 4, unitCost: 310, expiryDate: offsetDate(240), supplier: 'MDH Distributors' },
    { name: 'Cumin Seeds (Jeera)', category: 'Spices', availableQuantity: 6, unit: 'kg', minThreshold: 2, unitCost: 420, expiryDate: offsetDate(200), supplier: 'MDH Distributors' },
    { name: 'Ajwain (Carom Seeds)', category: 'Spices', availableQuantity: 0, unit: 'kg', minThreshold: 2, unitCost: 280, expiryDate: offsetDate(180), supplier: 'MDH Distributors' },
    { name: 'Tea Leaves (CTC)', category: 'Spices', availableQuantity: 15, unit: 'kg', minThreshold: 5, unitCost: 320, expiryDate: offsetDate(210), supplier: 'Tata Tea Wholesale' },
    { name: 'Coffee Powder', category: 'Spices', availableQuantity: 4, unit: 'kg', minThreshold: 2, unitCost: 560, expiryDate: offsetDate(180), supplier: 'Metro Wholesale' },

    // Meat / Eggs (Friday Egg Curry)
    { name: 'Fresh Eggs', category: 'Meat', availableQuantity: 180, unit: 'pieces', minThreshold: 60, unitCost: 7, expiryDate: offsetDate(5), supplier: 'Poultry Farm Direct' },

    // Other (Soya Chaap & Nutri, Sugar, Salt, Biscuits/Namkeen, Papad)
    { name: 'Soya Chaap & Nutri', category: 'Other', availableQuantity: 28, unit: 'kg', minThreshold: 10, unitCost: 135, expiryDate: offsetDate(45), supplier: 'Metro Wholesale' },
    { name: 'Sugar', category: 'Other', availableQuantity: 65, unit: 'kg', minThreshold: 20, unitCost: 44, expiryDate: offsetDate(300), supplier: 'Punjab Grain Mills' },
    { name: 'Iodized Salt', category: 'Other', availableQuantity: 30, unit: 'kg', minThreshold: 10, unitCost: 22, expiryDate: offsetDate(365), supplier: 'Metro Wholesale' },
    { name: 'Biscuits & Namkeen Packs', category: 'Other', availableQuantity: 45, unit: 'packets', minThreshold: 15, unitCost: 30, expiryDate: offsetDate(90), supplier: 'Metro Wholesale' },
    { name: 'Papad', category: 'Other', availableQuantity: 15, unit: 'packets', minThreshold: 6, unitCost: 55, expiryDate: offsetDate(120), supplier: 'Metro Wholesale' },
  ]

  // Write empty array first if null so addIngredient doesn't recurse into getInventoryItems
  if (typeof localStorage !== 'undefined' && localStorage.getItem(INVENTORY_KEY) === null) {
    writeStorageArray(INVENTORY_KEY, [])
  }

  menuIngredients.forEach(item => addIngredient(item))
  emitInventoryUpdate()
  return { success: true, count: menuIngredients.length }
}

// ─── AI Response Cache (30-Minute TTL) ───────────────────────────────────────
// Caches sanitized Gemini analysis results in localStorage keyed by analysis
// type, data fingerprint, filters, model identifier, demo preference, and
// prompt version. Gracefully handles unavailable or full localStorage.
// ---------------------------------------------------------------------------

export const AI_CACHE_KEY = 'plateSyncAiCache'
export const AI_CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes
export const AI_PROMPT_VERSION = 'v1'

function safeReadCache() {
  try {
    const raw = localStorage.getItem(AI_CACHE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function safeWriteCache(cacheObj) {
  try {
    localStorage.setItem(AI_CACHE_KEY, JSON.stringify(cacheObj))
    return true
  } catch {
    return false
  }
}

/**
 * Deterministic FNV-1a 32-bit hash for compact data fingerprinting.
 */
export function computeDataFingerprint(value) {
  const str = JSON.stringify(value ?? null)
  let hash = 0x811c9dc5
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function buildAICacheKey({
  analysisType,
  context,
  filters = {},
  model = 'default',
  includeDemoData = false,
  promptVersion = AI_PROMPT_VERSION,
  question = '',
}) {
  const dataFp = computeDataFingerprint(context)
  const filterFp = computeDataFingerprint({ filters, question: String(question || '').trim() })
  return `${analysisType}|${dataFp}|${filterFp}|${model}|${includeDemoData ? 'demo' : 'real'}|${promptVersion}`
}

export function getCachedAIInsight(cacheKey, nowMs = Date.now()) {
  if (!cacheKey) return null
  const cache = safeReadCache()
  const entry = cache[cacheKey]
  if (!entry || typeof entry !== 'object') return null

  const expiresAt = Number(entry.expiresAt || 0)
  if (!Number.isFinite(expiresAt) || nowMs >= expiresAt) {
    delete cache[cacheKey]
    safeWriteCache(cache)
    return null
  }

  return entry
}

export function setCachedAIInsight(cacheKey, payload, { ttlMs = AI_CACHE_TTL_MS, nowMs = Date.now() } = {}) {
  if (!cacheKey || !payload) return false
  const cache = safeReadCache()

  // Evict expired entries and cap cache size to 25 entries to avoid quota bloat
  const validEntries = Object.entries(cache).filter(
    ([, val]) => val && Number(val.expiresAt || 0) > nowMs
  )
  validEntries.sort((a, b) => Number(b[1].cachedAt || 0) - Number(a[1].cachedAt || 0))
  const trimmed = Object.fromEntries(validEntries.slice(0, 24))

  trimmed[cacheKey] = {
    ...payload,
    cachedAt: nowMs,
    expiresAt: nowMs + ttlMs,
  }
  return safeWriteCache(trimmed)
}

export function clearAICache() {
  try {
    localStorage.removeItem(AI_CACHE_KEY)
    return true
  } catch {
    return false
  }
}

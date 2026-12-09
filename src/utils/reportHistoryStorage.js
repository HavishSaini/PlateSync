// ─── Report Generation History Storage Utility ──────────────────────────────
// Stores lightweight metadata for recently generated/downloaded reports in
// localStorage under `plateSyncReportHistory`. Never stores PDF binary data
// and never modifies operational PlateSync records.
// ---------------------------------------------------------------------------

export const REPORT_HISTORY_KEY = 'plateSyncReportHistory'
const MAX_HISTORY_ENTRIES = 50

function readHistoryArray() {
  try {
    const raw = localStorage.getItem(REPORT_HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(item => item && typeof item === 'object' && item.id)
  } catch {
    return []
  }
}

function writeHistoryArray(entries) {
  try {
    localStorage.setItem(REPORT_HISTORY_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

export function getReportHistory() {
  return readHistoryArray().sort(
    (a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime()
  )
}

export function addReportHistoryEntry({
  reportType,
  reportTitle,
  exportFormat,
  dateRangeLabel,
  rangeKey,
  customStart = '',
  customEnd = '',
  filters = {},
  recordCount = 0,
  filename = '',
  includeDemoData = false,
  options = {},
}) {
  const existing = readHistoryArray()
  const nowIso = new Date().toISOString()
  const datePart = nowIso.slice(0, 10).replace(/-/g, '')
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase()

  const entry = {
    id: `REP-${datePart}-${rand}`,
    reportType,
    reportTitle,
    exportFormat: String(exportFormat || 'PDF').toUpperCase(),
    dateRangeLabel,
    rangeKey,
    customStart,
    customEnd,
    filters,
    recordCount: Number(recordCount) || 0,
    filename,
    includeDemoData: Boolean(includeDemoData),
    options,
    generatedAt: nowIso,
  }

  const next = [entry, ...existing].slice(0, MAX_HISTORY_ENTRIES)
  writeHistoryArray(next)
  return entry
}

export function clearReportHistory() {
  try {
    localStorage.removeItem(REPORT_HISTORY_KEY)
    return true
  } catch {
    return false
  }
}

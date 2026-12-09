// ─── Native CSV Export Utility ───────────────────────────────────────────────
// Generates RFC-4180 compliant, UTF-8 (BOM) CSV strings and downloads via Blob.
// Protects against CSV formula injection (Excel/Sheets) from user-entered text.
// ---------------------------------------------------------------------------

const FORMULA_TRIGGER_RE = /^[\s]*[=+\-@\t\r]/

/**
 * Sanitize and escape a single CSV cell value.
 * - Neutralizes formula injection (=, +, -, @, tab, CR) by prefixing `'`.
 * - Escapes internal double quotes and wraps fields containing delimiters/newlines.
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return ''
  let str = String(value)

  // Normalize CRLF/CR inside cells to LF
  str = str.replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  // Guard against formula injection
  if (FORMULA_TRIGGER_RE.test(str)) {
    str = `'${str}`
  }

  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Build a UTF-8 BOM-prefixed CSV string from columns & row objects.
 */
export function buildCsvContent({ columns = [], rows = [] }) {
  const headerLine = columns.map(col => sanitizeCsvCell(col.label)).join(',')
  const dataLines = rows.map(row =>
    columns.map(col => sanitizeCsvCell(row?.[col.key] ?? '')).join(',')
  )
  return '\uFEFF' + [headerLine, ...dataLines].join('\r\n')
}

export function buildReportFilename({ reportTitle, dateStr, extension }) {
  const safeSlug = String(reportTitle || 'Report')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  const safeDate = dateStr || new Date().toISOString().slice(0, 10)
  const ext = String(extension || 'csv').replace(/^\./, '').toLowerCase()
  return `PlateSync_${safeSlug}_${safeDate}.${ext}`
}

export function downloadCsv({ columns, rows, filename }) {
  const csvContent = buildCsvContent({ columns, rows })
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename || 'PlateSync_Report.csv')
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  return csvContent
}

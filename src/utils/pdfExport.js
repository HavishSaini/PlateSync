// ─── Client-Side PDF Report Generator ───────────────────────────────────────
// Uses jsPDF, jspdf-autotable, and html2canvas to produce print-friendly A4
// PlateSync PDF reports with branding, repeated table headers, pagination,
// wrapped text, safe currency formatting, and optional chart snapshots.
// ---------------------------------------------------------------------------

import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import html2canvas from 'html2canvas'
import { buildReportFilename } from './csvExport'

const BRAND_GREEN = [19, 128, 82]      // #138052
const BRAND_DARK = [21, 53, 43]        // #15352B
const TEXT_MUTED = [104, 118, 110]     // #68766E
const SURFACE_LIGHT = [248, 250, 245]  // #F8FAF5
const BORDER_LIGHT = [226, 235, 228]   // #E2EBE4
const AMBER_BG = [254, 243, 199]       // #FEF3C7
const AMBER_TEXT = [146, 64, 14]       // #92400E

/**
 * Standard PDF Helvetica font cannot render U+20B9 (₹).
 * Replace ₹ with ASCII-safe "INR " so currency values never clip or garble.
 */
export function sanitizePdfText(val) {
  if (val === null || val === undefined) return ''
  return String(val)
    .replace(/₹\s*/g, 'INR ')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
}

function drawPageHeader(doc, report, pageWidth, margin) {
  // Top accent bar
  doc.setFillColor(...BRAND_GREEN)
  doc.rect(0, 0, pageWidth, 4, 'F')

  // Brand badge "P"
  doc.setFillColor(...BRAND_GREEN)
  doc.roundedRect(margin, 12, 10, 10, 2, 2, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('P', margin + 3.3, 19.2)

  // Brand name & subtitle
  doc.setTextColor(...BRAND_DARK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('PlateSync', margin + 13, 17.5)

  doc.setTextColor(...TEXT_MUTED)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text('Hostel Mess Operations & Sustainability Portal', margin + 13, 21.8)

  // Right-side metadata
  const genTime = new Date(report.generatedAt).toLocaleString()
  doc.setFontSize(8)
  doc.text(`Generated: ${sanitizePdfText(genTime)}`, pageWidth - margin, 16.5, { align: 'right' })
  doc.text(
    `Period: ${sanitizePdfText(report.dateBounds?.label || '')}`,
    pageWidth - margin,
    21,
    { align: 'right' }
  )

  // Divider
  doc.setDrawColor(...BORDER_LIGHT)
  doc.setLineWidth(0.4)
  doc.line(margin, 26, pageWidth - margin, 26)

  // Report Title
  doc.setTextColor(...BRAND_DARK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text(sanitizePdfText(report.title), margin, 34)

  doc.setTextColor(...TEXT_MUTED)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  const subLines = doc.splitTextToSize(sanitizePdfText(report.subtitle || ''), pageWidth - margin * 2)
  doc.text(subLines, margin, 39.5)

  let cursorY = 40 + subLines.length * 4.5

  // Demo notice banner if applicable
  if (report.includeDemoData || report.hasDemoRecords) {
    doc.setFillColor(...AMBER_BG)
    doc.roundedRect(margin, cursorY, pageWidth - margin * 2, 10, 1.5, 1.5, 'F')
    doc.setTextColor(...AMBER_TEXT)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    const noticeLines = doc.splitTextToSize(
      sanitizePdfText(`NOTICE: ${report.demoNotice}`),
      pageWidth - margin * 2 - 6
    )
    doc.text(noticeLines, margin + 3, cursorY + 6)
    cursorY += Math.max(12, noticeLines.length * 4.5 + 4)
  }

  return cursorY + 2
}

function drawSummaryGrid(doc, cards, startY, pageWidth, margin) {
  if (!Array.isArray(cards) || cards.length === 0) return startY
  const usableWidth = pageWidth - margin * 2
  const cols = Math.min(4, Math.max(2, cards.length >= 4 ? 4 : cards.length))
  const gap = 4
  const cardWidth = (usableWidth - gap * (cols - 1)) / cols
  const cardHeight = 18

  let y = startY
  cards.forEach((card, idx) => {
    const colIdx = idx % cols
    if (idx > 0 && colIdx === 0) {
      y += cardHeight + gap
    }
    const x = margin + colIdx * (cardWidth + gap)

    doc.setFillColor(...SURFACE_LIGHT)
    doc.setDrawColor(...BORDER_LIGHT)
    doc.roundedRect(x, y, cardWidth, cardHeight, 1.5, 1.5, 'FD')

    doc.setTextColor(...TEXT_MUTED)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    doc.text(sanitizePdfText(card.label).toUpperCase(), x + 3, y + 5)

    doc.setTextColor(...BRAND_GREEN)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11.5)
    doc.text(sanitizePdfText(card.value), x + 3, y + 11.5)

    doc.setTextColor(...TEXT_MUTED)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    const detail = sanitizePdfText(card.detail || '')
    const truncatedDetail = detail.length > 34 ? `${detail.slice(0, 32)}...` : detail
    doc.text(truncatedDetail, x + 3, y + 15.8)
  })

  return y + cardHeight + 6
}

function renderDataTable(doc, columns, rows, startY, margin) {
  if (!columns || columns.length === 0) return startY

  if (!rows || rows.length === 0) {
    doc.setFillColor(...SURFACE_LIGHT)
    doc.setDrawColor(...BORDER_LIGHT)
    doc.roundedRect(margin, startY, doc.internal.pageSize.getWidth() - margin * 2, 12, 1.5, 1.5, 'FD')
    doc.setTextColor(...TEXT_MUTED)
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(9.5)
    doc.text('No records available for the selected filters.', margin + 4, startY + 7.5)
    return startY + 16
  }

  const head = [columns.map(c => sanitizePdfText(c.label))]
  const body = rows.map(row => columns.map(c => sanitizePdfText(row?.[c.key] ?? '')))

  const columnStyles = {}
  columns.forEach((col, i) => {
    if (col.align === 'right') {
      columnStyles[i] = { halign: 'right' }
    }
  })

  autoTable(doc, {
    startY,
    head,
    body,
    margin: { left: margin, right: margin, top: 18, bottom: 16 },
    showHead: 'everyPage',
    styles: {
      font: 'helvetica',
      fontSize: columns.length >= 8 ? 7.5 : 8.5,
      cellPadding: 2.5,
      overflow: 'linebreak',
      textColor: BRAND_DARK,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: BRAND_GREEN,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: columns.length >= 8 ? 7.5 : 8.5,
    },
    alternateRowStyles: {
      fillColor: SURFACE_LIGHT,
    },
    columnStyles,
  })

  return (doc.lastAutoTable?.finalY || startY) + 6
}

function renderLimitationsBlock(doc, limitations, startY, pageWidth, margin) {
  if (!Array.isArray(limitations) || limitations.length === 0) return startY
  const pageHeight = doc.internal.pageSize.getHeight()
  let y = startY
  if (y > pageHeight - 38) {
    doc.addPage()
    y = 20
  }

  doc.setTextColor(...BRAND_DARK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text('Data Limitations & Calculation Notes', margin, y)
  y += 5

  doc.setTextColor(...TEXT_MUTED)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)

  limitations.forEach(item => {
    const lines = doc.splitTextToSize(`• ${sanitizePdfText(item)}`, pageWidth - margin * 2)
    if (y + lines.length * 4 > pageHeight - 16) {
      doc.addPage()
      y = 20
    }
    doc.text(lines, margin, y)
    y += lines.length * 4 + 1.5
  })

  return y + 4
}

function renderAiSummaryBlock(doc, aiSummary, report, startY, pageWidth, margin) {
  if (!aiSummary?.data) return startY
  const data = aiSummary.data
  const pageHeight = doc.internal.pageSize.getHeight()
  const maxWidth = pageWidth - margin * 2
  let y = startY

  const ensureSpace = (needed = 14) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage()
      y = 18
    }
  }

  ensureSpace(24)

  // Section header
  doc.setFillColor(...SURFACE_LIGHT)
  doc.roundedRect(margin, y, maxWidth, 12, 1.5, 1.5, 'F')
  doc.setTextColor(...BRAND_GREEN)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('AI Executive Summary (Advisory Analysis)', margin + 3, y + 5.5)

  doc.setTextColor(...TEXT_MUTED)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  const metaParts = [
    `Model: ${aiSummary.model || 'gemini-3.5-flash-lite'}`,
    aiSummary.generatedAt ? `Generated: ${new Date(aiSummary.generatedAt).toLocaleString()}` : null,
    report?.includeDemoData || report?.hasDemoRecords ? 'Includes Demonstration Data' : 'Actual Records Only',
  ].filter(Boolean)
  doc.text(sanitizePdfText(metaParts.join(' | ')), margin + 3, y + 10)
  y += 16

  // Executive summary text
  if (data.summary) {
    doc.setTextColor(...BRAND_DARK)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    const sumLines = doc.splitTextToSize(sanitizePdfText(data.summary), maxWidth)
    sumLines.forEach(line => {
      ensureSpace(6)
      doc.text(line, margin, y)
      y += 4.3
    })
    y += 3
  }

  const writeBulletSection = (heading, items, formatter) => {
    if (!Array.isArray(items) || items.length === 0) return
    ensureSpace(12)
    doc.setTextColor(...BRAND_DARK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.text(sanitizePdfText(heading), margin, y)
    y += 4.5

    doc.setTextColor(...TEXT_MUTED)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)

    items.slice(0, 6).forEach(item => {
      const text = sanitizePdfText(`- ${formatter(item)}`)
      const lines = doc.splitTextToSize(text, maxWidth - 2)
      lines.forEach(line => {
        ensureSpace(5)
        doc.text(line, margin + 2, y)
        y += 3.9
      })
      y += 1
    })
    y += 2
  }

  writeBulletSection('Key Findings', data.keyFindings, f =>
    `${f.title || 'Finding'}: ${f.description || ''} (${f.metricEvidence || 'N/A'})`
  )
  writeBulletSection('Operational Risks & Warnings', data.warnings, w => String(w))
  writeBulletSection('Advisory Recommendations', data.recommendations, r =>
    `[${String(r.priority || 'medium').toUpperCase()}] ${r.title || 'Action'}: ${r.suggestedAction || ''}`
  )
  writeBulletSection('AI Data Limitations', data.dataLimitations, l => String(l))

  return y + 4
}

function addFootersToAllPages(doc, reportTitle, margin) {
  const pageCount = doc.getNumberOfPages()
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()

  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i)
    doc.setDrawColor(...BORDER_LIGHT)
    doc.setLineWidth(0.3)
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12)

    doc.setTextColor(...TEXT_MUTED)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text(
      `PlateSync Mess Management · ${sanitizePdfText(reportTitle)}`,
      margin,
      pageHeight - 7
    )
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 7, { align: 'right' })
  }
  return pageCount
}

/**
 * Build a jsPDF instance for any PlateSync report.
 */
export async function buildPdfDocument({
  report,
  options = { includeSummary: true, includeDetails: true, includeCharts: true },
  chartElement = null,
}) {
  const isWide =
    report.reportType === 'inventory' ||
    report.reportType === 'transactions' ||
    report.reportType === 'waste' ||
    report.reportType === 'attendance' ||
    (report.columns && report.columns.length >= 7)

  const doc = new jsPDF({
    orientation: isWide ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 14

  let y = drawPageHeader(doc, report, pageWidth, margin)

  if (options.includeSummary !== false) {
    y = drawSummaryGrid(doc, report.summaryCards, y, pageWidth, margin)
  }

  if (options.includeAiSummary && options.aiSummary?.data) {
    y = renderAiSummaryBlock(doc, options.aiSummary, report, y, pageWidth, margin)
  }

  // Optional chart snapshot via html2canvas
  if (options.includeCharts !== false && chartElement && typeof window !== 'undefined') {
    try {
      const canvas = await html2canvas(chartElement, {
        backgroundColor: '#ffffff',
        scale: 2,
        logging: false,
        useCORS: true,
      })
      const imgData = canvas.toDataURL('image/png')
      const maxImgW = pageWidth - margin * 2
      const imgH = Math.min(72, (canvas.height * maxImgW) / canvas.width)

      if (y + imgH + 12 > pageHeight - 18) {
        doc.addPage()
        y = 18
      }

      doc.setTextColor(...BRAND_DARK)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10.5)
      doc.text(sanitizePdfText(report.chartData?.title || 'Visual Summary'), margin, y)
      y += 4

      doc.addImage(imgData, 'PNG', margin, y, maxImgW, imgH)
      y += imgH + 6
    } catch {
      // Skip chart snapshot gracefully if DOM capture is unavailable
    }
  }

  if (report.reportType === 'comprehensive' && Array.isArray(report.sections)) {
    report.sections.forEach((sec) => {
      doc.addPage()
      let secY = 18

      doc.setTextColor(...BRAND_DARK)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(13)
      doc.text(sanitizePdfText(sec.title), margin, secY)
      secY += 5

      doc.setTextColor(...TEXT_MUTED)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8.5)
      doc.text(sanitizePdfText(sec.subtitle || ''), margin, secY)
      secY += 6

      if (options.includeSummary !== false) {
        secY = drawSummaryGrid(doc, sec.summaryCards, secY, pageWidth, margin)
      }

      if (options.includeDetails !== false) {
        renderDataTable(doc, sec.columns, sec.rows, secY, margin)
      }
    })

    doc.addPage()
    renderLimitationsBlock(doc, report.limitations, 20, pageWidth, margin)
  } else {
    if (options.includeDetails !== false) {
      y = renderDataTable(doc, report.columns, report.rows, y, margin)
    }
    renderLimitationsBlock(doc, report.limitations, y, pageWidth, margin)
  }

  const pageCount = addFootersToAllPages(doc, report.title, margin)
  return { doc, pageCount }
}

export async function exportReportToPdf({
  report,
  options,
  chartElement = null,
}) {
  const { doc, pageCount } = await buildPdfDocument({ report, options, chartElement })
  const dateStr = report.dateBounds?.endDate || new Date().toISOString().slice(0, 10)
  const filename = buildReportFilename({
    reportTitle: report.title,
    dateStr,
    extension: 'pdf',
  })
  doc.save(filename)
  return { filename, pageCount }
}

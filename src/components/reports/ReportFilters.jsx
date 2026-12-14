import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faFilePdf,
  faFileCsv,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons'
import {
  ALL_STATUSES,
  INVENTORY_CATEGORIES,
  REPORT_DATE_RANGES,
  REPORT_FILTER_CONFIG,
  REPORT_MEAL_FILTERS,
  REPORT_TYPES,
  SEVERITIES,
  STOCK_STATUS_FILTERS,
  TRANSACTION_TYPES,
  PARTNER_CATEGORIES,
  DONATION_LIFECYCLE_STATUSES,
  getAllPartners,
} from '../../utils/reportData'

export default function ReportFilters({
  config,
  onChange,
  dateError,
  exportFormat,
  onFormatChange,
  pdfOptions,
  onPdfOptionsChange,
}) {
  const activeMeta = REPORT_FILTER_CONFIG[config.reportType] || {}

  const updateField = (key, value) => {
    onChange(prev => ({ ...prev, [key]: value }))
  }

  return (
    <div className="rep-card">
      <div className="rep-card-header">
        <div>
          <h3>1. Select Report Type &amp; Filters</h3>
          <p>Only filters relevant to the selected report are shown below.</p>
        </div>

        <div className="rep-format-switch" role="group" aria-label="Export format">
          <button
            type="button"
            className={`rep-format-btn${exportFormat === 'PDF' ? ' active' : ''}`}
            onClick={() => onFormatChange('PDF')}
          >
            <FontAwesomeIcon icon={faFilePdf} />
            PDF
          </button>
          <button
            type="button"
            className={`rep-format-btn${exportFormat === 'CSV' ? ' active' : ''}`}
            onClick={() => onFormatChange('CSV')}
          >
            <FontAwesomeIcon icon={faFileCsv} />
            CSV
          </button>
        </div>
      </div>

      {/* Report Type Cards */}
      <div className="rep-type-grid" role="radiogroup" aria-label="Report types">
        {REPORT_TYPES.map(rt => (
          <button
            key={rt.id}
            type="button"
            role="radio"
            aria-checked={config.reportType === rt.id}
            className={`rep-type-card${config.reportType === rt.id ? ' active' : ''}`}
            onClick={() => updateField('reportType', rt.id)}
          >
            <strong>{rt.label}</strong>
            <span>{rt.description}</span>
          </button>
        ))}
      </div>

      {/* Contextual Filters */}
      <div className="rep-filter-grid">
        {activeMeta.dateRange && (
          <div className="rep-field">
            <label htmlFor="rep-date-range">Date Range</label>
            <select
              id="rep-date-range"
              className="rep-select"
              value={config.rangeKey}
              onChange={e => updateField('rangeKey', e.target.value)}
            >
              {REPORT_DATE_RANGES.map(r => (
                <option key={r.key} value={r.key}>{r.label}</option>
              ))}
            </select>
          </div>
        )}

        {activeMeta.dateRange && config.rangeKey === 'custom' && (
          <>
            <div className="rep-field">
              <label htmlFor="rep-start-date">Start Date</label>
              <input
                id="rep-start-date"
                type="date"
                className="rep-input"
                value={config.customStart}
                onChange={e => updateField('customStart', e.target.value)}
              />
            </div>
            <div className="rep-field">
              <label htmlFor="rep-end-date">End Date</label>
              <input
                id="rep-end-date"
                type="date"
                className="rep-input"
                value={config.customEnd}
                onChange={e => updateField('customEnd', e.target.value)}
              />
            </div>
          </>
        )}

        {activeMeta.meal && (
          <div className="rep-field">
            <label htmlFor="rep-meal-filter">Meal Type</label>
            <select
              id="rep-meal-filter"
              className="rep-select"
              value={config.mealFilter}
              onChange={e => updateField('mealFilter', e.target.value)}
            >
              {REPORT_MEAL_FILTERS.map(m => (
                <option key={m} value={m}>
                  {m === 'All' ? 'All Meals' : m}
                </option>
              ))}
            </select>
          </div>
        )}

        {activeMeta.inventoryCategory && (
          <div className="rep-field">
            <label htmlFor="rep-cat-filter">Ingredient Category</label>
            <select
              id="rep-cat-filter"
              className="rep-select"
              value={config.categoryFilter}
              onChange={e => updateField('categoryFilter', e.target.value)}
            >
              <option value="All">All Categories</option>
              {INVENTORY_CATEGORIES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        )}

        {activeMeta.stockStatus && (
          <div className="rep-field">
            <label htmlFor="rep-stock-status">Stock Status</label>
            <select
              id="rep-stock-status"
              className="rep-select"
              value={config.stockStatusFilter}
              onChange={e => updateField('stockStatusFilter', e.target.value)}
            >
              {STOCK_STATUS_FILTERS.map(s => (
                <option key={s} value={s}>{s === 'All' ? 'All Statuses' : s}</option>
              ))}
            </select>
          </div>
        )}

        {activeMeta.transactionType && (
          <div className="rep-field">
            <label htmlFor="rep-tx-type">Transaction Type</label>
            <select
              id="rep-tx-type"
              className="rep-select"
              value={config.transactionTypeFilter}
              onChange={e => updateField('transactionTypeFilter', e.target.value)}
            >
              <option value="All">All Types</option>
              {TRANSACTION_TYPES.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        )}

        {activeMeta.transactionSource && (
          <div className="rep-field">
            <label htmlFor="rep-tx-source">Tracking Source</label>
            <select
              id="rep-tx-source"
              className="rep-select"
              value={config.transactionSourceFilter}
              onChange={e => updateField('transactionSourceFilter', e.target.value)}
            >
              <option value="All">Manual &amp; Meal-wise</option>
              <option value="Manual">Manual Only</option>
              <option value="Meal-wise">Meal-wise Consumption Only</option>
            </select>
          </div>
        )}

        {activeMeta.issueStatus && (
          <div className="rep-field">
            <label htmlFor="rep-issue-status">Issue Status</label>
            <select
              id="rep-issue-status"
              className="rep-select"
              value={config.issueStatusFilter}
              onChange={e => updateField('issueStatusFilter', e.target.value)}
            >
              <option value="All">All Statuses</option>
              {ALL_STATUSES.map(st => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
        )}

        {activeMeta.issuePriority && (
          <div className="rep-field">
            <label htmlFor="rep-issue-priority">Issue Priority</label>
            <select
              id="rep-issue-priority"
              className="rep-select"
              value={config.issuePriorityFilter}
              onChange={e => updateField('issuePriorityFilter', e.target.value)}
            >
              <option value="All">All Priorities</option>
              {SEVERITIES.map(sev => (
                <option key={sev} value={sev}>{sev}</option>
              ))}
            </select>
          </div>
        )}

        {activeMeta.donationPartner && (
          <div className="rep-field">
            <label htmlFor="rep-donation-partner">Recipient Partner</label>
            <select
              id="rep-donation-partner"
              className="rep-select"
              value={config.partnerFilter}
              onChange={e => updateField('partnerFilter', e.target.value)}
            >
              <option value="All">All Partners</option>
              {getAllPartners(Boolean(config.includeDemoData)).map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        )}

        {activeMeta.partnerCategory && (
          <div className="rep-field">
            <label htmlFor="rep-partner-cat">Organization Category</label>
            <select
              id="rep-partner-cat"
              className="rep-select"
              value={config.partnerCategoryFilter}
              onChange={e => updateField('partnerCategoryFilter', e.target.value)}
            >
              <option value="All">All Categories</option>
              {PARTNER_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        )}

        {activeMeta.donationStatus && (
          <div className="rep-field">
            <label htmlFor="rep-donation-status">Donation Status</label>
            <select
              id="rep-donation-status"
              className="rep-select"
              value={config.donationStatusFilter}
              onChange={e => updateField('donationStatusFilter', e.target.value)}
            >
              <option value="All">All Statuses</option>
              {DONATION_LIFECYCLE_STATUSES.map(st => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {dateError && (
        <div className="rep-notice error" role="alert" style={{ marginBottom: 12 }}>
          <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginTop: 2 }} />
          <span>{dateError}</span>
        </div>
      )}

      {/* Report Options & Demo Toggle */}
      <div className="rep-options-bar">
        <div className="rep-checkbox-group">
          {activeMeta.demoToggle && (
            <label className="rep-checkbox-label">
              <input
                type="checkbox"
                checked={config.includeDemoData}
                onChange={e => updateField('includeDemoData', e.target.checked)}
              />
              <span>Include demonstration data</span>
            </label>
          )}
        </div>

        {exportFormat === 'PDF' && (
          <div className="rep-checkbox-group">
            <label className="rep-checkbox-label">
              <input
                type="checkbox"
                checked={pdfOptions.includeSummary}
                onChange={e =>
                  onPdfOptionsChange(prev => ({ ...prev, includeSummary: e.target.checked }))
                }
              />
              <span>Include summary statistics</span>
            </label>
            <label className="rep-checkbox-label">
              <input
                type="checkbox"
                checked={pdfOptions.includeDetails}
                onChange={e =>
                  onPdfOptionsChange(prev => ({ ...prev, includeDetails: e.target.checked }))
                }
              />
              <span>Include detailed records</span>
            </label>
            <label className="rep-checkbox-label">
              <input
                type="checkbox"
                checked={pdfOptions.includeCharts}
                onChange={e =>
                  onPdfOptionsChange(prev => ({ ...prev, includeCharts: e.target.checked }))
                }
              />
              <span>Include charts</span>
            </label>
          </div>
        )}
      </div>
    </div>
  )
}

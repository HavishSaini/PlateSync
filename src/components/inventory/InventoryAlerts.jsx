import { useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faTriangleExclamation,
  faCircleXmark,
  faClock,
  faCircleCheck,
  faPlus,
  faCalendarXmark,
} from '@fortawesome/free-solid-svg-icons'
import {
  formatNumber,
  getIngredientAlertStatus,
} from '../../utils/inventoryStorage'

const ALERT_FILTERS = [
  { key: 'All', label: 'All Alerts' },
  { key: 'Out of Stock', label: 'Out of Stock' },
  { key: 'Low Stock', label: 'Low Stock' },
  { key: 'Expired', label: 'Expired' },
  { key: 'Expiring Soon', label: 'Expiring Soon (7d)' },
]

export default function InventoryAlerts({
  ingredients = [],
  onOpenTransaction,
}) {
  const [filter, setFilter] = useState('All')

  const categorized = useMemo(() => {
    const outOfStock = []
    const lowStock = []
    const expired = []
    const expiringSoon = []

    ingredients.forEach(item => {
      const status = getIngredientAlertStatus(item)
      if (status.isOutOfStock) outOfStock.push({ item, status })
      else if (status.isLowStock) lowStock.push({ item, status })

      if (status.isExpired) expired.push({ item, status })
      else if (status.isExpiringSoon) expiringSoon.push({ item, status })
    })

    return { outOfStock, lowStock, expired, expiringSoon }
  }, [ingredients])

  const filteredItems = useMemo(() => {
    const map = new Map()
    const addEntry = ({ item, status }) => {
      if (!map.has(item.id)) map.set(item.id, { item, status })
    }

    if (filter === 'All' || filter === 'Out of Stock') {
      categorized.outOfStock.forEach(addEntry)
    }
    if (filter === 'All' || filter === 'Low Stock') {
      categorized.lowStock.forEach(addEntry)
    }
    if (filter === 'All' || filter === 'Expired') {
      categorized.expired.forEach(addEntry)
    }
    if (filter === 'All' || filter === 'Expiring Soon') {
      categorized.expiringSoon.forEach(addEntry)
    }

    return Array.from(map.values())
  }, [categorized, filter])

  const totalAlertItems =
    categorized.outOfStock.length +
    categorized.lowStock.length +
    categorized.expired.length +
    categorized.expiringSoon.length

  return (
    <div className="inv-section">
      {/* Alert Summary Cards */}
      <div className="inv-kpi-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div className="inv-kpi-card">
          <div className="inv-kpi-top">
            <small>Out of Stock</small>
            <span className="inv-kpi-icon danger">
              <FontAwesomeIcon icon={faCircleXmark} />
            </span>
          </div>
          <div className="inv-kpi-value danger">{categorized.outOfStock.length}</div>
          <span className="inv-kpi-sub">Ingredients with 0 quantity</span>
        </div>

        <div className="inv-kpi-card">
          <div className="inv-kpi-top">
            <small>Low Stock</small>
            <span className="inv-kpi-icon warm">
              <FontAwesomeIcon icon={faTriangleExclamation} />
            </span>
          </div>
          <div className="inv-kpi-value warm">{categorized.lowStock.length}</div>
          <span className="inv-kpi-sub">At or below minimum threshold</span>
        </div>

        <div className="inv-kpi-card">
          <div className="inv-kpi-top">
            <small>Expired</small>
            <span className="inv-kpi-icon danger">
              <FontAwesomeIcon icon={faCalendarXmark} />
            </span>
          </div>
          <div className="inv-kpi-value danger">{categorized.expired.length}</div>
          <span className="inv-kpi-sub">Past expiry date — inspect immediately</span>
        </div>

        <div className="inv-kpi-card">
          <div className="inv-kpi-top">
            <small>Expiring Soon</small>
            <span className="inv-kpi-icon warm">
              <FontAwesomeIcon icon={faClock} />
            </span>
          </div>
          <div className="inv-kpi-value warm">{categorized.expiringSoon.length}</div>
          <span className="inv-kpi-sub">Expiring within next 7 days</span>
        </div>
      </div>

      {/* Filter & Alert List */}
      <div className="inv-card">
        <div className="inv-card-header">
          <div>
            <h3>Stock &amp; Expiry Alerts</h3>
            <p>Filter active inventory alerts and restock or adjust quantities directly.</p>
          </div>
        </div>

        <div className="inv-alert-filters">
          {ALERT_FILTERS.map(opt => (
            <button
              key={opt.key}
              type="button"
              className={`inv-alert-pill-btn${filter === opt.key ? ' active' : ''}`}
              onClick={() => setFilter(opt.key)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {totalAlertItems === 0 ? (
          <div className="inv-empty">
            <span className="inv-empty-icon">
              <FontAwesomeIcon icon={faCircleCheck} />
            </span>
            <h4>All stock levels and expiry dates are healthy</h4>
            <p>No ingredients are currently low on stock, out of stock, expired, or expiring within 7 days.</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="inv-empty">
            <h4>No alerts in &ldquo;{filter}&rdquo;</h4>
            <p>Select another alert category above to inspect other flagged ingredients.</p>
          </div>
        ) : (
          <div className="inv-table-wrap">
            <table className="inv-table">
              <thead>
                <tr>
                  <th>Ingredient</th>
                  <th>Category</th>
                  <th>Available vs Threshold</th>
                  <th>Expiry Status</th>
                  <th>Active Alerts</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map(({ item, status }) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                      <span className="inv-subtext">
                        {item.id}
                        {item.supplier ? ` · ${item.supplier}` : ''}
                      </span>
                    </td>
                    <td>{item.category}</td>
                    <td>
                      <strong>
                        {formatNumber(item.availableQuantity)} {item.unit}
                      </strong>
                      <span className="inv-subtext">
                        Min threshold: {formatNumber(item.minThreshold)} {item.unit}
                      </span>
                    </td>
                    <td>
                      {item.expiryDate ? (
                        <>
                          <strong>{item.expiryDate}</strong>
                          <span className="inv-subtext">
                            {status.daysUntilExpiry < 0
                              ? `Expired ${Math.abs(status.daysUntilExpiry)} day(s) ago`
                              : status.daysUntilExpiry === 0
                              ? 'Expires today'
                              : `In ${status.daysUntilExpiry} day(s)`}
                          </span>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <div className="inv-badge-group">
                        {status.isOutOfStock && (
                          <span className="inv-badge inv-badge-out">Out of Stock</span>
                        )}
                        {status.isLowStock && (
                          <span className="inv-badge inv-badge-low">Low Stock</span>
                        )}
                        {status.isExpired && (
                          <span className="inv-badge inv-badge-expired">Expired</span>
                        )}
                        {status.isExpiringSoon && (
                          <span className="inv-badge inv-badge-expiring">Expiring Soon</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="inv-btn inv-btn-secondary"
                        onClick={() =>
                          onOpenTransaction(
                            item.id,
                            status.isExpired ? 'Stock Adjustment' : 'Stock Added'
                          )
                        }
                      >
                        <FontAwesomeIcon icon={faPlus} />
                        {status.isExpired ? 'Adjust Stock' : 'Restock'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

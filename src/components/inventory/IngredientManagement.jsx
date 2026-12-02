import { useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faMagnifyingGlass,
  faPlus,
  faPenToSquare,
  faTrash,
  faEye,
  faBoxesStacked,
  faRightLeft,
  faXmark,
  faTriangleExclamation,
  faCheckCircle,
  faClock,
} from '@fortawesome/free-solid-svg-icons'
import {
  INVENTORY_CATEGORIES,
  deleteIngredient,
  formatCurrencyINR,
  formatNumber,
  getIngredientAlertStatus,
  getInventoryTransactions,
} from '../../utils/inventoryStorage'
import { useToast } from '../../context/ToastContext'

function renderAlertBadges(status) {
  const badges = []
  if (status.isOutOfStock) {
    badges.push(
      <span key="out" className="inv-badge inv-badge-out">
        Out of Stock
      </span>
    )
  } else if (status.isLowStock) {
    badges.push(
      <span key="low" className="inv-badge inv-badge-low">
        Low Stock
      </span>
    )
  }

  if (status.isExpired) {
    badges.push(
      <span key="exp" className="inv-badge inv-badge-expired">
        Expired
      </span>
    )
  } else if (status.isExpiringSoon) {
    badges.push(
      <span key="soon" className="inv-badge inv-badge-expiring">
        Expiring in {status.daysUntilExpiry === 0 ? 'today' : `${status.daysUntilExpiry}d`}
      </span>
    )
  }

  if (badges.length === 0) {
    badges.push(
      <span key="ok" className="inv-badge inv-badge-healthy">
        Healthy
      </span>
    )
  }

  return <div className="inv-badge-group">{badges}</div>
}

export default function IngredientManagement({
  ingredients = [],
  onOpenAdd,
  onOpenEdit,
  onOpenTransaction,
  onChanged,
}) {
  const { addToast } = useToast()

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [alertFilter, setAlertFilter] = useState('All')
  const [sortBy, setSortBy] = useState('qty-asc')

  const [detailItem, setDetailItem] = useState(null)
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()

    const list = ingredients.filter(item => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) {
        return false
      }

      const status = getIngredientAlertStatus(item)
      if (alertFilter === 'Healthy' && status.hasAnyAlert) return false
      if (alertFilter === 'Low Stock' && !status.isLowStock) return false
      if (alertFilter === 'Out of Stock' && !status.isOutOfStock) return false
      if (alertFilter === 'Expiring Soon' && !status.isExpiringSoon) return false
      if (alertFilter === 'Expired' && !status.isExpired) return false

      if (q) {
        const hay = `${item.name} ${item.id} ${item.category} ${item.supplier}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    const sorted = [...list]
    sorted.sort((a, b) => {
      if (sortBy === 'qty-asc') return a.availableQuantity - b.availableQuantity
      if (sortBy === 'qty-desc') return b.availableQuantity - a.availableQuantity
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name)
      if (sortBy === 'value-desc') {
        return b.availableQuantity * b.unitCost - a.availableQuantity * a.unitCost
      }
      return 0
    })

    return sorted
  }, [ingredients, search, categoryFilter, alertFilter, sortBy])

  const detailTransactions = useMemo(() => {
    if (!detailItem) return []
    return getInventoryTransactions({ ingredientId: detailItem.id }).slice(0, 6)
  }, [detailItem])

  const handleConfirmDelete = () => {
    if (!confirmDeleteItem) return
    const res = deleteIngredient(confirmDeleteItem.id)
    if (!res.success) {
      addToast({ message: res.error, type: 'error' })
    } else {
      addToast({
        message: `Removed "${confirmDeleteItem.name}" from active inventory (history preserved).`,
        type: 'info',
      })
      onChanged?.()
    }
    setConfirmDeleteItem(null)
  }

  return (
    <div className="inv-card">
      <div className="inv-card-header">
        <div>
          <h3>Ingredient Master List</h3>
          <p>
            Manage ingredients, thresholds, unit purchase costs, and stock status. Showing{' '}
            <strong>{filtered.length}</strong> of <strong>{ingredients.length}</strong> active items.
          </p>
        </div>
        <button type="button" className="inv-btn inv-btn-primary" onClick={onOpenAdd}>
          <FontAwesomeIcon icon={faPlus} />
          Add Ingredient
        </button>
      </div>

      {/* Filters & Sorting */}
      <div className="inv-filter-bar">
        <div className="inv-search-wrap">
          <FontAwesomeIcon icon={faMagnifyingGlass} />
          <input
            type="text"
            className="inv-input"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search ingredient, supplier, or ID..."
            aria-label="Search ingredients"
          />
        </div>

        <select
          className="inv-select"
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="All">All Categories</option>
          {INVENTORY_CATEGORIES.map(cat => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>

        <select
          className="inv-select"
          value={alertFilter}
          onChange={e => setAlertFilter(e.target.value)}
          aria-label="Filter by alert status"
        >
          <option value="All">All Alert Statuses</option>
          <option value="Healthy">Healthy Stock</option>
          <option value="Low Stock">Low Stock</option>
          <option value="Out of Stock">Out of Stock</option>
          <option value="Expiring Soon">Expiring Soon (7d)</option>
          <option value="Expired">Expired</option>
        </select>

        <select
          className="inv-select"
          value={sortBy}
          onChange={e => setSortBy(e.target.value)}
          aria-label="Sort ingredients"
        >
          <option value="qty-asc">Stock Quantity: Low to High</option>
          <option value="qty-desc">Stock Quantity: High to Low</option>
          <option value="name-asc">Name: A to Z</option>
          <option value="value-desc">Stock Value: High to Low</option>
        </select>
      </div>

      {ingredients.length === 0 ? (
        <div className="inv-empty">
          <span className="inv-empty-icon">
            <FontAwesomeIcon icon={faBoxesStacked} />
          </span>
          <h4>No ingredients in inventory</h4>
          <p>Add your first ingredient to begin tracking mess stock levels, costs, and alerts.</p>
          <button type="button" className="inv-btn inv-btn-primary" onClick={onOpenAdd}>
            <FontAwesomeIcon icon={faPlus} />
            Add First Ingredient
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="inv-empty">
          <h4>No matching ingredients</h4>
          <p>Try clearing your search or changing the category and alert status filters.</p>
          <button
            type="button"
            className="inv-btn inv-btn-secondary"
            onClick={() => {
              setSearch('')
              setCategoryFilter('All')
              setAlertFilter('All')
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="inv-table-wrap">
          <table className="inv-table">
            <thead>
              <tr>
                <th>Ingredient</th>
                <th>Category</th>
                <th>Available Stock</th>
                <th>Min Threshold</th>
                <th>Unit Cost / Value</th>
                <th>Expiry Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(item => {
                const status = getIngredientAlertStatus(item)
                const itemValue = item.availableQuantity * item.unitCost
                return (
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
                    </td>
                    <td>
                      {formatNumber(item.minThreshold)} {item.unit}
                    </td>
                    <td>
                      <strong>{formatCurrencyINR(itemValue)}</strong>
                      <span className="inv-subtext">
                        {formatCurrencyINR(item.unitCost)} / {item.unit}
                      </span>
                    </td>
                    <td>{item.expiryDate || '—'}</td>
                    <td>{renderAlertBadges(status)}</td>
                    <td>
                      <div className="inv-row-actions">
                        <button
                          type="button"
                          className="inv-icon-btn"
                          onClick={() => setDetailItem(item)}
                          title="View details"
                          aria-label={`View details for ${item.name}`}
                        >
                          <FontAwesomeIcon icon={faEye} />
                        </button>
                        <button
                          type="button"
                          className="inv-icon-btn"
                          onClick={() => onOpenTransaction(item.id, 'Stock Added')}
                          title="Adjust or record stock transaction"
                          aria-label={`Record stock transaction for ${item.name}`}
                        >
                          <FontAwesomeIcon icon={faRightLeft} />
                        </button>
                        <button
                          type="button"
                          className="inv-icon-btn"
                          onClick={() => onOpenEdit(item)}
                          title="Edit ingredient"
                          aria-label={`Edit ${item.name}`}
                        >
                          <FontAwesomeIcon icon={faPenToSquare} />
                        </button>
                        <button
                          type="button"
                          className="inv-icon-btn danger"
                          onClick={() => setConfirmDeleteItem(item)}
                          title="Delete ingredient"
                          aria-label={`Delete ${item.name}`}
                        >
                          <FontAwesomeIcon icon={faTrash} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Ingredient Details Modal */}
      {detailItem && (
        <div className="inv-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ing-detail-title">
          <div className="inv-modal">
            <div className="inv-modal-header">
              <h3 id="ing-detail-title">{detailItem.name} — Ingredient Details</h3>
              <button
                type="button"
                className="inv-modal-close"
                onClick={() => setDetailItem(null)}
                aria-label="Close details"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <div className="inv-modal-body">
              <div className="inv-detail-grid">
                <div className="inv-detail-item">
                  <small>Ingredient ID</small>
                  <strong>{detailItem.id}</strong>
                </div>
                <div className="inv-detail-item">
                  <small>Category</small>
                  <strong>{detailItem.category}</strong>
                </div>
                <div className="inv-detail-item">
                  <small>Available Quantity</small>
                  <strong>
                    {formatNumber(detailItem.availableQuantity)} {detailItem.unit}
                  </strong>
                </div>
                <div className="inv-detail-item">
                  <small>Minimum Threshold</small>
                  <strong>
                    {formatNumber(detailItem.minThreshold)} {detailItem.unit}
                  </strong>
                </div>
                <div className="inv-detail-item">
                  <small>Unit Purchase Cost</small>
                  <strong>
                    {formatCurrencyINR(detailItem.unitCost)} / {detailItem.unit}
                  </strong>
                </div>
                <div className="inv-detail-item">
                  <small>Current Stock Value</small>
                  <strong>
                    {formatCurrencyINR(detailItem.availableQuantity * detailItem.unitCost)}
                  </strong>
                </div>
                <div className="inv-detail-item">
                  <small>Expiry Date</small>
                  <strong>{detailItem.expiryDate || 'Not specified'}</strong>
                </div>
                <div className="inv-detail-item">
                  <small>Supplier</small>
                  <strong>{detailItem.supplier || 'Not specified'}</strong>
                </div>
                <div className="inv-detail-item">
                  <small>Date Added</small>
                  <strong>{new Date(detailItem.dateAdded).toLocaleString()}</strong>
                </div>
                <div className="inv-detail-item">
                  <small>Last Updated</small>
                  <strong>{new Date(detailItem.lastUpdated).toLocaleString()}</strong>
                </div>
              </div>

              <div>
                <p className="section-label" style={{ marginBottom: 8 }}>RECENT TRANSACTIONS</p>
                {detailTransactions.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                    No stock transactions recorded for this ingredient yet.
                  </p>
                ) : (
                  <div className="inv-compact-list">
                    {detailTransactions.map(tx => (
                      <div key={tx.id} className="inv-compact-row">
                        <div className="inv-compact-row-main">
                          <strong>
                            {tx.type} {tx.mealType ? `(${tx.mealType})` : ''}
                          </strong>
                          <span>
                            {tx.date} · {tx.reason}
                          </span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span className={tx.delta >= 0 ? 'inv-delta-pos' : 'inv-delta-neg'}>
                            {tx.delta >= 0 ? `+${formatNumber(tx.delta)}` : formatNumber(tx.delta)} {tx.unit}
                          </span>
                          <span className="inv-subtext">
                            Bal: {formatNumber(tx.updatedStock)} {tx.unit}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="inv-modal-footer">
                <button
                  type="button"
                  className="inv-btn inv-btn-secondary"
                  onClick={() => {
                    const id = detailItem.id
                    setDetailItem(null)
                    onOpenTransaction(id, 'Stock Added')
                  }}
                >
                  <FontAwesomeIcon icon={faRightLeft} />
                  Record Stock Action
                </button>
                <button
                  type="button"
                  className="inv-btn inv-btn-primary"
                  onClick={() => setDetailItem(null)}
                >
                  <FontAwesomeIcon icon={faCheckCircle} />
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {confirmDeleteItem && (
        <div className="inv-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ing-del-title">
          <div className="inv-modal sm">
            <div className="inv-modal-header">
              <h3 id="ing-del-title">Confirm Ingredient Removal</h3>
              <button
                type="button"
                className="inv-modal-close"
                onClick={() => setConfirmDeleteItem(null)}
                aria-label="Close confirmation"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <div className="inv-modal-body">
              <div className="inv-error-banner">
                <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginTop: 2 }} />
                <span>
                  Remove <strong>{confirmDeleteItem.name}</strong> ({formatNumber(confirmDeleteItem.availableQuantity)}{' '}
                  {confirmDeleteItem.unit}) from active inventory?
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                <FontAwesomeIcon icon={faClock} style={{ marginRight: 6 }} />
                Past stock transactions and meal-wise consumption records referencing this ingredient will be preserved in Inventory History.
              </p>
              <div className="inv-modal-footer">
                <button
                  type="button"
                  className="inv-btn inv-btn-secondary"
                  onClick={() => setConfirmDeleteItem(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="inv-btn inv-btn-danger"
                  onClick={handleConfirmDelete}
                >
                  <FontAwesomeIcon icon={faTrash} />
                  Delete Ingredient
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

import { useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faMagnifyingGlass,
  faClockRotateLeft,
  faRotateLeft,
} from '@fortawesome/free-solid-svg-icons'
import {
  formatNumber,
  getInventoryTransactions,
} from '../../utils/inventoryStorage'

const TYPE_FILTERS = [
  { key: 'All', label: 'All Transactions' },
  { key: 'Stock Added', label: 'Stock Additions' },
  { key: 'Stock Consumed', label: 'Stock Consumption' },
  { key: 'Stock Adjustment', label: 'Adjustments' },
  { key: 'Meal-wise Consumption', label: 'Meal-wise Consumption' },
]

function getTypeBadgeClass(type) {
  if (type === 'Stock Added') return 'inv-badge-healthy'
  if (type === 'Stock Consumed') return 'inv-badge-low'
  return 'inv-badge-neutral'
}

export default function InventoryHistory({ transactionsVersion = 0 }) {
  const [typeFilter, setTypeFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const transactions = useMemo(
    () =>
      getInventoryTransactions({
        type: typeFilter,
        search,
        startDate,
        endDate,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [typeFilter, search, startDate, endDate, transactionsVersion]
  )

  const hasActiveFilters = typeFilter !== 'All' || search !== '' || startDate !== '' || endDate !== ''

  const resetFilters = () => {
    setTypeFilter('All')
    setSearch('')
    setStartDate('')
    setEndDate('')
  }

  return (
    <div className="inv-card">
      <div className="inv-card-header">
        <div>
          <h3>Inventory Transaction History</h3>
          <p>
            Complete audit log of additions, manual consumption, stock adjustments, and meal-wise deductions. Showing{' '}
            <strong>{transactions.length}</strong> record{transactions.length === 1 ? '' : 's'}.
          </p>
        </div>
        {hasActiveFilters && (
          <button type="button" className="inv-btn inv-btn-secondary" onClick={resetFilters}>
            <FontAwesomeIcon icon={faRotateLeft} />
            Reset Filters
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="inv-filter-bar history">
        <div className="inv-search-wrap">
          <FontAwesomeIcon icon={faMagnifyingGlass} />
          <input
            type="text"
            className="inv-input"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search ingredient, TXN ID, meal, or notes..."
            aria-label="Search transaction history"
          />
        </div>

        <select
          className="inv-select"
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
          aria-label="Filter by transaction type"
        >
          {TYPE_FILTERS.map(opt => (
            <option key={opt.key} value={opt.key}>{opt.label}</option>
          ))}
        </select>

        <input
          type="date"
          className="inv-input"
          value={startDate}
          onChange={e => setStartDate(e.target.value)}
          aria-label="Start date"
          title="Filter from date"
        />

        <input
          type="date"
          className="inv-input"
          value={endDate}
          onChange={e => setEndDate(e.target.value)}
          aria-label="End date"
          title="Filter to date"
        />
      </div>

      {transactions.length === 0 ? (
        <div className="inv-empty">
          <span className="inv-empty-icon">
            <FontAwesomeIcon icon={faClockRotateLeft} />
          </span>
          <h4>No transaction records found</h4>
          <p>
            {hasActiveFilters
              ? 'No transactions match the selected filters or date range.'
              : 'Stock additions, manual consumption, adjustments, and meal-wise deductions will be logged here.'}
          </p>
        </div>
      ) : (
        <div className="inv-table-wrap">
          <table className="inv-table">
            <thead>
              <tr>
                <th>Transaction ID</th>
                <th>Ingredient</th>
                <th>Type</th>
                <th>Quantity</th>
                <th>Previous → Updated</th>
                <th>Date &amp; Time</th>
                <th>Associated Meal</th>
                <th>Reason / Notes</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map(tx => (
                <tr key={tx.id}>
                  <td>
                    <strong>{tx.id}</strong>
                  </td>
                  <td>
                    <strong>{tx.ingredientName}</strong>
                    {tx.ingredientDeleted && (
                      <span className="inv-subtext">(Removed from active list)</span>
                    )}
                  </td>
                  <td>
                    <span className={`inv-badge ${getTypeBadgeClass(tx.type)}`}>
                      {tx.type}
                    </span>
                  </td>
                  <td>
                    <span className={tx.delta >= 0 ? 'inv-delta-pos' : 'inv-delta-neg'}>
                      {tx.delta >= 0 ? `+${formatNumber(tx.delta)}` : formatNumber(tx.delta)}{' '}
                      {tx.unit}
                    </span>
                  </td>
                  <td>
                    {formatNumber(tx.previousStock)} →{' '}
                    <strong>
                      {formatNumber(tx.updatedStock)} {tx.unit}
                    </strong>
                  </td>
                  <td>
                    <strong>{tx.date}</strong>
                    <span className="inv-subtext">
                      {new Date(tx.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </td>
                  <td>
                    {tx.mealType ? (
                      <span className="inv-badge inv-badge-meal">
                        {tx.mealType} · {tx.mealDate}
                      </span>
                    ) : (
                      'Manual'
                    )}
                  </td>
                  <td>
                    <strong>{tx.reason || '—'}</strong>
                    {tx.notes && <span className="inv-subtext">{tx.notes}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

import { useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faXmark,
  faCheck,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons'
import {
  TRANSACTION_TYPES,
  addStockTransaction,
  formatNumber,
  roundQty,
  toLocalDateStr,
} from '../../utils/inventoryStorage'
import { useToast } from '../../context/ToastContext'

const REASON_PRESETS = {
  'Stock Added': ['Fresh purchase delivery', 'Supplier restock', 'Emergency market buy'],
  'Stock Consumed': ['Kitchen preparation', 'Spoilage / damaged stock', 'Staff meal prep'],
  'Stock Adjustment': ['Physical stock audit correction', 'Scale discrepancy fix', 'Opening count reconciliation'],
}

export default function StockTransactionModal({
  ingredients = [],
  defaultIngredientId = '',
  defaultType = 'Stock Added',
  onClose,
  onSaved,
}) {
  const { addToast } = useToast()

  const [ingredientId, setIngredientId] = useState(
    defaultIngredientId || (ingredients[0]?.id ?? '')
  )
  const [type, setType] = useState(
    TRANSACTION_TYPES.includes(defaultType) ? defaultType : 'Stock Added'
  )
  const [adjustmentMode, setAdjustmentMode] = useState('increase')
  const [quantity, setQuantity] = useState('')
  const [date, setDate] = useState(() => toLocalDateStr(new Date()))
  const [reason, setReason] = useState(REASON_PRESETS[defaultType]?.[0] || '')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const selectedIngredient = useMemo(
    () => ingredients.find(i => i.id === ingredientId) || null,
    [ingredients, ingredientId]
  )

  const preview = useMemo(() => {
    if (!selectedIngredient) return null
    const current = roundQty(selectedIngredient.availableQuantity)
    if (quantity === '') return { current, next: current, valid: true }
    const num = Number(quantity)
    if (!Number.isFinite(num)) return { current, next: current, valid: false }

    let next = current
    if (type === 'Stock Added') {
      next = roundQty(current + num)
    } else if (type === 'Stock Consumed') {
      next = roundQty(current - num)
    } else if (type === 'Stock Adjustment') {
      if (adjustmentMode === 'set') next = roundQty(num)
      else if (adjustmentMode === 'decrease') next = roundQty(current - num)
      else next = roundQty(current + num)
    }

    return {
      current,
      next,
      valid: next >= 0,
    }
  }, [selectedIngredient, quantity, type, adjustmentMode])

  const handleTypeChange = (nextType) => {
    setType(nextType)
    setError('')
    setReason(REASON_PRESETS[nextType]?.[0] || '')
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)

    const result = addStockTransaction({
      ingredientId,
      type,
      quantity: Number(quantity),
      adjustmentMode,
      date,
      reason,
      notes,
    })

    setSubmitting(false)

    if (!result.success) {
      setError(result.error)
      addToast({ message: result.error, type: 'error' })
      return
    }

    addToast({
      message: `${type}: ${result.transaction.ingredientName} updated to ${formatNumber(result.transaction.updatedStock)} ${result.transaction.unit}.`,
      type: 'success',
    })
    onSaved?.(result)
    onClose()
  }

  return (
    <div className="inv-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="tx-modal-title">
      <div className="inv-modal">
        <div className="inv-modal-header">
          <h3 id="tx-modal-title">Record Stock Transaction</h3>
          <button type="button" className="inv-modal-close" onClick={onClose} aria-label="Close modal">
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="inv-modal-body">
          {error && (
            <div className="inv-error-banner" role="alert">
              <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          {ingredients.length === 0 ? (
            <div className="inv-empty">
              <h4>No active ingredients</h4>
              <p>Add an ingredient first before recording manual stock transactions.</p>
            </div>
          ) : (
            <>
              <div className="inv-form-grid">
                <div className="inv-field full">
                  <label htmlFor="tx-ingredient">Ingredient *</label>
                  <select
                    id="tx-ingredient"
                    className="inv-select"
                    value={ingredientId}
                    onChange={e => {
                      setIngredientId(e.target.value)
                      setError('')
                    }}
                    required
                  >
                    {ingredients.map(item => (
                      <option key={item.id} value={item.id}>
                        {item.name} — Available: {formatNumber(item.availableQuantity)} {item.unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="inv-field">
                  <label htmlFor="tx-type">Transaction Type *</label>
                  <select
                    id="tx-type"
                    className="inv-select"
                    value={type}
                    onChange={e => handleTypeChange(e.target.value)}
                  >
                    {TRANSACTION_TYPES.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div className="inv-field">
                  <label htmlFor="tx-date">Transaction Date *</label>
                  <input
                    id="tx-date"
                    type="date"
                    className="inv-input"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    required
                  />
                </div>

                {type === 'Stock Adjustment' && (
                  <div className="inv-field">
                    <label htmlFor="tx-adj-mode">Adjustment Method *</label>
                    <select
                      id="tx-adj-mode"
                      className="inv-select"
                      value={adjustmentMode}
                      onChange={e => {
                        setAdjustmentMode(e.target.value)
                        setError('')
                      }}
                    >
                      <option value="increase">Increase Stock (+)</option>
                      <option value="decrease">Decrease Stock (-)</option>
                      <option value="set">Set Exact Stock Level</option>
                    </select>
                  </div>
                )}

                <div className={`inv-field${type === 'Stock Adjustment' ? '' : ' full'}`}>
                  <label htmlFor="tx-qty">
                    {type === 'Stock Adjustment' && adjustmentMode === 'set'
                      ? `New Stock Quantity (${selectedIngredient?.unit || ''}) *`
                      : `Quantity (${selectedIngredient?.unit || ''}) *`}
                  </label>
                  <input
                    id="tx-qty"
                    type="number"
                    min={type === 'Stock Adjustment' && adjustmentMode === 'set' ? '0' : '0.001'}
                    step="any"
                    className="inv-input"
                    value={quantity}
                    onChange={e => {
                      setQuantity(e.target.value)
                      setError('')
                    }}
                    placeholder="Enter quantity"
                    required
                  />
                </div>

                <div className="inv-field full">
                  <label htmlFor="tx-reason">Reason / Description *</label>
                  <input
                    id="tx-reason"
                    className="inv-input"
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    placeholder="e.g., Weekly vendor delivery, Kitchen consumption, Stock audit"
                    required
                  />
                </div>

                <div className="inv-field full">
                  <label htmlFor="tx-notes">Optional Notes</label>
                  <textarea
                    id="tx-notes"
                    rows={2}
                    className="inv-textarea"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="Invoice reference, batch notes, or discrepancy details..."
                  />
                </div>
              </div>

              {selectedIngredient && preview && (
                <div className="inv-preview-box">
                  <span>
                    Previous stock: <strong>{formatNumber(preview.current)} {selectedIngredient.unit}</strong>
                  </span>
                  <span>
                    Updated stock:{' '}
                    <strong style={{ color: preview.valid ? 'var(--accent)' : '#dc2626' }}>
                      {formatNumber(preview.next)} {selectedIngredient.unit}
                    </strong>
                  </span>
                </div>
              )}
            </>
          )}

          <div className="inv-modal-footer">
            <button type="button" className="inv-btn inv-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            {ingredients.length > 0 && (
              <button type="submit" className="inv-btn inv-btn-primary" disabled={submitting}>
                <FontAwesomeIcon icon={faCheck} />
                {submitting ? 'Recording...' : 'Confirm Transaction'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}

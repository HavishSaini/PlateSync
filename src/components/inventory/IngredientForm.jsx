import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faXmark,
  faFloppyDisk,
  faTriangleExclamation,
  faPlus,
} from '@fortawesome/free-solid-svg-icons'
import {
  INVENTORY_CATEGORIES,
  MEASUREMENT_UNITS,
  addIngredient,
  updateIngredient,
  formatNumber,
} from '../../utils/inventoryStorage'
import { useToast } from '../../context/ToastContext'

export default function IngredientForm({ ingredient = null, onClose, onSaved }) {
  const isEdit = Boolean(ingredient)
  const { addToast } = useToast()

  const [name, setName] = useState(ingredient?.name || '')
  const [category, setCategory] = useState(ingredient?.category || 'Vegetables')
  const [unit, setUnit] = useState(ingredient?.unit || 'kg')
  const [availableQuantity, setAvailableQuantity] = useState(
    ingredient ? String(ingredient.availableQuantity) : ''
  )
  const [minThreshold, setMinThreshold] = useState(
    ingredient ? String(ingredient.minThreshold) : ''
  )
  const [unitCost, setUnitCost] = useState(
    ingredient ? String(ingredient.unitCost) : ''
  )
  const [expiryDate, setExpiryDate] = useState(ingredient?.expiryDate || '')
  const [supplier, setSupplier] = useState(ingredient?.supplier || '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSubmit = (e) => {
    e.preventDefault()
    if (saving) return
    setError('')

    const parsedMin = minThreshold === '' ? NaN : Number(minThreshold)
    const parsedCost = unitCost === '' ? NaN : Number(unitCost)
    const parsedQty = availableQuantity === '' ? NaN : Number(availableQuantity)

    if (!name.trim()) {
      setError('Ingredient name is required.')
      return
    }
    if (!isEdit && (!Number.isFinite(parsedQty) || parsedQty < 0)) {
      setError('Initial available quantity must be 0 or greater.')
      return
    }
    if (!Number.isFinite(parsedMin) || parsedMin < 0) {
      setError('Minimum stock threshold must be 0 or greater.')
      return
    }
    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      setError('Unit purchase cost must be 0 or greater.')
      return
    }

    setSaving(true)
    const result = isEdit
      ? updateIngredient(ingredient.id, {
          name,
          category,
          unit,
          minThreshold: parsedMin,
          unitCost: parsedCost,
          expiryDate,
          supplier,
        })
      : addIngredient({
          name,
          category,
          unit,
          availableQuantity: parsedQty,
          minThreshold: parsedMin,
          unitCost: parsedCost,
          expiryDate,
          supplier,
        })

    setSaving(false)

    if (!result.success) {
      setError(result.error)
      addToast({ message: result.error, type: 'error' })
      return
    }

    addToast({
      message: isEdit
        ? `Updated "${result.item.name}" successfully.`
        : `Added "${result.item.name}" to inventory.`,
      type: 'success',
    })
    onSaved?.(result.item)
    onClose()
  }

  return (
    <div className="inv-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ing-form-title">
      <div className="inv-modal">
        <div className="inv-modal-header">
          <h3 id="ing-form-title">
            {isEdit ? `Edit Ingredient — ${ingredient.name}` : 'Add New Ingredient'}
          </h3>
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

          <div className="inv-form-grid">
            <div className="inv-field full">
              <label htmlFor="ing-name">Ingredient Name *</label>
              <input
                id="ing-name"
                className="inv-input"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g., Basmati Rice, Paneer, Tomatoes"
                required
              />
            </div>

            <div className="inv-field">
              <label htmlFor="ing-category">Category *</label>
              <select
                id="ing-category"
                className="inv-select"
                value={category}
                onChange={e => setCategory(e.target.value)}
              >
                {INVENTORY_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div className="inv-field">
              <label htmlFor="ing-unit">Measurement Unit *</label>
              <select
                id="ing-unit"
                className="inv-select"
                value={unit}
                onChange={e => setUnit(e.target.value)}
              >
                {MEASUREMENT_UNITS.map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>

            {isEdit ? (
              <div className="inv-field">
                <label>Current Stock</label>
                <input
                  className="inv-input"
                  value={`${formatNumber(ingredient.availableQuantity)} ${unit}`}
                  disabled
                />
                <span className="inv-field-hint">
                  Use Stock Transactions to adjust stock quantities with audit tracking.
                </span>
              </div>
            ) : (
              <div className="inv-field">
                <label htmlFor="ing-qty">Initial Available Quantity *</label>
                <input
                  id="ing-qty"
                  type="number"
                  min="0"
                  step="any"
                  className="inv-input"
                  value={availableQuantity}
                  onChange={e => setAvailableQuantity(e.target.value)}
                  placeholder="e.g., 50"
                  required
                />
              </div>
            )}

            <div className="inv-field">
              <label htmlFor="ing-threshold">Minimum Stock Threshold ({unit}) *</label>
              <input
                id="ing-threshold"
                type="number"
                min="0"
                step="any"
                className="inv-input"
                value={minThreshold}
                onChange={e => setMinThreshold(e.target.value)}
                placeholder="e.g., 15"
                required
              />
            </div>

            <div className="inv-field">
              <label htmlFor="ing-cost">Unit Purchase Cost (₹ per {unit}) *</label>
              <input
                id="ing-cost"
                type="number"
                min="0"
                step="any"
                className="inv-input"
                value={unitCost}
                onChange={e => setUnitCost(e.target.value)}
                placeholder="e.g., 85"
                required
              />
            </div>

            <div className="inv-field">
              <label htmlFor="ing-expiry">Expiry Date (Optional)</label>
              <input
                id="ing-expiry"
                type="date"
                className="inv-input"
                value={expiryDate}
                onChange={e => setExpiryDate(e.target.value)}
              />
            </div>

            <div className="inv-field full">
              <label htmlFor="ing-supplier">Supplier Name (Optional)</label>
              <input
                id="ing-supplier"
                className="inv-input"
                value={supplier}
                onChange={e => setSupplier(e.target.value)}
                placeholder="e.g., Verka Dairy Supply, Kisan Mandi Fresh"
              />
            </div>
          </div>

          <div className="inv-modal-footer">
            <button type="button" className="inv-btn inv-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="inv-btn inv-btn-primary" disabled={saving}>
              <FontAwesomeIcon icon={isEdit ? faFloppyDisk : faPlus} />
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Ingredient'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faPlus,
  faTrash,
  faCheckDouble,
  faTriangleExclamation,
  faUtensils,
  faClipboardList,
  faCircleInfo,
} from '@fortawesome/free-solid-svg-icons'
import {
  MEAL_OPTIONS,
  formatCurrencyINR,
  formatNumber,
  recordMealConsumption,
  roundCurrency,
  roundQty,
  toLocalDateStr,
} from '../../utils/inventoryStorage'
import { useToast } from '../../context/ToastContext'

function createSubmissionKey() {
  return `mc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

export default function MealConsumption({
  ingredients = [],
  mealConsumptions = [],
  onRecorded,
}) {
  const { addToast } = useToast()
  const [mealType, setMealType] = useState('Lunch')
  const [mealDate, setMealDate] = useState(() => toLocalDateStr(new Date()))
  const [rows, setRows] = useState(() => [
    { rowId: 1, ingredientId: '', quantity: '' },
  ])
  const [notes, setNotes] = useState('')
  const [reviewStep, setReviewStep] = useState(false)
  const [submissionKey, setSubmissionKey] = useState(() => createSubmissionKey())
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const activeById = useMemo(
    () => new Map(ingredients.map(i => [i.id, i])),
    [ingredients]
  )

  const addRow = () => {
    setRows(prev => [
      ...prev,
      { rowId: Date.now() + Math.random(), ingredientId: '', quantity: '' },
    ])
    setReviewStep(false)
    setError('')
  }

  const removeRow = (rowId) => {
    setRows(prev => (prev.length > 1 ? prev.filter(r => r.rowId !== rowId) : prev))
    setReviewStep(false)
    setError('')
  }

  const updateRow = (rowId, patch) => {
    setRows(prev => prev.map(r => (r.rowId === rowId ? { ...r, ...patch } : r)))
    setReviewStep(false)
    setError('')
  }

  // Live per-ingredient aggregated check (handles duplicate rows cleanly)
  const summary = useMemo(() => {
    const totalsById = new Map()
    const rowDetails = rows.map(row => {
      const ing = activeById.get(row.ingredientId) || null
      const qty = Number(row.quantity)
      const validQty = row.quantity !== '' && Number.isFinite(qty) && qty > 0
      if (ing && validQty) {
        totalsById.set(ing.id, roundQty((totalsById.get(ing.id) || 0) + qty))
      }
      return { ...row, ing, qty, validQty }
    })

    const issues = []
    const itemSummaries = []
    let totalCost = 0

    rowDetails.forEach((rd, index) => {
      if (!rd.ing) {
        issues.push(`Row ${index + 1}: Select an ingredient.`)
        return
      }
      if (!rd.validQty) {
        issues.push(`${rd.ing.name}: Enter a valid quantity greater than 0.`)
        return
      }
      const totalForIng = totalsById.get(rd.ing.id) || 0
      if (totalForIng > rd.ing.availableQuantity) {
        issues.push(
          `${rd.ing.name}: Requested ${formatNumber(totalForIng)} ${rd.ing.unit}, available ${formatNumber(rd.ing.availableQuantity)} ${rd.ing.unit}.`
        )
      }
    })

    // Build deduplicated summary list
    for (const [id, totalQty] of totalsById.entries()) {
      const ing = activeById.get(id)
      if (!ing) continue
      const remaining = roundQty(ing.availableQuantity - totalQty)
      const cost = roundCurrency(totalQty * ing.unitCost)
      totalCost = roundCurrency(totalCost + cost)
      itemSummaries.push({
        ingredient: ing,
        requestedQty: totalQty,
        remainingQty: remaining,
        sufficient: totalQty <= ing.availableQuantity,
        cost,
      })
    }

    const canReview =
      rows.length > 0 &&
      itemSummaries.length > 0 &&
      issues.length === 0

    return {
      totalsById,
      rowDetails,
      itemSummaries,
      totalCost,
      issues,
      canReview,
    }
  }, [rows, activeById])

  const handleReviewClick = (e) => {
    e.preventDefault()
    setError('')
    if (!summary.canReview) {
      const msg = summary.issues[0] || 'Please select valid ingredients and quantities.'
      setError(msg)
      addToast({ message: msg, type: 'error' })
      return
    }
    setReviewStep(true)
  }

  const handleConfirmDeduction = () => {
    if (submitting) return
    setError('')
    setSubmitting(true)

    const payloadItems = rows.map(r => ({
      ingredientId: r.ingredientId,
      quantity: Number(r.quantity),
    }))

    const result = recordMealConsumption({
      mealType,
      mealDate,
      items: payloadItems,
      notes,
      submissionKey,
    })

    setSubmitting(false)

    if (!result.success) {
      setError(result.error)
      addToast({ message: result.error, type: 'error' })
      setReviewStep(false)
      return
    }

    addToast({
      message: `Recorded ${mealType} consumption for ${mealDate} (${result.batch.items.length} ingredient${result.batch.items.length > 1 ? 's' : ''} deducted).`,
      type: 'success',
    })

    // Reset builder & rotate submissionKey for next independent entry
    setRows([{ rowId: Date.now(), ingredientId: '', quantity: '' }])
    setNotes('')
    setReviewStep(false)
    setSubmissionKey(createSubmissionKey())
    onRecorded?.(result)
  }

  return (
    <div className="inv-section">
      {/* Meal Consumption Builder Card */}
      <div className="inv-card">
        <div className="inv-card-header">
          <div>
            <h3>Optional Meal-Wise Ingredient Consumption</h3>
            <p>
              Deduct bulk ingredient usage for a specific meal session. Stock is only updated after your explicit confirmation and validated atomically.
            </p>
          </div>
          <span className="inv-badge inv-badge-meal">
            <FontAwesomeIcon icon={faUtensils} />
            Atomic Stock Deduction
          </span>
        </div>

        <div className="notice" style={{ marginTop: 0, marginBottom: 16 }}>
          <FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />
          Student meal bookings and attendance check-ins do <strong>not</strong> deduct inventory automatically. Only quantities confirmed here affect stock levels.
        </div>

        {ingredients.length === 0 ? (
          <div className="inv-empty">
            <h4>No active ingredients available</h4>
            <p>Add ingredients first in the Ingredients tab before recording meal-wise consumption.</p>
          </div>
        ) : (
          <form onSubmit={handleReviewClick} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {error && (
              <div className="inv-error-banner" role="alert">
                <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginTop: 2 }} />
                <span>{error}</span>
              </div>
            )}

            <div className="inv-form-grid">
              <div className="inv-field">
                <label htmlFor="mc-meal">Meal Session *</label>
                <select
                  id="mc-meal"
                  className="inv-select"
                  value={mealType}
                  onChange={e => {
                    setMealType(e.target.value)
                    setReviewStep(false)
                  }}
                >
                  {MEAL_OPTIONS.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div className="inv-field">
                <label htmlFor="mc-date">Meal Date *</label>
                <input
                  id="mc-date"
                  type="date"
                  className="inv-input"
                  value={mealDate}
                  onChange={e => {
                    setMealDate(e.target.value)
                    setReviewStep(false)
                  }}
                  required
                />
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                  Ingredients Consumed *
                </label>
                <button type="button" className="inv-btn inv-btn-secondary" onClick={addRow}>
                  <FontAwesomeIcon icon={faPlus} />
                  Add Ingredient Row
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {summary.rowDetails.map(rd => {
                  const totalReq = rd.ing ? (summary.totalsById.get(rd.ing.id) || 0) : 0
                  const insufficient = Boolean(rd.ing && rd.validQty && totalReq > rd.ing.availableQuantity)

                  return (
                    <div key={rd.rowId} className={`inv-meal-row${insufficient ? ' invalid' : ''}`}>
                      <select
                        className="inv-select"
                        value={rd.ingredientId}
                        onChange={e => updateRow(rd.rowId, { ingredientId: e.target.value })}
                        aria-label="Select ingredient"
                      >
                        <option value="">Select ingredient...</option>
                        {ingredients.map(item => (
                          <option key={item.id} value={item.id}>
                            {item.name} ({formatNumber(item.availableQuantity)} {item.unit})
                          </option>
                        ))}
                      </select>

                      <input
                        type="number"
                        min="0.001"
                        step="any"
                        className="inv-input"
                        value={rd.quantity}
                        onChange={e => updateRow(rd.rowId, { quantity: e.target.value })}
                        placeholder={rd.ing ? `Qty (${rd.ing.unit})` : 'Quantity'}
                        aria-label="Consumed quantity"
                      />

                      <div className={`inv-meal-stock-meta${insufficient ? ' insufficient' : ''}`}>
                        {rd.ing ? (
                          insufficient ? (
                            <span>
                              Insufficient! Avail: {formatNumber(rd.ing.availableQuantity)} {rd.ing.unit}
                            </span>
                          ) : (
                            <span>
                              Avail: {formatNumber(rd.ing.availableQuantity)} {rd.ing.unit}
                            </span>
                          )
                        ) : (
                          <span>Choose an ingredient</span>
                        )}
                      </div>

                      <button
                        type="button"
                        className="inv-icon-btn danger"
                        onClick={() => removeRow(rd.rowId)}
                        disabled={rows.length === 1}
                        title="Remove row"
                        aria-label="Remove ingredient row"
                      >
                        <FontAwesomeIcon icon={faTrash} />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="inv-field">
              <label htmlFor="mc-notes">Optional Notes</label>
              <input
                id="mc-notes"
                className="inv-input"
                value={notes}
                onChange={e => {
                  setNotes(e.target.value)
                  setReviewStep(false)
                }}
                placeholder="e.g., Extra dal prepared for weekend hostellers"
              />
            </div>

            {/* Review Summary */}
            {reviewStep && summary.canReview ? (
              <div className="inv-card" style={{ background: 'var(--ham-bg)', padding: 16 }}>
                <div className="inv-card-header" style={{ marginBottom: 12 }}>
                  <div>
                    <h3 style={{ fontSize: 16 }}>Review Consumption Summary</h3>
                    <p>
                      Meal: <strong>{mealType}</strong> · Date: <strong>{mealDate}</strong> · Estimated Cost:{' '}
                      <strong>{formatCurrencyINR(summary.totalCost)}</strong>
                    </p>
                  </div>
                </div>

                <div className="inv-compact-list" style={{ marginBottom: 14 }}>
                  {summary.itemSummaries.map(entry => (
                    <div key={entry.ingredient.id} className="inv-compact-row" style={{ background: 'var(--bg-card)' }}>
                      <div className="inv-compact-row-main">
                        <strong>{entry.ingredient.name}</strong>
                        <span>
                          {formatNumber(entry.ingredient.availableQuantity)} {entry.ingredient.unit} →{' '}
                          <strong>{formatNumber(entry.remainingQty)} {entry.ingredient.unit}</strong>
                        </span>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span className="inv-delta-neg">
                          -{formatNumber(entry.requestedQty)} {entry.ingredient.unit}
                        </span>
                        <span className="inv-subtext">{formatCurrencyINR(entry.cost)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="inv-btn inv-btn-secondary"
                    onClick={() => setReviewStep(false)}
                  >
                    Edit Items
                  </button>
                  <button
                    type="button"
                    className="inv-btn inv-btn-primary"
                    onClick={handleConfirmDeduction}
                    disabled={submitting}
                  >
                    <FontAwesomeIcon icon={faCheckDouble} />
                    {submitting ? 'Confirming...' : 'Confirm & Deduct Stock'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="inv-btn inv-btn-primary">
                  <FontAwesomeIcon icon={faClipboardList} />
                  Review Consumption Summary
                </button>
              </div>
            )}
          </form>
        )}
      </div>

      {/* Previously Recorded Meal Consumptions */}
      <div className="inv-card">
        <div className="inv-card-header">
          <div>
            <h3>Recorded Meal-Wise Consumption</h3>
            <p>Review confirmed meal ingredient deductions and their total estimated ingredient cost.</p>
          </div>
        </div>

        {mealConsumptions.length === 0 ? (
          <div className="inv-empty">
            <h4>No meal consumption batches recorded yet</h4>
            <p>Confirmed meal-wise deductions will appear here for auditing and review.</p>
          </div>
        ) : (
          <div className="inv-table-wrap">
            <table className="inv-table">
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>Meal &amp; Date</th>
                  <th>Ingredients Deducted</th>
                  <th>Est. Cost</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {mealConsumptions.map(batch => (
                  <tr key={batch.id}>
                    <td>
                      <strong>{batch.id}</strong>
                      <span className="inv-subtext">
                        {new Date(batch.createdAt).toLocaleString()}
                      </span>
                    </td>
                    <td>
                      <span className="inv-badge inv-badge-meal">{batch.mealType}</span>
                      <span className="inv-subtext">{batch.mealDate}</span>
                    </td>
                    <td>
                      {batch.items.map(it => (
                        <div key={it.ingredientId} style={{ fontSize: 12.5, marginBottom: 2 }}>
                          <strong>{it.ingredientName}</strong>: {formatNumber(it.quantity)} {it.unit}
                        </div>
                      ))}
                    </td>
                    <td>
                      <strong>{formatCurrencyINR(batch.totalEstimatedCost)}</strong>
                    </td>
                    <td>{batch.notes || '—'}</td>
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

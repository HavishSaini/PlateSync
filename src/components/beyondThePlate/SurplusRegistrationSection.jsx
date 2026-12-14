import { useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faPlus,
  faTrash,
  faCheck,
  faTriangleExclamation,
  faCircleInfo,
  faShieldHalved,
  faBan,
} from '@fortawesome/free-solid-svg-icons'
import { MEAL_TYPES, getDailySessions } from '../../utils/analyticsStorage'
import { getMealMenu } from '../../utils/menuStorage'
import {
  DIETARY_CLASSIFICATIONS,
  markSurplusDiscarded,
  registerSurplusBatch,
  roundKg,
  toLocalDateStr,
  updateSafetyAssessment,
} from '../../utils/donationStorage'
import { useToast } from '../../context/ToastContext'

function createKey() {
  return `sur_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function defaultDeadlineForDate(dateStr) {
  return `${dateStr}T22:00`
}

function getStatusBadgeClass(status) {
  if (status === 'Approved for Donation') return ''
  if (status === 'Pending Assessment') return 'pending'
  if (status === 'Expired' || status === 'Unsuitable for Donation') return 'danger'
  return 'neutral'
}

export default function SurplusRegistrationSection({ user, batches = [], onChanged }) {
  const { addToast } = useToast()
  const todayStr = toLocalDateStr(new Date())

  const [mealDate, setMealDate] = useState(todayStr)
  const [mealId, setMealId] = useState('lunch')
  const [mealSessionId, setMealSessionId] = useState('')
  const [menuSnapshot, setMenuSnapshot] = useState(() => getMealMenu('lunch', todayStr))
  const [items, setItems] = useState([
    { rowId: 1, name: '', quantityKg: '', dietaryType: 'Vegetarian', allergens: '' },
  ])
  const [preparationTime, setPreparationTime] = useState('11:00')
  const [assessmentTime, setAssessmentTime] = useState('14:45')
  const [safeUseDeadline, setSafeUseDeadline] = useState(() => defaultDeadlineForDate(todayStr))
  const [storageConditions, setStorageConditions] = useState('Hot-held in covered stainless steel chafing pans (> 63°C)')
  const [packagingInfo, setPackagingInfo] = useState('Food-grade sealed stainless / insulated containers')
  const [dietaryClassification, setDietaryClassification] = useState('Vegetarian')
  const [allergens, setAllergens] = useState('')
  const [notes, setNotes] = useState('')
  const [staffRef, setStaffRef] = useState(
    user?.staffId ? `${user.fullName || 'Admin'} (${user.staffId})` : user?.fullName || 'Mess Admin'
  )

  // Mandatory Safety Assessment state
  const [notServedToConsumers, setNotServedToConsumers] = useState(false)
  const [storageAndHandlingOk, setStorageAndHandlingOk] = useState(false)
  const [packagingSuitability, setPackagingSuitability] = useState(false)
  const [holdingTime, setHoldingTime] = useState('2 hours')
  const [temperatureRecord, setTemperatureRecord] = useState('65°C')
  const [decision, setDecision] = useState('pending')
  const [safetyNotes, setSafetyNotes] = useState('')

  const [submissionKey, setSubmissionKey] = useState(() => createKey())
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const availableSessions = useMemo(() => {
    return getDailySessions(false).filter(
      s => s.date === mealDate && s.mealId === mealId
    )
  }, [mealDate, mealId])

  const totalKg = useMemo(
    () => roundKg(items.reduce((sum, it) => sum + (Number(it.quantityKg) > 0 ? Number(it.quantityKg) : 0), 0)),
    [items]
  )

  const handleMealOrDateChange = (nextDate, nextMeal) => {
    setMealDate(nextDate)
    setMealId(nextMeal)
    setMenuSnapshot(getMealMenu(nextMeal, nextDate))
    setSafeUseDeadline(defaultDeadlineForDate(nextDate))
    setMealSessionId('')
  }

  const addItemRow = () => {
    setItems(prev => [
      ...prev,
      { rowId: Date.now() + Math.random(), name: '', quantityKg: '', dietaryType: dietaryClassification, allergens: '' },
    ])
  }

  const removeItemRow = (rowId) => {
    setItems(prev => (prev.length > 1 ? prev.filter(r => r.rowId !== rowId) : prev))
  }

  const updateItemRow = (rowId, patch) => {
    setItems(prev => prev.map(r => (r.rowId === rowId ? { ...r, ...patch } : r)))
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)

    const res = registerSurplusBatch({
      mealDate,
      mealId,
      mealSessionId: mealSessionId || null,
      menuSnapshot,
      items: items.map(it => ({
        name: it.name,
        quantityKg: Number(it.quantityKg),
        dietaryType: it.dietaryType,
        allergens: it.allergens,
      })),
      preparationTime,
      assessmentTime,
      safeUseDeadline,
      storageConditions,
      packagingInfo,
      dietaryClassification,
      allergens,
      notes,
      staffRef,
      safetyAssessment: {
        notServedToConsumers,
        storageAndHandlingOk,
        packagingSuitability,
        holdingTime,
        temperatureRecord,
        decision,
        assessorRef: staffRef,
        notes: safetyNotes,
      },
      submissionKey,
    })

    setSubmitting(false)

    if (!res.success) {
      setError(res.error)
      addToast({ message: res.error, type: 'error' })
      return
    }

    addToast({
      message: `Registered surplus batch ${res.batch.id} (${res.batch.totalQuantityKg} kg · ${res.batch.computedStatus}).`,
      type: 'success',
    })

    setItems([{ rowId: Date.now(), name: '', quantityKg: '', dietaryType: dietaryClassification, allergens: '' }])
    setNotes('')
    setSafetyNotes('')
    setNotServedToConsumers(false)
    setStorageAndHandlingOk(false)
    setPackagingSuitability(false)
    setDecision('pending')
    setSubmissionKey(createKey())
    onChanged?.()
  }

  const handleQuickAssess = (batchId, nextDecision) => {
    const res = updateSafetyAssessment(batchId, {
      decision: nextDecision,
      notServedToConsumers: nextDecision === 'approved',
      storageAndHandlingOk: nextDecision === 'approved',
      packagingSuitability: nextDecision === 'approved',
      assessorRef: staffRef,
    })
    if (!res.success) {
      addToast({ message: res.error, type: 'error' })
      return
    }
    addToast({
      message: `Updated batch ${batchId} safety decision to ${nextDecision}.`,
      type: 'success',
    })
    onChanged?.()
  }

  const handleDiscard = (batchId) => {
    const res = markSurplusDiscarded(batchId, 'Discarded by admin (expired/unsuitable)')
    if (!res.success) {
      addToast({ message: res.error, type: 'error' })
      return
    }
    addToast({ message: `Marked remaining stock in ${batchId} as discarded.`, type: 'info' })
    onChanged?.()
  }

  return (
    <div className="btp-admin-workspace">
      {/* Register Surplus Form */}
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="notice" style={{ marginTop: 0 }}>
          <FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />
          Enter measured unserved surplus food explicitly after meal service. Plate waste or previously served food is strictly prohibited from donation workflows.
        </div>

        {error && (
          <div className="btp-error-banner" role="alert">
            <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <div className="btp-form-grid">
          <div className="btp-field">
            <label htmlFor="sur-date">Meal Date *</label>
            <input
              id="sur-date"
              type="date"
              className="btp-input"
              value={mealDate}
              onChange={e => handleMealOrDateChange(e.target.value, mealId)}
              required
            />
          </div>

          <div className="btp-field">
            <label htmlFor="sur-meal">Meal Type *</label>
            <select
              id="sur-meal"
              className="btp-select"
              value={mealId}
              onChange={e => handleMealOrDateChange(mealDate, e.target.value)}
            >
              {MEAL_TYPES.map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>

          <div className="btp-field">
            <label htmlFor="sur-session">Associated Meal Session (Optional)</label>
            <select
              id="sur-session"
              className="btp-select"
              value={mealSessionId}
              onChange={e => setMealSessionId(e.target.value)}
            >
              <option value="">None / Manual Entry</option>
              {availableSessions.map(s => (
                <option key={s.id} value={s.id}>
                  {s.id} ({s.actualAttendance} attended)
                </option>
              ))}
            </select>
          </div>

          <div className="btp-field full">
            <label htmlFor="sur-menu">Served Menu Snapshot</label>
            <input
              id="sur-menu"
              className="btp-input"
              value={menuSnapshot}
              onChange={e => setMenuSnapshot(e.target.value)}
              placeholder="Served dishes for this meal"
            />
          </div>
        </div>

        {/* Multi-Item Builder */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <label style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>
              Surplus Food Items * — Total Measured: <strong style={{ color: 'var(--accent)' }}>{totalKg} kg</strong>
            </label>
            <button type="button" className="btp-btn btp-btn-secondary" onClick={addItemRow}>
              <FontAwesomeIcon icon={faPlus} />
              Add Food Item
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {items.map(it => (
              <div key={it.rowId} className="btp-item-row">
                <input
                  className="btp-input"
                  value={it.name}
                  onChange={e => updateItemRow(it.rowId, { name: e.target.value })}
                  placeholder="Food item name (e.g., Dal Tadka)"
                  aria-label="Food item name"
                  required
                />
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  className="btp-input"
                  value={it.quantityKg}
                  onChange={e => updateItemRow(it.rowId, { quantityKg: e.target.value })}
                  placeholder="Qty (kg)"
                  aria-label="Quantity in kg"
                  required
                />
                <select
                  className="btp-select"
                  value={it.dietaryType}
                  onChange={e => updateItemRow(it.rowId, { dietaryType: e.target.value })}
                  aria-label="Dietary classification"
                >
                  {DIETARY_CLASSIFICATIONS.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <input
                  className="btp-input"
                  value={it.allergens}
                  onChange={e => updateItemRow(it.rowId, { allergens: e.target.value })}
                  placeholder="Allergens (e.g., Dairy)"
                  aria-label="Item allergens"
                />
                <button
                  type="button"
                  className="btp-btn btp-btn-secondary"
                  onClick={() => removeItemRow(it.rowId)}
                  disabled={items.length === 1}
                  aria-label="Remove item"
                >
                  <FontAwesomeIcon icon={faTrash} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Handling, Timings & Staff Metadata */}
        <div className="btp-form-grid">
          <div className="btp-field">
            <label htmlFor="sur-prep">Preparation Time</label>
            <input
              id="sur-prep"
              type="time"
              className="btp-input"
              value={preparationTime}
              onChange={e => setPreparationTime(e.target.value)}
            />
          </div>

          <div className="btp-field">
            <label htmlFor="sur-assess-time">Assessment Time</label>
            <input
              id="sur-assess-time"
              type="time"
              className="btp-input"
              value={assessmentTime}
              onChange={e => setAssessmentTime(e.target.value)}
            />
          </div>

          <div className="btp-field">
            <label htmlFor="sur-deadline">Staff Safe-Use Deadline *</label>
            <input
              id="sur-deadline"
              type="datetime-local"
              className="btp-input"
              value={safeUseDeadline}
              onChange={e => setSafeUseDeadline(e.target.value)}
              required
            />
          </div>

          <div className="btp-field">
            <label htmlFor="sur-diet">Batch Dietary Classification</label>
            <select
              id="sur-diet"
              className="btp-select"
              value={dietaryClassification}
              onChange={e => setDietaryClassification(e.target.value)}
            >
              {DIETARY_CLASSIFICATIONS.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div className="btp-field">
            <label htmlFor="sur-allergens">Batch Allergens</label>
            <input
              id="sur-allergens"
              className="btp-input"
              value={allergens}
              onChange={e => setAllergens(e.target.value)}
              placeholder="e.g., Dairy, Gluten, None"
            />
          </div>

          <div className="btp-field">
            <label htmlFor="sur-staff">Responsible Staff Reference *</label>
            <input
              id="sur-staff"
              className="btp-input"
              value={staffRef}
              onChange={e => setStaffRef(e.target.value)}
              required
            />
          </div>

          <div className="btp-field span2">
            <label htmlFor="sur-storage">Storage Conditions *</label>
            <input
              id="sur-storage"
              className="btp-input"
              value={storageConditions}
              onChange={e => setStorageConditions(e.target.value)}
              required
            />
          </div>

          <div className="btp-field">
            <label htmlFor="sur-packaging">Packaging Information *</label>
            <input
              id="sur-packaging"
              className="btp-input"
              value={packagingInfo}
              onChange={e => setPackagingInfo(e.target.value)}
              required
            />
          </div>

          <div className="btp-field full">
            <label htmlFor="sur-notes">Additional Notes</label>
            <input
              id="sur-notes"
              className="btp-input"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Optional kitchen batch notes..."
            />
          </div>
        </div>

        {/* Mandatory Food Safety Assessment */}
        <div className="btp-safety-box">
          <h4>
            <FontAwesomeIcon icon={faShieldHalved} style={{ color: 'var(--accent)', marginRight: 7 }} />
            Mandatory Food Safety Assessment
          </h4>

          <label className="btp-check-label">
            <input
              type="checkbox"
              checked={notServedToConsumers}
              onChange={e => setNotServedToConsumers(e.target.checked)}
            />
            <span>
              I confirm this food has <strong>NOT been served to consumers</strong> (strictly unserved kitchen surplus; no plate waste).
            </span>
          </label>

          <label className="btp-check-label">
            <input
              type="checkbox"
              checked={storageAndHandlingOk}
              onChange={e => setStorageAndHandlingOk(e.target.checked)}
            />
            <span>
              Storage, hygiene, and holding conditions meet kitchen safety procedures.
            </span>
          </label>

          <label className="btp-check-label">
            <input
              type="checkbox"
              checked={packagingSuitability}
              onChange={e => setPackagingSuitability(e.target.checked)}
            />
            <span>
              Containers and packaging are clean, sealed, and suitable for safe transport.
            </span>
          </label>

          <div className="btp-form-grid">
            <div className="btp-field">
              <label htmlFor="saf-hold">Holding Time</label>
              <input
                id="saf-hold"
                className="btp-input"
                value={holdingTime}
                onChange={e => setHoldingTime(e.target.value)}
                placeholder="e.g., 2 hours"
              />
            </div>
            <div className="btp-field">
              <label htmlFor="saf-temp">Temperature Record</label>
              <input
                id="saf-temp"
                className="btp-input"
                value={temperatureRecord}
                onChange={e => setTemperatureRecord(e.target.value)}
                placeholder="e.g., 65°C / 4°C"
              />
            </div>
            <div className="btp-field">
              <label htmlFor="saf-decision">Assessment Decision *</label>
              <select
                id="saf-decision"
                className="btp-select"
                value={decision}
                onChange={e => setDecision(e.target.value)}
              >
                <option value="pending">Pending Assessment</option>
                <option value="approved">Approved for Donation</option>
                <option value="unsuitable">Unsuitable for Donation</option>
              </select>
            </div>
            <div className="btp-field full">
              <label htmlFor="saf-notes">Safety Assessment Notes</label>
              <input
                id="saf-notes"
                className="btp-input"
                value={safetyNotes}
                onChange={e => setSafetyNotes(e.target.value)}
                placeholder="Observations from sensory/temperature check..."
              />
            </div>
          </div>

          <span className="btp-subtext">
            PlateSync records staff assessments only and does not independently certify food safety. Real-world deployment must follow applicable food safety regulations, including India&apos;s surplus food recovery guidelines.
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btp-btn btp-btn-primary" disabled={submitting}>
            <FontAwesomeIcon icon={faCheck} />
            {submitting ? 'Registering...' : 'Register Surplus Batch'}
          </button>
        </div>
      </form>

      {/* Registered Surplus Batches Table */}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 18 }}>
        <h4 style={{ margin: '0 0 10px', fontSize: 16, color: 'var(--text-primary)' }}>
          Registered Surplus Batches ({batches.length})
        </h4>

        {batches.length === 0 ? (
          <div className="btp-empty">
            No surplus food batches registered yet. Use the form above to record measured post-service surplus.
          </div>
        ) : (
          <div className="btp-table-wrap">
            <table className="btp-table">
              <thead>
                <tr>
                  <th>Batch ID &amp; Meal</th>
                  <th>Food Items</th>
                  <th>Quantities (kg)</th>
                  <th>Safe-Use Deadline</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {batches.map(b => (
                  <tr key={b.id}>
                    <td>
                      <strong>{b.id}</strong>
                      <span className="btp-subtext" style={{ textTransform: 'capitalize' }}>
                        {b.mealDate} · {b.mealId}
                      </span>
                      <span className="btp-subtext">Staff: {b.staffRef}</span>
                    </td>
                    <td>
                      {b.items.map(it => (
                        <div key={it.itemId} style={{ marginBottom: 2 }}>
                          <strong>{it.name}</strong> ({it.registeredKg} kg · {it.dietaryType})
                        </div>
                      ))}
                    </td>
                    <td>
                      <div>Reg: <strong>{b.registeredKg} kg</strong> · Avail: <strong>{b.availableKg} kg</strong></div>
                      <span className="btp-subtext">
                        Res: {b.reservedKg} · Acc: {b.acceptedKg} · Del: {b.deliveredKg} · Disc: {b.discardedKg}
                      </span>
                    </td>
                    <td>
                      {b.safeUseDeadline ? new Date(b.safeUseDeadline).toLocaleString() : '—'}
                    </td>
                    <td>
                      <span className={`btp-badge ${getStatusBadgeClass(b.computedStatus)}`}>
                        {b.computedStatus}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {b.computedStatus === 'Pending Assessment' && (
                          <>
                            <button
                              type="button"
                              className="btp-btn btp-btn-primary"
                              onClick={() => handleQuickAssess(b.id, 'approved')}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className="btp-btn btp-btn-secondary"
                              onClick={() => handleQuickAssess(b.id, 'unsuitable')}
                            >
                              Unsuitable
                            </button>
                          </>
                        )}
                        {b.availableKg > 0 &&
                          (b.computedStatus === 'Expired' || b.computedStatus === 'Approved for Donation') && (
                            <button
                              type="button"
                              className="btp-btn btp-btn-secondary"
                              onClick={() => handleDiscard(b.id)}
                              title="Move remaining available stock to discarded"
                            >
                              <FontAwesomeIcon icon={faBan} />
                              Discard
                            </button>
                          )}
                      </div>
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

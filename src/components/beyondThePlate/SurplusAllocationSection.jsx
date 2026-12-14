import { useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faWandMagicSparkles,
  faCheckDouble,
  faTriangleExclamation,
  faCircleInfo,
  faPlus,
  faTrash,
  faXmark,
  faClock,
} from '@fortawesome/free-solid-svg-icons'
import {
  VALID_DONATION_TRANSITIONS,
  confirmMultiPartnerAllocation,
  roundKg,
  transitionDonationLifecycle,
} from '../../utils/donationStorage'
import {
  evaluatePartnerRecommendations,
  generateMultiPartnerAllocationSuggestion,
} from '../../utils/donationRecommendation'
import { getCampusLocation } from '../../utils/partnerDiscoveryService'
import { useToast } from '../../context/ToastContext'

function createKey() {
  return `alc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

export default function SurplusAllocationSection({
  user,
  batches = [],
  partners = [],
  activeDonations = [],
  completedDonations = [],
  onChanged,
}) {
  const { addToast } = useToast()

  const approvedBatches = useMemo(
    () => batches.filter(b => b.computedStatus === 'Approved for Donation' && b.availableKg > 0),
    [batches]
  )

  const [selectedBatchId, setSelectedBatchId] = useState(() => approvedBatches[0]?.id || '')
  const effectiveBatchId = approvedBatches.some(b => b.id === selectedBatchId)
    ? selectedBatchId
    : approvedBatches[0]?.id || ''

  const selectedBatch = useMemo(
    () => approvedBatches.find(b => b.id === effectiveBatchId) || null,
    [approvedBatches, effectiveBatchId]
  )

  const campusLocation = useMemo(() => getCampusLocation(), [])

  const { eligible, excluded } = useMemo(
    () =>
      evaluatePartnerRecommendations({
        batch: selectedBatch,
        partners,
        campusLocation,
        completedDonations,
      }),
    [selectedBatch, partners, campusLocation, completedDonations]
  )

  const [draftAllocations, setDraftAllocations] = useState([])
  const [submissionKey, setSubmissionKey] = useState(() => createKey())
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')

  // Active donations filter & transition modal
  const [activeFilter, setActiveFilter] = useState('All')
  const [transitionModal, setTransitionModal] = useState(null) // { donation, targetStatus }
  const [itemQtyMap, setItemQtyMap] = useState({})
  const [modalRef, setModalRef] = useState('')
  const [modalRemarks, setModalRemarks] = useState('')
  const [modalVehicle, setModalVehicle] = useState('Partner Pickup / Mess Van')
  const [attachmentDataUrl, setAttachmentDataUrl] = useState('')
  const [attachmentName, setAttachmentName] = useState('')
  const [renderNowMs] = useState(() => Date.now())

  const filteredActive = useMemo(() => {
    return activeDonations.filter(d => {
      if (activeFilter === 'All') return true
      if (activeFilter === 'Accepted / Partial') {
        return d.lifecycleStatus === 'Accepted' || d.lifecycleStatus === 'Partially Accepted'
      }
      if (activeFilter === 'Near Deadline') {
        if (!d.safeUseDeadline) return false
        const diffHrs = (new Date(d.safeUseDeadline).getTime() - renderNowMs) / 3600000
        return diffHrs <= 4
      }
      return d.lifecycleStatus === activeFilter
    })
  }, [activeDonations, activeFilter, renderNowMs])

  const handleAutoSuggest = () => {
    if (!selectedBatch) return
    setError('')
    const suggestion = generateMultiPartnerAllocationSuggestion({
      batch: selectedBatch,
      eligibleRecommendations: eligible,
    })

    if (suggestion.allocations.length === 0) {
      addToast({
        message: 'No eligible verified partners with compatible capacity are available for this batch.',
        type: 'warning',
      })
      return
    }

    const mapped = suggestion.allocations.map((a, idx) => {
      const itemQuantities = {}
      a.items.forEach(it => {
        itemQuantities[it.itemId] = String(it.quantityKg)
      })
      return {
        rowId: Date.now() + idx,
        partnerId: a.partnerId,
        itemQuantities,
      }
    })
    setDraftAllocations(mapped)
    addToast({
      message: `Generated rule-based allocation suggestion (${suggestion.totalSuggestedKg} kg across ${mapped.length} partner(s)).`,
      type: 'info',
    })
  }

  const addManualPartnerRow = () => {
    if (eligible.length === 0) return
    setDraftAllocations(prev => [
      ...prev,
      {
        rowId: Date.now() + Math.random(),
        partnerId: eligible[0].partner.id,
        itemQuantities: {},
      },
    ])
  }

  const removeDraftRow = (rowId) => {
    setDraftAllocations(prev => prev.filter(r => r.rowId !== rowId))
  }

  const updateDraftPartner = (rowId, partnerId) => {
    setDraftAllocations(prev =>
      prev.map(r => (r.rowId === rowId ? { ...r, partnerId } : r))
    )
  }

  const updateDraftItemQty = (rowId, itemId, val) => {
    setDraftAllocations(prev =>
      prev.map(r =>
        r.rowId === rowId
          ? { ...r, itemQuantities: { ...r.itemQuantities, [itemId]: val } }
          : r
      )
    )
  }

  const totalDraftKg = useMemo(() => {
    return roundKg(
      draftAllocations.reduce((sum, row) => {
        const rowSum = Object.values(row.itemQuantities).reduce(
          (s, q) => s + (Number(q) > 0 ? Number(q) : 0),
          0
        )
        return sum + rowSum
      }, 0)
    )
  }, [draftAllocations])

  const unallocatedKg = selectedBatch
    ? Math.max(0, roundKg(selectedBatch.availableKg - totalDraftKg))
    : 0

  const handleConfirmAllocation = () => {
    if (!selectedBatch || confirming) return
    setError('')
    setConfirming(true)

    const payload = draftAllocations.map(row => ({
      partnerId: row.partnerId,
      items: Object.entries(row.itemQuantities)
        .filter(([, q]) => Number(q) > 0)
        .map(([itemId, q]) => ({ itemId, quantityKg: Number(q) })),
    }))

    const res = confirmMultiPartnerAllocation({
      surplusBatchId: selectedBatch.id,
      partnerAllocations: payload,
      staffRef: user?.fullName || 'Mess Admin',
      submissionKey,
    })

    setConfirming(false)

    if (!res.success) {
      setError(res.error)
      addToast({ message: res.error, type: 'error' })
      return
    }

    addToast({
      message: `Reserved ${totalDraftKg} kg across ${res.allocations.length} partner(s) (Awaiting Acceptance).`,
      type: 'success',
    })
    setDraftAllocations([])
    setSubmissionKey(createKey())
    onChanged?.()
  }

  const openTransitionModal = (donation, targetStatus) => {
    const initialQty = {}
    ;(donation.items || []).forEach(it => {
      initialQty[it.itemId] =
        targetStatus === 'Delivered'
          ? String(it.acceptedKg ?? it.allocatedKg ?? it.quantityKg)
          : String(it.allocatedKg ?? it.quantityKg)
    })
    setItemQtyMap(initialQty)
    setModalRef('')
    setModalRemarks('')
    setAttachmentDataUrl('')
    setAttachmentName('')
    setTransitionModal({ donation, targetStatus })
  }

  const handleAttachment = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 200 * 1024) {
      addToast({ message: 'Attachment must be 200 KB or smaller for localStorage.', type: 'error' })
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setAttachmentDataUrl(String(reader.result || ''))
      setAttachmentName(file.name)
    }
    reader.readAsDataURL(file)
  }

  const submitTransition = (e) => {
    e.preventDefault()
    if (!transitionModal) return
    const { donation, targetStatus } = transitionModal

    const opts = {
      actor: user?.fullName || 'Mess Admin',
      remarks: modalRemarks,
      reason: modalRemarks,
      acceptanceRef: modalRef,
      acknowledgementRef: modalRef,
      attachmentDataUrl,
      attachmentName,
      transportDetails: { vehicleOrPerson: modalVehicle, notes: modalRemarks },
    }

    if (targetStatus === 'Accepted' || targetStatus === 'Partially Accepted') {
      opts.acceptedItems = (donation.items || []).map(it => ({
        itemId: it.itemId,
        acceptedKg: Number(itemQtyMap[it.itemId] || 0),
      }))
    }
    if (targetStatus === 'Delivered') {
      opts.deliveredItems = (donation.items || []).map(it => ({
        itemId: it.itemId,
        deliveredKg: Number(itemQtyMap[it.itemId] || 0),
      }))
    }

    const res = transitionDonationLifecycle(donation.id, targetStatus, opts)
    if (!res.success) {
      addToast({ message: res.error, type: 'error' })
      return
    }

    addToast({
      message: `Donation ${donation.id} transitioned to ${res.donation.lifecycleStatus}.`,
      type: 'success',
    })
    setTransitionModal(null)
    onChanged?.()
  }

  return (
    <div className="btp-admin-workspace">
      {/* Batch Selector & Smart Recommendations */}
      <div className="btp-safety-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h4>Smart Partner Recommendations &amp; Multi-Partner Allocation</h4>
          {selectedBatch && (
            <button
              type="button"
              className="btp-btn btp-btn-primary"
              onClick={handleAutoSuggest}
              disabled={eligible.length === 0}
            >
              <FontAwesomeIcon icon={faWandMagicSparkles} />
              Suggest Multi-Partner Allocation
            </button>
          )}
        </div>

        {approvedBatches.length === 0 ? (
          <div className="btp-empty">
            No approved surplus batches with available stock. Register and approve a surplus batch in Register Surplus first.
          </div>
        ) : (
          <>
            <div className="btp-field">
              <label htmlFor="alloc-batch">Select Approved Surplus Batch</label>
              <select
                id="alloc-batch"
                className="btp-select"
                value={effectiveBatchId}
                onChange={e => {
                  setSelectedBatchId(e.target.value)
                  setDraftAllocations([])
                  setError('')
                }}
              >
                {approvedBatches.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.id} — {b.mealDate} ({b.mealId}) · Available: {b.availableKg} kg · {b.dietaryClassification}
                  </option>
                ))}
              </select>
            </div>

            {selectedBatch && (
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Items available:{' '}
                {selectedBatch.items
                  .filter(it => it.availableKg > 0)
                  .map(it => `${it.name} (${it.availableKg} kg)`)
                  .join(', ')}
              </div>
            )}

            <div>
              <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                Eligible Verified Partners ({eligible.length})
              </strong>
              <span className="btp-subtext">
                Rule-based match score (Distance 30% · Capacity 25% · Logistics 20% · History 15% · Availability 10%). Not a delivery probability.
              </span>

              {eligible.length === 0 ? (
                <div className="btp-empty" style={{ marginTop: 8 }}>
                  No verified partners meet all mandatory eligibility filters for this batch.
                </div>
              ) : (
                <div className="btp-list" style={{ marginTop: 8 }}>
                  {eligible.map(rec => (
                    <div key={rec.partner.id} className="btp-list-card" style={{ background: 'var(--bg-card)' }}>
                      <div>
                        <strong>
                          {rec.partner.name} ({rec.partner.category}) — Max {rec.maxAllocatableKg} kg
                        </strong>
                        <span>{rec.recommendationReasons.join(' · ')}</span>
                        {rec.warnings.length > 0 && (
                          <span style={{ color: '#d97706' }}>{rec.warnings.join(' ')}</span>
                        )}
                      </div>
                      <span className="btp-badge">Score: {rec.overallScore}/100</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {excluded.length > 0 && (
              <details style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Excluded Partners ({excluded.length}) — View Reasons
                </summary>
                <div className="btp-list" style={{ marginTop: 8 }}>
                  {excluded.map(ex => (
                    <div key={ex.partner.id} className="btp-list-card" style={{ background: 'var(--bg-card)' }}>
                      <div>
                        <strong>{ex.partner.name} ({ex.partner.verificationStatus})</strong>
                        <span>{ex.exclusionReasons.join(' ')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </div>

      {/* Allocation Draft Editor */}
      {selectedBatch && eligible.length > 0 && (
        <div className="btp-safety-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <h4>Confirm Allocation &amp; Reserve Stock</h4>
            <button type="button" className="btp-btn btp-btn-secondary" onClick={addManualPartnerRow}>
              <FontAwesomeIcon icon={faPlus} />
              Add Partner Row
            </button>
          </div>

          {error && (
            <div className="btp-error-banner" role="alert">
              <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          {draftAllocations.length === 0 ? (
            <p className="btp-subtext" style={{ margin: 0 }}>
              Click &ldquo;Suggest Multi-Partner Allocation&rdquo; or &ldquo;Add Partner Row&rdquo; to assign quantities.
            </p>
          ) : (
            <>
              {draftAllocations.map(row => (
                <div key={row.rowId} className="btp-list-card" style={{ background: 'var(--bg-card)', flexDirection: 'column', alignItems: 'stretch' }}>
                  <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
                    <select
                      className="btp-select"
                      value={row.partnerId}
                      onChange={e => updateDraftPartner(row.rowId, e.target.value)}
                    >
                      {eligible.map(rec => (
                        <option key={rec.partner.id} value={rec.partner.id}>
                          {rec.partner.name} (Max cap: {rec.partner.capacityEstimateKg} kg)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btp-btn btp-btn-secondary"
                      onClick={() => removeDraftRow(row.rowId)}
                      aria-label="Remove partner allocation"
                    >
                      <FontAwesomeIcon icon={faTrash} />
                    </button>
                  </div>

                  <div className="btp-form-grid" style={{ marginTop: 6 }}>
                    {selectedBatch.items
                      .filter(it => it.availableKg > 0)
                      .map(it => (
                        <div key={it.itemId} className="btp-field">
                          <label>
                            {it.name} (Avail: {it.availableKg} kg)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            className="btp-input"
                            value={row.itemQuantities[it.itemId] ?? ''}
                            onChange={e => updateDraftItemQty(row.rowId, it.itemId, e.target.value)}
                            placeholder="0 kg"
                          />
                        </div>
                      ))}
                  </div>
                </div>
              ))}

              {unallocatedKg > 0 && (
                <div className="notice" style={{ marginTop: 0 }}>
                  <FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 6 }} />
                  <strong>{unallocatedKg} kg</strong> of available surplus remains unallocated.
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="btp-btn btp-btn-primary"
                  disabled={confirming || totalDraftKg <= 0}
                  onClick={handleConfirmAllocation}
                >
                  <FontAwesomeIcon icon={faCheckDouble} />
                  {confirming ? 'Reserving...' : `Confirm & Reserve (${totalDraftKg} kg)`}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Active Donations Lifecycle Management */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
          <h4 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>
            Active Donations ({filteredActive.length} of {activeDonations.length})
          </h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {['All', 'Awaiting Acceptance', 'Accepted / Partial', 'Ready for Pickup', 'In Transit', 'Near Deadline'].map(f => (
              <button
                key={f}
                type="button"
                className={`btp-admin-tab${activeFilter === f ? ' active' : ''}`}
                style={{ border: '1px solid var(--border)' }}
                onClick={() => setActiveFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {filteredActive.length === 0 ? (
          <div className="btp-empty">No active donations in this filter.</div>
        ) : (
          <div className="btp-table-wrap">
            <table className="btp-table">
              <thead>
                <tr>
                  <th>Donation ID &amp; Partner</th>
                  <th>Meal &amp; Deadline</th>
                  <th>Allocated / Accepted</th>
                  <th>Status</th>
                  <th>Valid Next Transitions</th>
                </tr>
              </thead>
              <tbody>
                {filteredActive.map(d => {
                  const allowed = VALID_DONATION_TRANSITIONS[d.lifecycleStatus] || []
                  const nearDeadline =
                    d.safeUseDeadline &&
                    (new Date(d.safeUseDeadline).getTime() - renderNowMs) / 3600000 <= 4
                  return (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.id}</strong> — {d.partnerName}
                        <span className="btp-subtext">{d.partnerCategory} · {d.pickupOrDeliveryMethod}</span>
                      </td>
                      <td>
                        <strong>{d.mealDate} · {d.mealType}</strong>
                        {d.safeUseDeadline && (
                          <span className="btp-subtext" style={nearDeadline ? { color: '#dc2626', fontWeight: 700 } : undefined}>
                            <FontAwesomeIcon icon={faClock} style={{ marginRight: 4 }} />
                            Deadline: {new Date(d.safeUseDeadline).toLocaleString()}
                          </span>
                        )}
                      </td>
                      <td>
                        <strong>{d.allocatedKg} kg</strong> alloc
                        <span className="btp-subtext">{d.acceptedKg} kg accepted</span>
                      </td>
                      <td>
                        <span className="btp-badge pending">{d.lifecycleStatus}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {allowed.includes('Accepted') && (
                            <button
                              type="button"
                              className="btp-btn btp-btn-primary"
                              onClick={() => openTransitionModal(d, 'Accepted')}
                            >
                              Record Acceptance
                            </button>
                          )}
                          {allowed.includes('Ready for Pickup') && (
                            <button
                              type="button"
                              className="btp-btn btp-btn-primary"
                              onClick={() => openTransitionModal(d, 'Ready for Pickup')}
                            >
                              Ready for Pickup
                            </button>
                          )}
                          {allowed.includes('In Transit') && (
                            <button
                              type="button"
                              className="btp-btn btp-btn-primary"
                              onClick={() => openTransitionModal(d, 'In Transit')}
                            >
                              Mark In Transit
                            </button>
                          )}
                          {allowed.includes('Delivered') && (
                            <button
                              type="button"
                              className="btp-btn btp-btn-primary"
                              onClick={() => openTransitionModal(d, 'Delivered')}
                            >
                              Confirm Delivery
                            </button>
                          )}
                          {allowed.includes('Rejected') && (
                            <button
                              type="button"
                              className="btp-btn btp-btn-secondary"
                              onClick={() => openTransitionModal(d, 'Rejected')}
                            >
                              Reject
                            </button>
                          )}
                          {allowed.includes('Cancelled') && (
                            <button
                              type="button"
                              className="btp-btn btp-btn-secondary"
                              onClick={() => openTransitionModal(d, 'Cancelled')}
                            >
                              Cancel
                            </button>
                          )}
                          {allowed.includes('Expired') && (
                            <button
                              type="button"
                              className="btp-btn btp-btn-secondary"
                              onClick={() => openTransitionModal(d, 'Expired')}
                            >
                              Mark Expired
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Lifecycle Transition Modal */}
      {transitionModal && (
        <div className="btp-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="tr-modal-title">
          <div className="btp-modal">
            <div className="btp-modal-header">
              <h3 id="tr-modal-title">
                {transitionModal.donation.id} → {transitionModal.targetStatus}
              </h3>
              <button
                type="button"
                style={{ border: 0, background: 'transparent', fontSize: 18, color: 'var(--text-secondary)' }}
                onClick={() => setTransitionModal(null)}
                aria-label="Close modal"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <form onSubmit={submitTransition} className="btp-modal-body">
              {(transitionModal.targetStatus === 'Accepted' ||
                transitionModal.targetStatus === 'Delivered') &&
                (transitionModal.donation.items || []).length > 0 && (
                  <div className="btp-safety-box">
                    <h4>
                      {transitionModal.targetStatus === 'Accepted'
                        ? 'Confirmed Accepted Quantities (supports partial acceptance)'
                        : 'Confirmed Delivered Quantities (supports partial delivery)'}
                    </h4>
                    {transitionModal.donation.items.map(it => {
                      const maxVal =
                        transitionModal.targetStatus === 'Delivered'
                          ? it.acceptedKg ?? it.allocatedKg ?? it.quantityKg
                          : it.allocatedKg ?? it.quantityKg
                      return (
                        <div key={it.itemId} className="btp-field">
                          <label>
                            {it.name} (Max: {maxVal} kg)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max={maxVal}
                            step="any"
                            className="btp-input"
                            value={itemQtyMap[it.itemId] ?? ''}
                            onChange={e =>
                              setItemQtyMap(prev => ({ ...prev, [it.itemId]: e.target.value }))
                            }
                            required
                          />
                        </div>
                      )
                    })}
                  </div>
                )}

              {transitionModal.targetStatus === 'In Transit' && (
                <div className="btp-field">
                  <label>Transport / Pickup Details</label>
                  <input
                    className="btp-input"
                    value={modalVehicle}
                    onChange={e => setModalVehicle(e.target.value)}
                    placeholder="Driver name, vehicle, or partner volunteer..."
                  />
                </div>
              )}

              {(transitionModal.targetStatus === 'Accepted' ||
                transitionModal.targetStatus === 'Delivered') && (
                <div className="btp-field">
                  <label>
                    {transitionModal.targetStatus === 'Accepted'
                      ? 'External Acceptance Reference (Optional)'
                      : 'Delivery Acknowledgement Reference (Optional)'}
                  </label>
                  <input
                    className="btp-input"
                    value={modalRef}
                    onChange={e => setModalRef(e.target.value)}
                    placeholder="Phone/WhatsApp confirmation or receipt ref..."
                  />
                </div>
              )}

              {transitionModal.targetStatus === 'Delivered' && (
                <div className="btp-field">
                  <label>Optional Acknowledgement Attachment (≤ 200 KB)</label>
                  <input type="file" accept="image/*,.pdf" onChange={handleAttachment} />
                  {attachmentName && (
                    <span className="btp-subtext">Attached: {attachmentName}</span>
                  )}
                </div>
              )}

              <div className="btp-field">
                <label>
                  {transitionModal.targetStatus === 'Rejected' ||
                  transitionModal.targetStatus === 'Cancelled'
                    ? 'Reason (Required) *'
                    : 'Remarks (Optional)'}
                </label>
                <input
                  className="btp-input"
                  value={modalRemarks}
                  onChange={e => setModalRemarks(e.target.value)}
                  required={
                    transitionModal.targetStatus === 'Rejected' ||
                    transitionModal.targetStatus === 'Cancelled'
                  }
                  placeholder="Enter transition notes..."
                />
              </div>

              <div className="btp-modal-footer">
                <button type="button" className="btp-btn btp-btn-secondary" onClick={() => setTransitionModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="btp-btn btp-btn-primary">
                  Confirm Transition
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

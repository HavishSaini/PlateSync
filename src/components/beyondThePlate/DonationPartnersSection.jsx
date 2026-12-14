import { useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faPlus,
  faMagnifyingGlass,
  faEye,
  faPenToSquare,
  faShieldHalved,
  faBoxArchive,
  faXmark,
  faCheck,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons'
import {
  PARTNER_CATEGORIES,
  PARTNER_VERIFICATION_STATUSES,
  addPartner,
  archivePartner,
  isPartnerReferencedInDonations,
  setPartnerAvailability,
  updatePartner,
  verifyPartner,
} from '../../utils/donationPartnerStorage'
import { useToast } from '../../context/ToastContext'

function getPartnerBadgeClass(status) {
  if (status === 'Verified') return ''
  if (status === 'Verification Pending' || status === 'Temporarily Unavailable') return 'pending'
  if (status === 'Archived') return 'danger'
  return 'neutral'
}

export default function DonationPartnersSection({ user, partners = [], onChanged }) {
  const { addToast } = useToast()

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [pickupFilter, setPickupFilter] = useState('All')
  const [sortBy, setSortBy] = useState('name-asc')

  const [formModal, setFormModal] = useState({ open: false, partner: null })
  const [detailPartner, setDetailPartner] = useState(null)
  const [verifyTarget, setVerifyTarget] = useState(null)
  const [archiveTarget, setArchiveTarget] = useState(null)

  // Form state
  const [formState, setFormState] = useState({})
  const [formError, setFormError] = useState('')

  // Verify modal state
  const [verifyChecks, setVerifyChecks] = useState({
    contactConfirmed: false,
    willingToAcceptCookedSurplus: false,
    handlingArrangementsConfirmed: false,
    notes: '',
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = partners.filter(p => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false
      if (statusFilter !== 'All' && p.verificationStatus !== statusFilter) return false
      if (pickupFilter === 'Yes' && !p.pickupAvailable) return false
      if (pickupFilter === 'No' && p.pickupAvailable) return false
      if (q) {
        const hay = `${p.name} ${p.city} ${p.area} ${p.category}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    const sorted = [...list]
    sorted.sort((a, b) => {
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name)
      if (sortBy === 'capacity-desc') return b.capacityEstimateKg - a.capacityEstimateKg
      if (sortBy === 'recent') {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      }
      return 0
    })
    return sorted
  }, [partners, search, categoryFilter, statusFilter, pickupFilter, sortBy])

  const openAddModal = () => {
    setFormError('')
    setFormState({
      name: '',
      category: PARTNER_CATEGORIES[0],
      contactPerson: '',
      contactPhone: '',
      contactEmail: '',
      address: '',
      city: '',
      area: '',
      latitude: '',
      longitude: '',
      registrationRef: '',
      capacityEstimateKg: '50',
      operatingHours: '08:00 AM - 09:00 PM',
      dietaryRestrictions: 'Vegetarian preferred',
      acceptedFoodTypesText: 'Cooked meals, Rice, Dal, Roti',
      allergenLimitations: '',
      pickupAvailable: true,
      deliveryRequirements: '',
      verificationStatus: 'Verification Pending',
      publicSummary: '',
      internalNotes: '',
    })
    setFormModal({ open: true, partner: null })
  }

  const openEditModal = (p) => {
    setFormError('')
    setFormState({
      name: p.name,
      category: p.category,
      contactPerson: p.contactPerson,
      contactPhone: p.contactPhone,
      contactEmail: p.contactEmail,
      address: p.address,
      city: p.city,
      area: p.area,
      latitude: p.latitude,
      longitude: p.longitude,
      registrationRef: p.registrationRef,
      capacityEstimateKg: String(p.capacityEstimateKg),
      operatingHours: p.operatingHours,
      dietaryRestrictions: p.dietaryRestrictions,
      acceptedFoodTypesText: (p.acceptedFoodTypes || []).join(', '),
      allergenLimitations: p.allergenLimitations,
      pickupAvailable: p.pickupAvailable,
      deliveryRequirements: p.deliveryRequirements,
      verificationStatus: p.verificationStatus,
      publicSummary: p.publicSummary,
      internalNotes: p.internalNotes,
    })
    setFormModal({ open: true, partner: p })
  }

  const handleSavePartner = (e) => {
    e.preventDefault()
    setFormError('')
    const acceptedFoodTypes = String(formState.acceptedFoodTypesText || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)

    const payload = {
      ...formState,
      capacityEstimateKg: Number(formState.capacityEstimateKg),
      acceptedFoodTypes,
      createdBy: user?.fullName || 'Mess Admin',
    }

    const res = formModal.partner
      ? updatePartner(formModal.partner.id, payload)
      : addPartner(payload)

    if (!res.success) {
      setFormError(res.error)
      addToast({ message: res.error, type: 'error' })
      return
    }

    addToast({
      message: formModal.partner
        ? `Updated partner "${res.partner.name}".`
        : `Added partner "${res.partner.name}" (${res.partner.verificationStatus}).`,
      type: 'success',
    })
    setFormModal({ open: false, partner: null })
    onChanged?.()
  }

  const handleVerifySubmit = (e) => {
    e.preventDefault()
    if (!verifyTarget) return
    const res = verifyPartner(verifyTarget.id, {
      ...verifyChecks,
      verifiedBy: user?.fullName || 'Mess Admin',
    })
    if (!res.success) {
      addToast({ message: res.error, type: 'error' })
      return
    }
    addToast({ message: `Verified partner "${verifyTarget.name}".`, type: 'success' })
    setVerifyTarget(null)
    onChanged?.()
  }

  const handleArchiveConfirm = () => {
    if (!archiveTarget) return
    const res = archivePartner(archiveTarget.id, 'Archived from partner directory', user?.fullName || 'Mess Admin')
    if (!res.success) {
      addToast({ message: res.error, type: 'error' })
      return
    }
    addToast({ message: `Archived partner "${archiveTarget.name}" (history preserved).`, type: 'info' })
    setArchiveTarget(null)
    onChanged?.()
  }

  return (
    <div className="btp-admin-workspace">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h4 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>
            Donation Partner Directory ({filtered.length} of {partners.length})
          </h4>
          <span className="btp-subtext">
            Private contact details remain restricted to this admin view. Explicit administrative verification is required before a partner appears publicly.
          </span>
        </div>
        <button type="button" className="btp-btn btp-btn-primary" onClick={openAddModal}>
          <FontAwesomeIcon icon={faPlus} />
          Add Partner
        </button>
      </div>

      {/* Filters */}
      <div className="btp-filter-bar">
        <div style={{ position: 'relative' }}>
          <FontAwesomeIcon
            icon={faMagnifyingGlass}
            style={{ position: 'absolute', left: 10, top: 11, fontSize: 12, color: 'var(--text-secondary)' }}
          />
          <input
            className="btp-input"
            style={{ paddingLeft: 30 }}
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search organization name..."
            aria-label="Search partners"
          />
        </div>

        <select
          className="btp-select"
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="All">All Categories</option>
          {PARTNER_CATEGORIES.map(c => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          className="btp-select"
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          aria-label="Filter by verification status"
        >
          <option value="All">All Statuses</option>
          {PARTNER_VERIFICATION_STATUSES.map(st => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>

        <select
          className="btp-select"
          value={pickupFilter}
          onChange={e => setPickupFilter(e.target.value)}
          aria-label="Filter by pickup availability"
        >
          <option value="All">Pickup: All</option>
          <option value="Yes">Pickup Available</option>
          <option value="No">Delivery Required</option>
        </select>

        <select
          className="btp-select"
          value={sortBy}
          onChange={e => setSortBy(e.target.value)}
          aria-label="Sort partners"
        >
          <option value="name-asc">Name: A to Z</option>
          <option value="capacity-desc">Capacity: High to Low</option>
          <option value="recent">Recently Updated</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="btp-empty">
          No partner organizations match your filters. Click &ldquo;Add Partner&rdquo; to onboard an NGO, orphanage, old age home, or community kitchen.
        </div>
      ) : (
        <div className="btp-table-wrap">
          <table className="btp-table">
            <thead>
              <tr>
                <th>Organization</th>
                <th>Category</th>
                <th>Contact (Admin Only)</th>
                <th>Capacity &amp; Logistics</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(p => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                    <span className="btp-subtext">
                      {p.id}
                      {p.city || p.area ? ` · ${[p.area, p.city].filter(Boolean).join(', ')}` : ''}
                    </span>
                  </td>
                  <td>{p.category}</td>
                  <td>
                    <strong>{p.contactPerson || '—'}</strong>
                    <span className="btp-subtext">{p.contactPhone || 'No phone'}</span>
                    <span className="btp-subtext">{p.contactEmail || 'No email'}</span>
                  </td>
                  <td>
                    <strong>{p.capacityEstimateKg} kg/day</strong>
                    <span className="btp-subtext">
                      Pickup: {p.pickupAvailable ? 'Available' : 'No'}
                    </span>
                  </td>
                  <td>
                    <span className={`btp-badge ${getPartnerBadgeClass(p.verificationStatus)}`}>
                      {p.verificationStatus}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <button
                        type="button"
                        className="btp-btn btp-btn-secondary"
                        onClick={() => setDetailPartner(p)}
                        title="View details"
                      >
                        <FontAwesomeIcon icon={faEye} />
                      </button>
                      <button
                        type="button"
                        className="btp-btn btp-btn-secondary"
                        onClick={() => openEditModal(p)}
                        title="Edit partner"
                      >
                        <FontAwesomeIcon icon={faPenToSquare} />
                      </button>
                      {p.verificationStatus !== 'Verified' && p.verificationStatus !== 'Archived' && (
                        <button
                          type="button"
                          className="btp-btn btp-btn-primary"
                          onClick={() => {
                            setVerifyChecks({
                              contactConfirmed: false,
                              willingToAcceptCookedSurplus: false,
                              handlingArrangementsConfirmed: false,
                              notes: '',
                            })
                            setVerifyTarget(p)
                          }}
                        >
                          <FontAwesomeIcon icon={faShieldHalved} />
                          Verify
                        </button>
                      )}
                      {p.verificationStatus === 'Verified' && (
                        <button
                          type="button"
                          className="btp-btn btp-btn-secondary"
                          onClick={() => {
                            setPartnerAvailability(p.id, 'Temporarily Unavailable', user?.fullName)
                            onChanged?.()
                          }}
                        >
                          Pause
                        </button>
                      )}
                      {p.verificationStatus === 'Temporarily Unavailable' && (
                        <button
                          type="button"
                          className="btp-btn btp-btn-primary"
                          onClick={() => {
                            setPartnerAvailability(p.id, 'Verified', user?.fullName)
                            onChanged?.()
                          }}
                        >
                          Resume
                        </button>
                      )}
                      {p.verificationStatus !== 'Archived' && (
                        <button
                          type="button"
                          className="btp-btn btp-btn-secondary"
                          onClick={() => setArchiveTarget(p)}
                          title="Archive partner"
                        >
                          <FontAwesomeIcon icon={faBoxArchive} />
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

      {/* Add / Edit Partner Modal */}
      {formModal.open && (
        <div className="btp-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ptr-modal-title">
          <div className="btp-modal">
            <div className="btp-modal-header">
              <h3 id="ptr-modal-title">
                {formModal.partner ? `Edit Partner — ${formModal.partner.name}` : 'Add Donation Partner'}
              </h3>
              <button
                type="button"
                style={{ border: 0, background: 'transparent', fontSize: 18, color: 'var(--text-secondary)' }}
                onClick={() => setFormModal({ open: false, partner: null })}
                aria-label="Close modal"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <form onSubmit={handleSavePartner} className="btp-modal-body">
              {formError && (
                <div className="btp-error-banner" role="alert">
                  <FontAwesomeIcon icon={faTriangleExclamation} />
                  <span>{formError}</span>
                </div>
              )}
              <div className="btp-form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="btp-field full">
                  <label>Organization Name *</label>
                  <input
                    className="btp-input"
                    value={formState.name}
                    onChange={e => setFormState(s => ({ ...s, name: e.target.value }))}
                    required
                  />
                </div>
                <div className="btp-field">
                  <label>Category *</label>
                  <select
                    className="btp-select"
                    value={formState.category}
                    onChange={e => setFormState(s => ({ ...s, category: e.target.value }))}
                  >
                    {PARTNER_CATEGORIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="btp-field">
                  <label>Capacity (kg) *</label>
                  <input
                    type="number"
                    min="0"
                    className="btp-input"
                    value={formState.capacityEstimateKg}
                    onChange={e => setFormState(s => ({ ...s, capacityEstimateKg: e.target.value }))}
                    required
                  />
                </div>
                <div className="btp-field">
                  <label>Contact Person</label>
                  <input
                    className="btp-input"
                    value={formState.contactPerson}
                    onChange={e => setFormState(s => ({ ...s, contactPerson: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>Phone Number</label>
                  <input
                    className="btp-input"
                    value={formState.contactPhone}
                    onChange={e => setFormState(s => ({ ...s, contactPhone: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>Email Address</label>
                  <input
                    type="email"
                    className="btp-input"
                    value={formState.contactEmail}
                    onChange={e => setFormState(s => ({ ...s, contactEmail: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>Registration / Verification Ref</label>
                  <input
                    className="btp-input"
                    value={formState.registrationRef}
                    onChange={e => setFormState(s => ({ ...s, registrationRef: e.target.value }))}
                  />
                </div>
                <div className="btp-field full">
                  <label>Physical Address</label>
                  <input
                    className="btp-input"
                    value={formState.address}
                    onChange={e => setFormState(s => ({ ...s, address: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>City</label>
                  <input
                    className="btp-input"
                    value={formState.city}
                    onChange={e => setFormState(s => ({ ...s, city: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>Area / Locality</label>
                  <input
                    className="btp-input"
                    value={formState.area}
                    onChange={e => setFormState(s => ({ ...s, area: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>Latitude (Optional)</label>
                  <input
                    className="btp-input"
                    value={formState.latitude}
                    onChange={e => setFormState(s => ({ ...s, latitude: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>Longitude (Optional)</label>
                  <input
                    className="btp-input"
                    value={formState.longitude}
                    onChange={e => setFormState(s => ({ ...s, longitude: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>Operating Hours</label>
                  <input
                    className="btp-input"
                    value={formState.operatingHours}
                    onChange={e => setFormState(s => ({ ...s, operatingHours: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>Dietary Restrictions</label>
                  <input
                    className="btp-input"
                    value={formState.dietaryRestrictions}
                    onChange={e => setFormState(s => ({ ...s, dietaryRestrictions: e.target.value }))}
                  />
                </div>
                <div className="btp-field full">
                  <label>Accepted Food Categories (comma-separated)</label>
                  <input
                    className="btp-input"
                    value={formState.acceptedFoodTypesText}
                    onChange={e => setFormState(s => ({ ...s, acceptedFoodTypesText: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>Allergen Limitations</label>
                  <input
                    className="btp-input"
                    value={formState.allergenLimitations}
                    onChange={e => setFormState(s => ({ ...s, allergenLimitations: e.target.value }))}
                  />
                </div>
                <div className="btp-field">
                  <label>Delivery Requirements</label>
                  <input
                    className="btp-input"
                    value={formState.deliveryRequirements}
                    onChange={e => setFormState(s => ({ ...s, deliveryRequirements: e.target.value }))}
                  />
                </div>
                <div className="btp-field full">
                  <label className="btp-check-label">
                    <input
                      type="checkbox"
                      checked={Boolean(formState.pickupAvailable)}
                      onChange={e => setFormState(s => ({ ...s, pickupAvailable: e.target.checked }))}
                    />
                    <span>Organization can pick up surplus food from campus</span>
                  </label>
                </div>
                <div className="btp-field full">
                  <label>Public Summary (shown when Verified)</label>
                  <input
                    className="btp-input"
                    value={formState.publicSummary}
                    onChange={e => setFormState(s => ({ ...s, publicSummary: e.target.value }))}
                  />
                </div>
                <div className="btp-field full">
                  <label>Internal Admin Notes</label>
                  <textarea
                    rows={2}
                    className="btp-textarea"
                    value={formState.internalNotes}
                    onChange={e => setFormState(s => ({ ...s, internalNotes: e.target.value }))}
                  />
                </div>
              </div>
              <div className="btp-modal-footer">
                <button
                  type="button"
                  className="btp-btn btp-btn-secondary"
                  onClick={() => setFormModal({ open: false, partner: null })}
                >
                  Cancel
                </button>
                <button type="submit" className="btp-btn btp-btn-primary">
                  <FontAwesomeIcon icon={faCheck} />
                  Save Partner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Partner Details Modal */}
      {detailPartner && (
        <div className="btp-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ptr-det-title">
          <div className="btp-modal">
            <div className="btp-modal-header">
              <h3 id="ptr-det-title">{detailPartner.name}</h3>
              <button
                type="button"
                style={{ border: 0, background: 'transparent', fontSize: 18, color: 'var(--text-secondary)' }}
                onClick={() => setDetailPartner(null)}
                aria-label="Close details"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <div className="btp-modal-body">
              <div style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                <div><strong>Category:</strong> {detailPartner.category} · <strong>Status:</strong> {detailPartner.verificationStatus}</div>
                <div><strong>Contact:</strong> {detailPartner.contactPerson || '—'} · {detailPartner.contactPhone || '—'} · {detailPartner.contactEmail || '—'}</div>
                <div><strong>Address:</strong> {detailPartner.address || '—'} ({[detailPartner.area, detailPartner.city].filter(Boolean).join(', ') || '—'})</div>
                <div><strong>Capacity:</strong> {detailPartner.capacityEstimateKg} kg · <strong>Hours:</strong> {detailPartner.operatingHours || '—'}</div>
                <div><strong>Registration Ref:</strong> {detailPartner.registrationRef || '—'}</div>
                <div><strong>Last Confirmed:</strong> {detailPartner.lastConfirmedAt ? new Date(detailPartner.lastConfirmedAt).toLocaleString() : 'Never'}</div>
              </div>

              <div>
                <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>Verification History</strong>
                {(detailPartner.verificationHistory || []).length === 0 ? (
                  <p className="btp-subtext">No verification events recorded.</p>
                ) : (
                  <div className="btp-list" style={{ marginTop: 6 }}>
                    {detailPartner.verificationHistory.map((h, i) => (
                      <div key={i} className="btp-list-card" style={{ padding: 10 }}>
                        <div>
                          <strong>{h.status} — {h.actor}</strong>
                          <span>{h.note}</span>
                        </div>
                        <span className="btp-subtext">{new Date(h.timestamp).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="btp-modal-footer">
                <button type="button" className="btp-btn btp-btn-primary" onClick={() => setDetailPartner(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Verification Modal */}
      {verifyTarget && (
        <div className="btp-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ptr-ver-title">
          <div className="btp-modal sm">
            <div className="btp-modal-header">
              <h3 id="ptr-ver-title">Verify Partner — {verifyTarget.name}</h3>
              <button
                type="button"
                style={{ border: 0, background: 'transparent', fontSize: 18, color: 'var(--text-secondary)' }}
                onClick={() => setVerifyTarget(null)}
                aria-label="Close verification modal"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <form onSubmit={handleVerifySubmit} className="btp-modal-body">
              <p className="btp-subtext" style={{ margin: 0 }}>
                Administrative verification confirms local readiness only and is not a government certification.
              </p>

              <label className="btp-check-label">
                <input
                  type="checkbox"
                  checked={verifyChecks.contactConfirmed}
                  onChange={e => setVerifyChecks(v => ({ ...v, contactConfirmed: e.target.checked }))}
                />
                <span>Contact person &amp; phone/email confirmed directly.</span>
              </label>

              <label className="btp-check-label">
                <input
                  type="checkbox"
                  checked={verifyChecks.willingToAcceptCookedSurplus}
                  onChange={e => setVerifyChecks(v => ({ ...v, willingToAcceptCookedSurplus: e.target.checked }))}
                />
                <span>Organization confirmed willingness to accept cooked surplus food.</span>
              </label>

              <label className="btp-check-label">
                <input
                  type="checkbox"
                  checked={verifyChecks.handlingArrangementsConfirmed}
                  onChange={e => setVerifyChecks(v => ({ ...v, handlingArrangementsConfirmed: e.target.checked }))}
                />
                <span>Suitable transport, storage, and hygienic handling arrangements confirmed.</span>
              </label>

              <div className="btp-field">
                <label>Verification Notes</label>
                <input
                  className="btp-input"
                  value={verifyChecks.notes}
                  onChange={e => setVerifyChecks(v => ({ ...v, notes: e.target.value }))}
                  placeholder="Optional verification remarks..."
                />
              </div>

              <div className="btp-modal-footer">
                <button type="button" className="btp-btn btp-btn-secondary" onClick={() => setVerifyTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btp-btn btp-btn-primary">
                  <FontAwesomeIcon icon={faShieldHalved} />
                  Confirm Verification
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Archive Confirmation Modal */}
      {archiveTarget && (
        <div className="btp-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ptr-arc-title">
          <div className="btp-modal sm">
            <div className="btp-modal-header">
              <h3 id="ptr-arc-title">Archive Partner</h3>
              <button
                type="button"
                style={{ border: 0, background: 'transparent', fontSize: 18, color: 'var(--text-secondary)' }}
                onClick={() => setArchiveTarget(null)}
                aria-label="Close archive modal"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <div className="btp-modal-body">
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Archive <strong>{archiveTarget.name}</strong>? Archived partners are hidden from active selection and public showcase while preserving all historical donation references.
                {isPartnerReferencedInDonations(archiveTarget.id) &&
                  ' (This partner is referenced by existing donation records and cannot be permanently deleted.)'}
              </p>
              <div className="btp-modal-footer">
                <button type="button" className="btp-btn btp-btn-secondary" onClick={() => setArchiveTarget(null)}>
                  Cancel
                </button>
                <button type="button" className="btp-btn btp-btn-danger" onClick={handleArchiveConfirm}>
                  <FontAwesomeIcon icon={faBoxArchive} />
                  Archive Partner
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

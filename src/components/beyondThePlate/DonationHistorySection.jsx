import { useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faMagnifyingGlass,
  faEye,
  faXmark,
  faRotateLeft,
} from '@fortawesome/free-solid-svg-icons'
import {
  DIETARY_CLASSIFICATIONS,
  DONATION_LIFECYCLE_STATUSES,
} from '../../utils/donationStorage'
import { PARTNER_CATEGORIES } from '../../utils/donationPartnerStorage'

function getStatusBadgeClass(status) {
  if (status === 'Delivered') return ''
  if (status === 'Rejected' || status === 'Cancelled' || status === 'Expired') return 'danger'
  return 'pending'
}

export default function DonationHistorySection({ donations = [] }) {
  const [search, setSearch] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [mealFilter, setMealFilter] = useState('All')
  const [orgCatFilter, setOrgCatFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [foodCatFilter, setFoodCatFilter] = useState('All')
  const [sourceFilter, setSourceFilter] = useState('All')
  const [detailDonation, setDetailDonation] = useState(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return donations.filter(d => {
      if (startDate && d.mealDate < startDate) return false
      if (endDate && d.mealDate > endDate) return false
      if (mealFilter !== 'All' && d.mealType.toLowerCase() !== mealFilter.toLowerCase()) return false
      if (orgCatFilter !== 'All' && d.partnerCategory !== orgCatFilter) return false
      if (statusFilter !== 'All' && d.lifecycleStatus !== statusFilter) return false
      if (foodCatFilter !== 'All' && d.dietaryClassification !== foodCatFilter) return false
      if (sourceFilter === 'Actual' && d.source === 'demo') return false
      if (sourceFilter === 'Demo' && d.source !== 'demo') return false
      if (q) {
        const hay = `${d.id} ${d.partnerName} ${d.surplusBatchId} ${d.mealType}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [donations, search, startDate, endDate, mealFilter, orgCatFilter, statusFilter, foodCatFilter, sourceFilter])

  const resetFilters = () => {
    setSearch('')
    setStartDate('')
    setEndDate('')
    setMealFilter('All')
    setOrgCatFilter('All')
    setStatusFilter('All')
    setFoodCatFilter('All')
    setSourceFilter('All')
  }

  return (
    <div className="btp-admin-workspace">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h4 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>
          Donation Lifecycle History ({filtered.length} of {donations.length})
        </h4>
        <button type="button" className="btp-btn btp-btn-secondary" onClick={resetFilters}>
          <FontAwesomeIcon icon={faRotateLeft} />
          Reset Filters
        </button>
      </div>

      {/* Multi-Criteria Filter Grid */}
      <div className="btp-form-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div className="btp-field">
          <label>Search Org / ID</label>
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
              placeholder="Partner, DON ID..."
            />
          </div>
        </div>

        <div className="btp-field">
          <label>From Date</label>
          <input type="date" className="btp-input" value={startDate} onChange={e => setStartDate(e.target.value)} />
        </div>

        <div className="btp-field">
          <label>To Date</label>
          <input type="date" className="btp-input" value={endDate} onChange={e => setEndDate(e.target.value)} />
        </div>

        <div className="btp-field">
          <label>Meal Type</label>
          <select className="btp-select" value={mealFilter} onChange={e => setMealFilter(e.target.value)}>
            <option value="All">All Meals</option>
            <option value="Breakfast">Breakfast</option>
            <option value="Lunch">Lunch</option>
            <option value="Snacks">Snacks</option>
            <option value="Dinner">Dinner</option>
          </select>
        </div>

        <div className="btp-field">
          <label>Organization Category</label>
          <select className="btp-select" value={orgCatFilter} onChange={e => setOrgCatFilter(e.target.value)}>
            <option value="All">All Org Categories</option>
            {PARTNER_CATEGORIES.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="btp-field">
          <label>Donation Status</label>
          <select className="btp-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="All">All Statuses</option>
            {DONATION_LIFECYCLE_STATUSES.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="btp-field">
          <label>Food Category</label>
          <select className="btp-select" value={foodCatFilter} onChange={e => setFoodCatFilter(e.target.value)}>
            <option value="All">All Food Categories</option>
            {DIETARY_CLASSIFICATIONS.map(f => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </div>

        <div className="btp-field">
          <label>Data Source</label>
          <select className="btp-select" value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
            <option value="All">Actual &amp; Demo</option>
            <option value="Actual">Actual Only</option>
            <option value="Demo">Demo Only</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="btp-empty">No donation records match the selected filters.</div>
      ) : (
        <div className="btp-table-wrap">
          <table className="btp-table">
            <thead>
              <tr>
                <th>Donation ID</th>
                <th>Partner Snapshot</th>
                <th>Meal &amp; Date</th>
                <th>Quantities (Alloc / Acc / Del)</th>
                <th>Status</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(d => (
                <tr key={d.id}>
                  <td>
                    <strong>{d.id}</strong>
                    <span className="btp-subtext">Batch: {d.surplusBatchId}</span>
                    {d.source === 'demo' && <span className="btp-badge pending" style={{ marginTop: 4 }}>Demo</span>}
                  </td>
                  <td>
                    <strong>{d.partnerSnapshot?.name || d.partnerName}</strong>
                    <span className="btp-subtext">{d.partnerSnapshot?.category || d.partnerCategory}</span>
                  </td>
                  <td>
                    <strong>{d.mealDate}</strong>
                    <span className="btp-subtext">{d.mealType} · {d.dietaryClassification}</span>
                  </td>
                  <td>
                    <strong>{d.allocatedKg} kg</strong> / {d.acceptedKg} kg /{' '}
                    <strong style={{ color: 'var(--accent)' }}>{d.deliveredKg} kg</strong>
                  </td>
                  <td>
                    <span className={`btp-badge ${getStatusBadgeClass(d.lifecycleStatus)}`}>
                      {d.lifecycleStatus}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btp-btn btp-btn-secondary"
                      onClick={() => setDetailDonation(d)}
                    >
                      <FontAwesomeIcon icon={faEye} />
                      Timeline
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detailed Donation & Timeline Modal */}
      {detailDonation && (
        <div className="btp-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="don-det-title">
          <div className="btp-modal">
            <div className="btp-modal-header">
              <h3 id="don-det-title">Donation Details — {detailDonation.id}</h3>
              <button
                type="button"
                style={{ border: 0, background: 'transparent', fontSize: 18, color: 'var(--text-secondary)' }}
                onClick={() => setDetailDonation(null)}
                aria-label="Close modal"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <div className="btp-modal-body">
              <div style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                <div><strong>Partner Snapshot:</strong> {detailDonation.partnerSnapshot?.name || detailDonation.partnerName} ({detailDonation.partnerCategory})</div>
                <div><strong>Method:</strong> {detailDonation.pickupOrDeliveryMethod} · <strong>Meal:</strong> {detailDonation.mealDate} ({detailDonation.mealType})</div>
                <div><strong>Quantities:</strong> Allocated {detailDonation.allocatedKg} kg · Accepted {detailDonation.acceptedKg} kg · Delivered {detailDonation.deliveredKg} kg</div>
                {detailDonation.cancellationOrRejectionReason && (
                  <div><strong>Reason:</strong> {detailDonation.cancellationOrRejectionReason}</div>
                )}
                {detailDonation.deliveryAcknowledgement && (
                  <div>
                    <strong>Acknowledgement:</strong> {detailDonation.deliveryAcknowledgement.note}
                    {detailDonation.deliveryAcknowledgement.reference ? ` (Ref: ${detailDonation.deliveryAcknowledgement.reference})` : ''}
                    {detailDonation.deliveryAcknowledgement.attachmentName ? ` · File: ${detailDonation.deliveryAcknowledgement.attachmentName}` : ''}
                  </div>
                )}
              </div>

              {detailDonation.items?.length > 0 && (
                <div>
                  <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>Item Breakdown</strong>
                  <div className="btp-list" style={{ marginTop: 6 }}>
                    {detailDonation.items.map((it, idx) => (
                      <div key={idx} className="btp-list-card" style={{ padding: 10 }}>
                        <strong>{it.name}</strong>
                        <span>
                          Alloc: {it.allocatedKg ?? it.quantityKg} kg · Acc: {it.acceptedKg ?? 0} kg · Del: {it.deliveredKg ?? 0} kg
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>Status History</strong>
                {(detailDonation.statusHistory || []).length === 0 ? (
                  <p className="btp-subtext">No transition logs recorded.</p>
                ) : (
                  <div className="btp-list" style={{ marginTop: 6 }}>
                    {detailDonation.statusHistory.map((h, i) => (
                      <div key={i} className="btp-list-card" style={{ padding: 10 }}>
                        <div>
                          <strong>{h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}</strong>
                          <span>{h.actor}{h.remarks ? ` · ${h.remarks}` : ''}</span>
                        </div>
                        <span className="btp-subtext">{new Date(h.timestamp).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="btp-modal-footer">
                <button type="button" className="btp-btn btp-btn-primary" onClick={() => setDetailDonation(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

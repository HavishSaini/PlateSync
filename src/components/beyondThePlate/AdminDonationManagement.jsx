import { useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faLayerGroup, faTriangleExclamation, faClock } from '@fortawesome/free-solid-svg-icons'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import {
  getActiveDonations,
  getCompletedDonations,
  getDonationRecords,
  getDonationTrends,
  getSurplusBatches,
} from '../../utils/donationStorage'
import { getAllPartners } from '../../utils/donationPartnerStorage'
import SurplusRegistrationSection from './SurplusRegistrationSection'
import DonationPartnersSection from './DonationPartnersSection'
import DiscoverNearbySection from './DiscoverNearbySection'
import SurplusAllocationSection from './SurplusAllocationSection'
import DonationHistorySection from './DonationHistorySection'
import AIDonationInsights from '../ai/AIDonationInsights'

const ADMIN_SECTIONS = [
  { key: 'overview', label: 'Overview' },
  { key: 'register', label: 'Register Surplus' },
  { key: 'active', label: 'Active Donations' },
  { key: 'partners', label: 'Donation Partners' },
  { key: 'discover', label: 'Discover Nearby' },
  { key: 'history', label: 'Donation History' },
]

export default function AdminDonationManagement({
  user,
  impactSummary,
  partnerCount = 0,
  refreshTick = 0,
  includeDemo = false,
  onChanged,
}) {
  const [activeSubTab, setActiveSubTab] = useState('overview')

  const batches = useMemo(
    () => getSurplusBatches(includeDemo),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick, includeDemo]
  )

  const allPartners = useMemo(
    () => getAllPartners(includeDemo),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick, includeDemo]
  )

  const activeDonations = useMemo(
    () => getActiveDonations(includeDemo),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick, includeDemo]
  )

  const completedDonations = useMemo(
    () => getCompletedDonations(includeDemo),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick, includeDemo]
  )

  const allDonations = useMemo(
    () => getDonationRecords(includeDemo),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick, includeDemo]
  )

  const weeklyTrends = useMemo(
    () => getDonationTrends(includeDemo, 'weekly'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick, includeDemo]
  )

  const overviewStats = useMemo(() => {
    const approved = batches.filter(b => b.computedStatus === 'Approved for Donation')
    const pending = batches.filter(b => b.computedStatus === 'Pending Assessment')
    const expired = batches.filter(b => b.computedStatus === 'Expired')
    const availableKg = approved.reduce((s, b) => s + (b.availableKg || 0), 0)
    const reservedKg = batches.reduce((s, b) => s + (b.reservedKg || 0), 0)
    const deliveredKg = batches.reduce((s, b) => s + (b.deliveredKg || 0), 0)
    const discardedKg = batches.reduce((s, b) => s + (b.discardedKg || 0), 0)
    const verifiedPartners = allPartners.filter(p => p.verificationStatus === 'Verified').length

    const nowMs = Date.now()
    const fourHoursMs = 4 * 60 * 60 * 1000
    const nearDeadlineBatches = approved.filter(b => {
      if ((b.availableKg || 0) <= 0 || !b.safeUseDeadline) return false
      const ms = new Date(b.safeUseDeadline).getTime()
      return !Number.isNaN(ms) && ms > nowMs && ms - nowMs <= fourHoursMs
    })
    const nearDeadlineDonations = activeDonations.filter(d => {
      if (!d.safeUseDeadline) return false
      const ms = new Date(d.safeUseDeadline).getTime()
      return !Number.isNaN(ms) && ms > nowMs && ms - nowMs <= fourHoursMs
    })

    return {
      totalBatches: batches.length,
      pendingCount: pending.length,
      expiredCount: expired.length,
      availableKg: +availableKg.toFixed(2),
      reservedKg: +reservedKg.toFixed(2),
      deliveredKg: +(impactSummary?.totalFoodRescuedKg ?? deliveredKg).toFixed(2),
      discardedKg: +discardedKg.toFixed(2),
      verifiedPartners,
      nearDeadlineBatches,
      nearDeadlineDonations,
    }
  }, [batches, allPartners, activeDonations, impactSummary])

  return (
    <section className="btp-container" style={{ paddingTop: 12 }}>
      <div className="btp-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <p className="btp-kicker">ADMINISTRATION · BEYOND THE PLATE</p>
            <h3>Donation Management</h3>
            <p className="btp-panel-sub">
              Hybrid partner discovery, rule-based matching, multi-partner surplus allocation, and donation lifecycle tracking.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {includeDemo && (
              <span className="btp-demo-pill">Demo Mode</span>
            )}
            <span className="btp-badge">
              <FontAwesomeIcon icon={faLayerGroup} />
              Phase 4 Active
            </span>
          </div>
        </div>

        <div className="btp-admin-tabs" role="tablist" aria-label="Donation management sections">
          {ADMIN_SECTIONS.map(sec => (
            <button
              key={sec.key}
              type="button"
              role="tab"
              aria-selected={activeSubTab === sec.key}
              className={`btp-admin-tab${activeSubTab === sec.key ? ' active' : ''}`}
              onClick={() => setActiveSubTab(sec.key)}
            >
              {sec.label}
            </button>
          ))}
        </div>

        {activeSubTab === 'overview' && (
          <div className="btp-admin-workspace" role="tabpanel">
            <div className="btp-kpi-grid" style={{ marginTop: 0 }}>
              <article className="btp-kpi-card">
                <small>Available Surplus</small>
                <strong>{overviewStats.availableKg} kg</strong>
                <span>{overviewStats.pendingCount} pending safety checks</span>
              </article>
              <article className="btp-kpi-card">
                <small>Reserved Qty</small>
                <strong>{overviewStats.reservedKg} kg</strong>
                <span>{activeDonations.length} active donations</span>
              </article>
              <article className="btp-kpi-card">
                <small>Confirmed Donated</small>
                <strong>{overviewStats.deliveredKg} kg</strong>
                <span>{completedDonations.length} completed deliveries</span>
              </article>
              <article className="btp-kpi-card">
                <small>Discarded Qty</small>
                <strong>{overviewStats.discardedKg} kg</strong>
                <span>{overviewStats.expiredCount} expired batches</span>
              </article>
              <article className="btp-kpi-card">
                <small>Verified Partners</small>
                <strong>{overviewStats.verifiedPartners || partnerCount}</strong>
                <span>{allPartners.length} total in directory</span>
              </article>
              <article className="btp-kpi-card">
                <small>Food Rescue Rate</small>
                <strong>
                  {impactSummary?.foodRescueRate !== null && impactSummary?.foodRescueRate !== undefined
                    ? `${impactSummary.foodRescueRate}%`
                    : 'N/A'}
                </strong>
                <span>Delivered vs. identified surplus</span>
              </article>
            </div>

            {(overviewStats.nearDeadlineBatches.length > 0 ||
              overviewStats.nearDeadlineDonations.length > 0 ||
              overviewStats.expiredCount > 0) && (
              <div className="notice" style={{ borderLeft: '4px solid #d97706' }}>
                <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginRight: 8, color: '#d97706' }} />
                <strong>Expiry &amp; Deadline Alerts:</strong>{' '}
                {overviewStats.nearDeadlineBatches.length > 0 && (
                  <span>
                    {overviewStats.nearDeadlineBatches.length} available batch(es) expire within 4 hours.{' '}
                  </span>
                )}
                {overviewStats.nearDeadlineDonations.length > 0 && (
                  <span>
                    {overviewStats.nearDeadlineDonations.length} active donation(s) approaching safe-use deadline.{' '}
                  </span>
                )}
                {overviewStats.expiredCount > 0 && (
                  <span>{overviewStats.expiredCount} batch(es) marked Expired and locked from allocation.</span>
                )}
              </div>
            )}

            <div className="btp-two-col-grid">
              <div className="btp-chart-wrap" style={{ marginTop: 0 }}>
                <h4 style={{ margin: '0 0 12px', fontSize: 15, color: 'var(--text-primary)' }}>
                  Weekly Donation Trends (kg Rescued)
                </h4>
                {weeklyTrends.length === 0 ? (
                  <div className="btp-empty" style={{ padding: '24px 12px' }}>
                    No completed deliveries yet to plot weekly trends.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={weeklyTrends} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                      <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                      <Tooltip />
                      <Bar dataKey="quantityKg" name="Rescued (kg)" fill="#10b981" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="btp-phase-box" style={{ marginTop: 0 }}>
                <h4>Recent Donation Activity</h4>
                {allDonations.length === 0 ? (
                  <p>No donation records yet. Register surplus and allocate to verified partners.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {allDonations.slice(0, 5).map(d => (
                      <div
                        key={d.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                          paddingBottom: 6,
                          borderBottom: '1px solid var(--border)',
                          fontSize: 13,
                        }}
                      >
                        <div>
                          <strong>{d.partnerName}</strong>{' '}
                          {d.source === 'demo' && <span className="btp-demo-pill">Demo</span>}
                          <div className="btp-subtext">
                            <FontAwesomeIcon icon={faClock} style={{ marginRight: 4 }} />
                            {d.mealDate} · {d.mealType} · {d.deliveredKg || d.quantityKg} kg
                          </div>
                        </div>
                        <span className={`btp-badge ${d.lifecycleStatus === 'Rejected' || d.lifecycleStatus === 'Cancelled' || d.lifecycleStatus === 'Expired' ? 'danger' : d.lifecycleStatus === 'Delivered' ? '' : 'pending'}`}>
                          {d.lifecycleStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button
                type="button"
                className="btp-btn btp-btn-primary"
                onClick={() => setActiveSubTab('register')}
              >
                Register Surplus Batch
              </button>
              <button
                type="button"
                className="btp-btn btp-btn-secondary"
                onClick={() => setActiveSubTab('active')}
              >
                Allocate &amp; Manage Donations
              </button>
              <button
                type="button"
                className="btp-btn btp-btn-secondary"
                onClick={() => setActiveSubTab('discover')}
              >
                Discover Nearby Organizations
              </button>
              <button
                type="button"
                className="btp-btn btp-btn-secondary"
                onClick={() => setActiveSubTab('history')}
              >
                View Full History
              </button>
            </div>

            <AIDonationInsights
              includeDemo={includeDemo}
              hasSurplusOrDonations={batches.length > 0 || allDonations.length > 0}
            />
          </div>
        )}

        {activeSubTab === 'register' && (
          <SurplusRegistrationSection user={user} batches={batches} onChanged={onChanged} />
        )}

        {activeSubTab === 'active' && (
          <SurplusAllocationSection
            user={user}
            batches={batches}
            partners={allPartners}
            activeDonations={activeDonations}
            completedDonations={completedDonations}
            onChanged={onChanged}
          />
        )}

        {activeSubTab === 'partners' && (
          <DonationPartnersSection user={user} partners={allPartners} onChanged={onChanged} />
        )}

        {activeSubTab === 'discover' && (
          <DiscoverNearbySection user={user} partners={allPartners} onChanged={onChanged} />
        )}

        {activeSubTab === 'history' && (
          <DonationHistorySection donations={allDonations} />
        )}
      </div>
    </section>
  )
}

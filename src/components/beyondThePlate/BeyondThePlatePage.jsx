import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faSeedling,
  faHandHoldingHeart,
  faArrowRight,
  faFlask,
} from '@fortawesome/free-solid-svg-icons'
import {
  ensureBeyondDemoSeeded,
  getCommunityImpactSummary,
  getCompletedDonations,
  getDonationDemoPrefs,
  getDonationTrends,
  getMealWiseContributionSummary,
  setDonationDemoPrefs,
} from '../../utils/donationStorage'
import { getPublicPartners } from '../../utils/donationPartnerStorage'
import BeyondHero from './BeyondHero'
import CommunityImpact from './CommunityImpact'
import RecentDonations from './RecentDonations'
import PartnerShowcase from './PartnerShowcase'
import AdminDonationManagement from './AdminDonationManagement'
import './BeyondThePlate.css'

const WORKFLOW_STEPS = [
  {
    num: 1,
    title: 'Students book meals',
    desc: 'Students confirm or cancel upcoming meals during the 45-minute pre-booking window.',
  },
  {
    num: 2,
    title: 'Demand forecasting plans prep',
    desc: 'Kitchen teams use confirmed bookings and historical attendance rates to size batches.',
  },
  {
    num: 3,
    title: 'Meal service is completed',
    desc: 'Serving concludes at the dining hall and counter attendance is finalized.',
  },
  {
    num: 4,
    title: 'Safe unserved surplus identified',
    desc: 'Wholesome, unserved food remaining in kitchen pans undergoes safety inspection.',
  },
  {
    num: 5,
    title: 'Suitable partners selected',
    desc: 'Verified nearby NGOs, orphanages, or community kitchens are matched by capacity.',
  },
  {
    num: 6,
    title: 'Food is safely transferred',
    desc: 'Surplus food is packed hygienically and handed over for timely community distribution.',
  },
  {
    num: 7,
    title: 'Community impact recorded',
    desc: 'Confirmed quantities and partner acknowledgements update PlateSync’s public impact.',
  },
]

export default function BeyondThePlatePage() {
  const user = useSelector((state) => state.auth.user)
  const [refreshTick, setRefreshTick] = useState(0)
  const [trendGranularity, setTrendGranularity] = useState('weekly')
  const [demoMode, setDemoMode] = useState(() => {
    const prefs = getDonationDemoPrefs()
    if (prefs.includeDemoData) {
      ensureBeyondDemoSeeded()
    }
    return Boolean(prefs.includeDemoData)
  })

  useEffect(() => {
    const handleSync = () => {
      const prefs = getDonationDemoPrefs()
      setDemoMode(Boolean(prefs.includeDemoData))
      setRefreshTick(t => t + 1)
    }
    window.addEventListener('plateSyncSurplusUpdate', handleSync)
    window.addEventListener('plateSyncPartnerUpdate', handleSync)
    window.addEventListener('storage', handleSync)
    return () => {
      window.removeEventListener('plateSyncSurplusUpdate', handleSync)
      window.removeEventListener('plateSyncPartnerUpdate', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [])

  const bumpRefresh = () => setRefreshTick(t => t + 1)

  const handleToggleDemoMode = () => {
    const next = !demoMode
    if (next) {
      ensureBeyondDemoSeeded()
    }
    setDonationDemoPrefs({ includeDemoData: next })
    setDemoMode(next)
    setRefreshTick(t => t + 1)
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const impactSummary = useMemo(() => getCommunityImpactSummary(demoMode), [refreshTick, demoMode])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const completedDonations = useMemo(() => getCompletedDonations(demoMode), [refreshTick, demoMode])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const publicPartners = useMemo(() => getPublicPartners(demoMode), [refreshTick, demoMode])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const trends = useMemo(() => getDonationTrends(demoMode, trendGranularity), [refreshTick, demoMode, trendGranularity])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mealSummary = useMemo(() => getMealWiseContributionSummary(demoMode), [refreshTick, demoMode])

  const isStudentOrAdmin = user?.role === 'student' || user?.role === 'admin'
  const isAdmin = user?.role === 'admin'

  return (
    <div className="btp-page">
      {/* 1. Hero Section */}
      <BeyondHero user={user} />

      {/* 2. Our Mission (Two Core Objectives) */}
      <section className="btp-band-alt">
        <div className="btp-container">
          <p className="btp-kicker">OUR MISSION</p>
          <h2 className="btp-section-title">Plan Better. Waste Less. Share More.</h2>
          <p className="btp-section-sub">
            PlateSync approaches campus food sustainability from two complementary directions:
            preventing avoidable overproduction first, and responsibly redistributing safe
            unserved surplus second.
          </p>

          <div className="btp-pillars-grid">
            <article className="btp-pillar-card">
              <span className="btp-visual-icon">
                <FontAwesomeIcon icon={faSeedling} />
              </span>
              <h3>1. Waste Less — Prevent Overproduction</h3>
              <p>
                Time-gated meal pre-booking, counter attendance tracking, and dynamic 10% safety
                buffers help mess kitchens cook accurate quantities so edible food is not
                over-prepared in the first place.
              </p>
            </article>

            <article className="btp-pillar-card">
              <span className="btp-visual-icon warm">
                <FontAwesomeIcon icon={faHandHoldingHeart} />
              </span>
              <h3>2. Share More — Redistribute Safe Surplus</h3>
              <p>
                Even with accurate forecasting, safe unserved food can remain after service.
                Beyond the Plate connects those verified surplus batches with NGOs, orphanages,
                old age homes, and community kitchens.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 3. How It Works (7-Step Workflow) */}
      <section id="btp-how-it-works" className="btp-container">
        <p className="btp-kicker">HOW IT WORKS</p>
        <h2 className="btp-section-title">From Campus Kitchen to Community Table</h2>
        <p className="btp-section-sub">
          A transparent seven-step workflow linking daily student bookings with safe surplus recovery.
        </p>

        <div className="btp-workflow-grid">
          {WORKFLOW_STEPS.map(step => (
            <article key={step.num} className="btp-step-card">
              <span className="btp-step-num">{step.num}</span>
              <h4>{step.title}</h4>
              <p>{step.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 4. Demo Mode Control & Public Community Impact KPIs */}
      <div className="btp-band-alt">
        <div className="btp-container" style={{ paddingBottom: 0 }}>
          <div className="btp-demo-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <FontAwesomeIcon icon={faFlask} style={{ color: '#d97706' }} />
              <span style={{ fontSize: 13.5, color: 'var(--text-primary)', fontWeight: 600 }}>
                {demoMode
                  ? 'Demonstration Mode Enabled — includes clearly labelled simulated surplus, partner, and donation records for academic preview.'
                  : 'Demonstration Mode Disabled — showing actual operational PlateSync records only.'}
              </span>
            </div>
            <button
              type="button"
              className={`btp-btn ${demoMode ? 'btp-btn-secondary' : 'btp-btn-primary'}`}
              onClick={handleToggleDemoMode}
            >
              {demoMode ? 'Disable Demo Mode' : 'Enable Demo Mode'}
            </button>
          </div>
        </div>
        <CommunityImpact summary={impactSummary} demoMode={demoMode} />
      </div>

      {/* 5. Recent Contributions & Community Partners */}
      <section className="btp-container">
        <div className="btp-two-col">
          <RecentDonations donations={completedDonations} />
          <PartnerShowcase partners={publicPartners} />
        </div>
      </section>

      {/* 6. Role-Based Student & Admin Impact Trends */}
      {isStudentOrAdmin && (
        <section className="btp-container" style={{ paddingTop: 0 }}>
          <div className="btp-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <p className="btp-kicker">STUDENT &amp; CAMPUS INSIGHTS</p>
                <h3>Community Impact Trends &amp; Responsible Booking</h3>
                <p className="btp-panel-sub">
                  When students confirm or cancel meals within the 45-minute window, kitchen teams
                  reduce unnecessary cooking—and any remaining safe surplus can be tracked for recovery.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <div className="btp-toggle-group" role="group" aria-label="Trend granularity">
                  <button
                    type="button"
                    className={`btp-btn ${trendGranularity === 'weekly' ? 'btp-btn-primary' : 'btp-btn-secondary'}`}
                    onClick={() => setTrendGranularity('weekly')}
                  >
                    Weekly
                  </button>
                  <button
                    type="button"
                    className={`btp-btn ${trendGranularity === 'monthly' ? 'btp-btn-primary' : 'btp-btn-secondary'}`}
                    onClick={() => setTrendGranularity('monthly')}
                  >
                    Monthly
                  </button>
                </div>
                <Link to="/dashboard" className="secondary-button">
                  Go to My Dashboard
                  <FontAwesomeIcon icon={faArrowRight} style={{ marginLeft: 8 }} />
                </Link>
              </div>
            </div>

            {trends.length === 0 ? (
              <div className="btp-empty">
                No historical donation trend data is available yet. Completed food recovery transfers will appear here as a timeline chart.
              </div>
            ) : (
              <div className="btp-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="date" stroke="var(--text-secondary)" fontSize={12} />
                    <YAxis stroke="var(--text-secondary)" fontSize={12} unit=" kg" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-card)',
                        border: '1px solid var(--border)',
                        borderRadius: '8px',
                        color: 'var(--text-primary)',
                        fontSize: '12.5px',
                      }}
                    />
                    <Bar dataKey="quantityKg" name="Rescued (kg)" fill="#138052" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div style={{ marginTop: 22 }}>
              <h4 style={{ margin: '0 0 10px', fontSize: 15, color: 'var(--text-primary)' }}>
                Meal-wise Contribution Summary
              </h4>
              <div className="btp-kpi-grid" style={{ marginTop: 0 }}>
                {mealSummary.map(row => (
                  <article key={row.mealType} className="btp-kpi-card">
                    <small>{row.mealType}</small>
                    <strong>{row.quantityKg} kg</strong>
                    <span>{row.count} completed donation(s)</span>
                  </article>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 22 }}>
              <h4 style={{ margin: '0 0 10px', fontSize: 15, color: 'var(--text-primary)' }}>
                Completed Donation History ({completedDonations.length})
              </h4>
              {completedDonations.length === 0 ? (
                <div className="btp-empty">
                  No completed donations recorded yet.
                </div>
              ) : (
                <div className="btp-table-wrap">
                  <table className="btp-table">
                    <thead>
                      <tr>
                        <th>Meal Date &amp; Type</th>
                        <th>Recipient Organization</th>
                        <th>Category</th>
                        <th>Rescued Qty</th>
                        <th>Items</th>
                      </tr>
                    </thead>
                    <tbody>
                      {completedDonations.slice(0, 12).map(d => (
                        <tr key={d.id}>
                          <td>
                            <strong>{d.mealDate}</strong>
                            <span className="btp-subtext">{d.mealType}</span>
                          </td>
                          <td>
                            <strong>{d.partnerName}</strong>{' '}
                            {d.source === 'demo' && <span className="btp-demo-pill">Demo</span>}
                          </td>
                          <td>{d.partnerCategory}</td>
                          <td><strong>{d.deliveredKg || d.quantityKg} kg</strong></td>
                          <td>
                            {Array.isArray(d.items) && d.items.length > 0
                              ? d.items.map(i => `${i.foodName} (${i.deliveredKg || i.allocatedKg} kg)`).join(', ')
                              : 'Surplus meal items'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 7. Admin-Only Donation Management Layout (Phase 4) */}
      {isAdmin && (
        <AdminDonationManagement
          user={user}
          impactSummary={impactSummary}
          partnerCount={publicPartners.length}
          refreshTick={refreshTick}
          includeDemo={demoMode}
          onChanged={bumpRefresh}
        />
      )}
    </div>
  )
}

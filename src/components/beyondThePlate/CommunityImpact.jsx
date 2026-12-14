import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons'

export default function CommunityImpact({ summary, demoMode = false }) {
  const safe = summary || {
    totalFoodRescuedKg: 0,
    estimatedMealEquivalents: 0,
    completedDonationsCount: 0,
    participatingOrganizations: 0,
    foodRescueRate: null,
    hasData: false,
  }

  return (
    <section className="btp-container">
      <div className="btp-section-header-row" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <p className="btp-kicker">COMMUNITY IMPACT</p>
          <h2 className="btp-section-title">Measured Food Recovery</h2>
        </div>
        {demoMode && (
          <span className="btp-demo-pill" title="Includes academic demonstration records">
            Demo Mode Active
          </span>
        )}
      </div>
      <p className="btp-section-sub">
        {demoMode
          ? 'Showing combined operational and clearly labelled demonstration records. Disable Demo Mode above to view actual records only.'
          : 'All figures below are computed strictly from verified donation and surplus records stored in PlateSync.'}
      </p>

      <div className="btp-kpi-grid">
        <article className="btp-kpi-card">
          <small>Total Food Rescued</small>
          <strong>{safe.totalFoodRescuedKg} kg</strong>
          <span>Confirmed delivered surplus</span>
        </article>

        <article className="btp-kpi-card">
          <small>Est. Meal Equivalents</small>
          <strong>{safe.estimatedMealEquivalents.toLocaleString()}</strong>
          <span>Est. at 0.4 kg per meal (not verified people fed)</span>
        </article>

        <article className="btp-kpi-card">
          <small>Completed Donations</small>
          <strong>{safe.completedDonationsCount}</strong>
          <span>Delivered &amp; acknowledged</span>
        </article>

        <article className="btp-kpi-card">
          <small>Participating Orgs</small>
          <strong>{safe.participatingOrganizations}</strong>
          <span>Verified community partners</span>
        </article>

        <article className="btp-kpi-card">
          <small>Food Rescue Rate</small>
          <strong>{safe.foodRescueRate !== null ? `${safe.foodRescueRate}%` : 'N/A'}</strong>
          <span>Rescued vs. identified surplus</span>
        </article>
      </div>

      {!safe.hasData && (
        <div className="notice" style={{ marginTop: 18 }}>
          <FontAwesomeIcon icon={faCircleInfo} style={{ marginRight: 7 }} />
          No completed surplus donations have been recorded yet. Impact metrics will update automatically as food recovery batches are logged in future phases.
        </div>
      )}
    </section>
  )
}

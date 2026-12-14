import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faHandHoldingHeart,
  faSeedling,
  faShieldHeart,
  faArrowDown,
  faArrowRight,
} from '@fortawesome/free-solid-svg-icons'

export default function BeyondHero({ user }) {
  return (
    <section className="btp-hero">
      <div className="btp-container">
        <div className="btp-hero-grid">
          <div>
            <span className="btp-mission-pill">
              <FontAwesomeIcon icon={faSeedling} />
              Plan Better. Waste Less. Share More.
            </span>
            <p className="btp-kicker">PLATESYNC INITIATIVE · BEYOND THE PLATE</p>
            <h1 className="btp-hero-title">Beyond the Plate</h1>
            <p className="btp-hero-tagline">Good food deserves a second chance.</p>
            <p className="btp-hero-desc">
              PlateSync pairs smart demand forecasting with responsible community food recovery —
              ensuring safe, unserved hostel surplus reaches verified NGOs, orphanages, old age
              homes, and community kitchens instead of the waste bin.
            </p>
            <div className="btp-hero-actions">
              <a href="#btp-how-it-works" className="primary-button">
                How It Works
                <FontAwesomeIcon icon={faArrowDown} style={{ marginLeft: 8 }} />
              </a>
              <Link to={user ? '/dashboard' : '/login'} className="secondary-button">
                {user ? 'Open My Dashboard' : 'Join PlateSync'}
                <FontAwesomeIcon icon={faArrowRight} style={{ marginLeft: 8 }} />
              </Link>
            </div>
          </div>

          <div className="btp-hero-visual" aria-label="Beyond the Plate core pillars">
            <div className="btp-visual-badge-row">
              <div className="btp-visual-card">
                <span className="btp-visual-icon">
                  <FontAwesomeIcon icon={faSeedling} />
                </span>
                <strong>Waste Less</strong>
                <span>
                  45-minute pre-booking &amp; attendance analytics help kitchens cook right-sized batches.
                </span>
              </div>

              <div className="btp-visual-card">
                <span className="btp-visual-icon warm">
                  <FontAwesomeIcon icon={faHandHoldingHeart} />
                </span>
                <strong>Share More</strong>
                <span>
                  Safe, unserved surplus is matched with verified local food recovery organizations.
                </span>
              </div>
            </div>

            <div className="btp-visual-footer">
              <FontAwesomeIcon icon={faShieldHeart} style={{ color: 'var(--accent)' }} />
              <span>
                Built with food-safety checks, transparent tracking, and dignity-first community distribution.
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

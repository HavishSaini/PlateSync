import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faShieldHalved } from '@fortawesome/free-solid-svg-icons'

export default function PartnerShowcase({ partners = [] }) {
  return (
    <div className="btp-panel">
      <div>
        <h3>Community Partners</h3>
        <p className="btp-panel-sub">
          Verified local food recovery organizations, NGOs, and community kitchens.
        </p>
      </div>

      {partners.length === 0 ? (
        <div className="btp-empty">
          No verified community partners are publicly listed yet. Verified organizations added by mess administrators will appear here without exposing private contact details.
        </div>
      ) : (
        <div className="btp-list">
          {partners.map(partner => (
            <div key={partner.id} className="btp-list-card">
              <div>
                <strong>{partner.name}</strong>
                <span>
                  {partner.category}
                  {partner.area || partner.city
                    ? ` · ${[partner.area, partner.city].filter(Boolean).join(', ')}`
                    : ''}
                </span>
                {partner.publicSummary && (
                  <span style={{ marginTop: 4 }}>{partner.publicSummary}</span>
                )}
              </div>
              <span className="btp-badge">
                <FontAwesomeIcon icon={faShieldHalved} />
                Verified
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

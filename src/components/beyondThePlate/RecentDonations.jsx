export default function RecentDonations({ donations = [] }) {
  return (
    <div className="btp-panel">
      <div>
        <h3>Recent Contributions</h3>
        <p className="btp-panel-sub">
          Confirmed surplus food transfers to verified community organizations.
        </p>
      </div>

      {donations.length === 0 ? (
        <div className="btp-empty">
          No completed donations recorded yet. Confirmed transfers will appear here with partner category, date, meal type, and rescued quantity.
        </div>
      ) : (
        <div className="btp-list">
          {donations.slice(0, 6).map(item => (
            <div key={item.id} className="btp-list-card">
              <div>
                <strong>{item.partnerName}</strong>
                <span>
                  {item.partnerCategory} · {item.mealDate} · {item.mealType}
                </span>
              </div>
              <span className="btp-badge">{item.quantityKg} kg donated</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

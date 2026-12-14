import { useEffect, useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faStar,
  faComments,
  faThumbsUp,
  faThumbsDown,
  faUsers,
  faAward,
  faCircleInfo,
  faDatabase,
  faTrash,
  faMagnifyingGlass,
} from '@fortawesome/free-solid-svg-icons'
import {
  MEAL_TYPES,
  getAttendanceLogs,
  toLocalDateStr,
} from '../../utils/analyticsStorage'
import { getReportDateBounds } from '../../utils/reportData'
import {
  calculateAverageRatings,
  calculateFeedbackParticipation,
  calculateFeedbackTrends,
  calculateMealWiseFeedback,
  calculateRatingDistribution,
  clearDemoFeedback,
  getFeedbackByDateRange,
  seedDemoFeedback,
} from '../../utils/feedbackStorage'
import { useToast } from '../../context/ToastContext'
import FeedbackStarRating from './FeedbackStarRating'
import AIFeedbackInsights from '../ai/AIFeedbackInsights'
import './Feedback.css'

const RANGE_OPTIONS = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'custom', label: 'Custom date range' },
]

const SENTIMENT_COLORS = ['#138052', '#64748B', '#DC2626']

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: '8px',
  color: 'var(--text-primary)',
  fontSize: '12.5px',
}

export default function AdminFeedbackView() {
  const { addToast } = useToast()
  const todayStr = toLocalDateStr(new Date())
  const sevenDaysAgo = (() => {
    const d = new Date()
    d.setDate(d.getDate() - 6)
    return toLocalDateStr(d)
  })()

  const [tick, setTick] = useState(0)
  const [rangeKey, setRangeKey] = useState('30d')
  const [customStart, setCustomStart] = useState(sevenDaysAgo)
  const [customEnd, setCustomEnd] = useState(todayStr)
  const [mealFilter, setMealFilter] = useState('All')
  const [ratingFilter, setRatingFilter] = useState('All')
  const [sentimentFilter, setSentimentFilter] = useState('All')
  const [writtenOnly, setWrittenOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [includeDemo, setIncludeDemo] = useState(false)

  useEffect(() => {
    const handleSync = () => setTick(t => t + 1)
    window.addEventListener('plateSyncFeedbackUpdate', handleSync)
    window.addEventListener('storage', handleSync)
    return () => {
      window.removeEventListener('plateSyncFeedbackUpdate', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [])

  const bounds = useMemo(
    () => getReportDateBounds(rangeKey, customStart, customEnd),
    [rangeKey, customStart, customEnd]
  )

  const filteredFeedback = useMemo(() => {
    const list = getFeedbackByDateRange({
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      includeDemo,
    })

    const q = search.trim().toLowerCase()
    return list.filter(fb => {
      if (mealFilter !== 'All' && fb.mealId !== mealFilter.toLowerCase()) return false
      if (ratingFilter !== 'All' && fb.overallRating !== Number(ratingFilter)) return false
      if (sentimentFilter === 'Positive' && fb.overallRating < 4) return false
      if (sentimentFilter === 'Neutral' && fb.overallRating !== 3) return false
      if (sentimentFilter === 'Negative' && fb.overallRating > 2) return false
      if (writtenOnly && !fb.comment.trim()) return false
      if (q) {
        const hay = `${fb.mealId} ${fb.mealDate} ${fb.menuSnapshot} ${fb.comment}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds, includeDemo, mealFilter, ratingFilter, sentimentFilter, writtenOnly, search, tick])

  const filteredAttendanceLogs = useMemo(() => {
    return getAttendanceLogs().filter(l => {
      if (l.date < bounds.startDate || l.date > bounds.endDate) return false
      if (mealFilter !== 'All' && l.mealId !== mealFilter.toLowerCase()) return false
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds, mealFilter, tick])

  const avgStats = useMemo(() => calculateAverageRatings(filteredFeedback), [filteredFeedback])
  const distStats = useMemo(() => calculateRatingDistribution(filteredFeedback), [filteredFeedback])
  const mealStats = useMemo(() => calculateMealWiseFeedback(filteredFeedback), [filteredFeedback])
  const trendData = useMemo(() => calculateFeedbackTrends(filteredFeedback), [filteredFeedback])
  const participation = useMemo(
    () =>
      calculateFeedbackParticipation({
        feedbackList: filteredFeedback.filter(f => f.source !== 'demo'),
        attendanceLogs: filteredAttendanceLogs,
      }),
    [filteredFeedback, filteredAttendanceLogs]
  )

  const sentimentPieData = [
    { name: 'Positive (4–5★)', value: distStats.positiveCount },
    { name: 'Neutral (3★)', value: distStats.neutralCount },
    { name: 'Negative (1–2★)', value: distStats.negativeCount },
  ].filter(s => s.value > 0)

  const handleSeedDemo = () => {
    const res = seedDemoFeedback()
    if (!res.success) {
      addToast({ message: res.error, type: 'info' })
    } else {
      setIncludeDemo(true)
      addToast({ message: `Loaded ${res.count} demonstration feedback records.`, type: 'success' })
    }
  }

  const handleClearDemo = () => {
    clearDemoFeedback()
    setIncludeDemo(false)
    addToast({ message: 'Cleared demonstration feedback records.', type: 'info' })
  }

  return (
    <div className="fb-section">
      {/* Header Toolbar */}
      <div className="fb-toolbar">
        <div className="fb-toolbar-left">
          <p className="section-label">MESS ADMIN · MEAL FEEDBACK &amp; RATINGS</p>
          <h2>Student Satisfaction &amp; Meal Quality</h2>
          <p>Showing feedback for <strong>{bounds.label}</strong></p>
        </div>
        <div className="fb-toolbar-actions">
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              fontSize: 12.5,
              fontWeight: 700,
              color: 'var(--text-primary)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={includeDemo}
              onChange={e => setIncludeDemo(e.target.checked)}
              style={{ accentColor: 'var(--accent)' }}
            />
            <span>Include demonstration data</span>
          </label>
          <button type="button" className="fb-btn fb-btn-secondary" onClick={handleSeedDemo}>
            <FontAwesomeIcon icon={faDatabase} />
            Load Demo Feedback
          </button>
          {includeDemo && (
            <button type="button" className="fb-btn fb-btn-secondary" onClick={handleClearDemo}>
              <FontAwesomeIcon icon={faTrash} />
              Clear Demo
            </button>
          )}
        </div>
      </div>

      {/* Privacy Notice */}
      <div className="fb-notice">
        <FontAwesomeIcon icon={faCircleInfo} style={{ marginTop: 2 }} />
        <span>
          Student names, emails, and roll numbers are hidden from the admin feedback view. Note: Because PlateSync uses frontend-only browser storage, this provides interface-level identity hiding rather than cryptographic anonymity.
        </span>
      </div>

      {/* 7 KPI Cards */}
      <div className="fb-kpi-grid">
        <div className="fb-kpi-card">
          <small>Average Overall Rating</small>
          <strong className="amber">
            {avgStats.overallAvg !== null ? `${avgStats.overallAvg} / 5` : 'N/A'}
          </strong>
          <span>
            <FontAwesomeIcon icon={faStar} style={{ color: '#f59e0b', marginRight: 4 }} />
            Explicit overall rating
          </span>
        </div>

        <div className="fb-kpi-card">
          <small>Total Submissions</small>
          <strong>{avgStats.count}</strong>
          <span>
            <FontAwesomeIcon icon={faComments} style={{ marginRight: 4 }} />
            Matching selected filters
          </span>
        </div>

        <div className="fb-kpi-card">
          <small>Positive Feedback (4–5★)</small>
          <strong>{distStats.positivePercent !== null ? `${distStats.positivePercent}%` : 'N/A'}</strong>
          <span>
            <FontAwesomeIcon icon={faThumbsUp} style={{ marginRight: 4 }} />
            {distStats.positiveCount} review(s)
          </span>
        </div>

        <div className="fb-kpi-card">
          <small>Negative Feedback (1–2★)</small>
          <strong className={distStats.negativeCount > 0 ? 'danger' : ''}>
            {distStats.negativePercent !== null ? `${distStats.negativePercent}%` : 'N/A'}
          </strong>
          <span>
            <FontAwesomeIcon icon={faThumbsDown} style={{ marginRight: 4 }} />
            {distStats.negativeCount} review(s)
          </span>
        </div>

        <div className="fb-kpi-card">
          <small>Participation Rate</small>
          <strong>
            {participation.participationRate !== null ? `${participation.participationRate}%` : 'N/A'}
          </strong>
          <span>
            <FontAwesomeIcon icon={faUsers} style={{ marginRight: 4 }} />
            {participation.feedbackCount} / {participation.attendedCount} attended
          </span>
        </div>

        <div className="fb-kpi-card">
          <small>Highest-Rated Meal</small>
          <strong>
            {mealStats.highestRatedMeal ? mealStats.highestRatedMeal.mealName : 'N/A'}
          </strong>
          <span>
            <FontAwesomeIcon icon={faAward} style={{ marginRight: 4 }} />
            {mealStats.highestRatedMeal
              ? `${mealStats.highestRatedMeal.overallAvg}★ (${mealStats.highestRatedMeal.count} reviews)`
              : 'Insufficient data'}
          </span>
        </div>

        <div className="fb-kpi-card">
          <small>Lowest-Rated Meal</small>
          <strong className="amber">
            {mealStats.lowestRatedMeal ? mealStats.lowestRatedMeal.mealName : 'N/A'}
          </strong>
          <span>
            {mealStats.lowestRatedMeal
              ? `${mealStats.lowestRatedMeal.overallAvg}★ (${mealStats.lowestRatedMeal.count} reviews)`
              : 'Insufficient data'}
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="fb-card">
        <div className="fb-filter-grid">
          <div className="fb-field">
            <label htmlFor="afb-range">Date Range</label>
            <select
              id="afb-range"
              className="fb-select"
              value={rangeKey}
              onChange={e => setRangeKey(e.target.value)}
            >
              {RANGE_OPTIONS.map(r => (
                <option key={r.key} value={r.key}>{r.label}</option>
              ))}
            </select>
          </div>

          {rangeKey === 'custom' && (
            <>
              <div className="fb-field">
                <label htmlFor="afb-start">Start Date</label>
                <input
                  id="afb-start"
                  type="date"
                  className="fb-input"
                  value={customStart}
                  onChange={e => setCustomStart(e.target.value)}
                />
              </div>
              <div className="fb-field">
                <label htmlFor="afb-end">End Date</label>
                <input
                  id="afb-end"
                  type="date"
                  className="fb-input"
                  value={customEnd}
                  onChange={e => setCustomEnd(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="fb-field">
            <label htmlFor="afb-meal">Meal</label>
            <select
              id="afb-meal"
              className="fb-select"
              value={mealFilter}
              onChange={e => setMealFilter(e.target.value)}
            >
              <option value="All">All Meals</option>
              {MEAL_TYPES.map(m => (
                <option key={m.id} value={m.name}>{m.name}</option>
              ))}
            </select>
          </div>

          <div className="fb-field">
            <label htmlFor="afb-rating">Star Rating</label>
            <select
              id="afb-rating"
              className="fb-select"
              value={ratingFilter}
              onChange={e => setRatingFilter(e.target.value)}
            >
              <option value="All">All Ratings</option>
              {[5, 4, 3, 2, 1].map(s => (
                <option key={s} value={String(s)}>{s} Star{s > 1 ? 's' : ''}</option>
              ))}
            </select>
          </div>

          <div className="fb-field">
            <label htmlFor="afb-sentiment">Sentiment</label>
            <select
              id="afb-sentiment"
              className="fb-select"
              value={sentimentFilter}
              onChange={e => setSentimentFilter(e.target.value)}
            >
              <option value="All">All Sentiments</option>
              <option value="Positive">Positive (4–5★)</option>
              <option value="Neutral">Neutral (3★)</option>
              <option value="Negative">Negative (1–2★)</option>
            </select>
          </div>

          <div className="fb-field">
            <label htmlFor="afb-search">Search Comments / Menu</label>
            <div style={{ position: 'relative' }}>
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                style={{ position: 'absolute', left: 10, top: 11, fontSize: 12, color: 'var(--text-secondary)' }}
              />
              <input
                id="afb-search"
                className="fb-input"
                style={{ paddingLeft: 30 }}
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search feedback..."
              />
            </div>
          </div>

          <div className="fb-field" style={{ justifyContent: 'flex-end' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', paddingBottom: 8 }}>
              <input
                type="checkbox"
                checked={writtenOnly}
                onChange={e => setWrittenOnly(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>Written feedback only</span>
            </label>
          </div>
        </div>
      </div>

      <AIFeedbackInsights
        startDate={bounds.startDate}
        endDate={bounds.endDate}
        rangeLabel={bounds.label}
        mealFilter={mealFilter}
        ratingFilter={ratingFilter}
        sentimentFilter={sentimentFilter}
        includeDemo={includeDemo}
        feedbackCount={filteredFeedback.length}
      />

      {/* 6 Feedback Charts */}
      {filteredFeedback.length === 0 ? (
        <div className="fb-card">
          <div className="fb-empty">
            No feedback records match the selected filters. Charts and summaries will populate once students submit ratings or when demonstration data is enabled.
          </div>
        </div>
      ) : (
        <div className="fb-charts-grid">
          {/* 1. Overall Satisfaction Trend */}
          <div className="fb-card">
            <div className="fb-card-header">
              <div>
                <h3>Overall Satisfaction Trend</h3>
                <p>Daily average overall rating over time</p>
              </div>
            </div>
            <div className="fb-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
                  <YAxis domain={[0, 5]} stroke="var(--text-secondary)" fontSize={12} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line type="monotone" dataKey="overallAvg" name="Avg Rating" stroke="#138052" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 2. Meal-Wise Average Rating */}
          <div className="fb-card">
            <div className="fb-card-header">
              <div>
                <h3>Meal-Wise Average Rating</h3>
                <p>Comparison across meals with review counts</p>
              </div>
            </div>
            <div className="fb-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mealStats.meals}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="mealName" stroke="var(--text-secondary)" fontSize={12} />
                  <YAxis domain={[0, 5]} stroke="var(--text-secondary)" fontSize={12} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val, _name, props) => [`${val}★ (${props.payload.count} reviews)`, 'Avg Rating']}
                  />
                  <Bar dataKey="overallAvg" name="Avg Rating" fill="#138052" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 3. Category-Wise Averages */}
          <div className="fb-card">
            <div className="fb-card-header">
              <div>
                <h3>Category-Wise Rating Comparison</h3>
                <p>Taste, Food Quality, Hygiene, and Portion Size</p>
              </div>
            </div>
            <div className="fb-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={avgStats.categoryAverages}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="category" stroke="var(--text-secondary)" fontSize={12} />
                  <YAxis domain={[0, 5]} stroke="var(--text-secondary)" fontSize={12} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="avg" name="Category Avg" fill="#D97706" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 4. 1-5 Star Distribution */}
          <div className="fb-card">
            <div className="fb-card-header">
              <div>
                <h3>Rating Distribution (1–5 Stars)</h3>
                <p>Count of submissions per overall star rating</p>
              </div>
            </div>
            <div className="fb-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distStats.stars}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
                  <YAxis allowDecimals={false} stroke="var(--text-secondary)" fontSize={12} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" name="Submissions" fill="#36B887" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 5. Submission Volume Trend */}
          <div className="fb-card">
            <div className="fb-card-header">
              <div>
                <h3>Feedback Submission Trend</h3>
                <p>Daily feedback volume across selected period</p>
              </div>
            </div>
            <div className="fb-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
                  <YAxis allowDecimals={false} stroke="var(--text-secondary)" fontSize={12} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="count" name="Reviews" fill="#64748B" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 6. Positive / Neutral / Negative Distribution */}
          <div className="fb-card">
            <div className="fb-card-header">
              <div>
                <h3>Sentiment Distribution</h3>
                <p>Positive (4–5★), Neutral (3★), and Negative (1–2★)</p>
              </div>
            </div>
            <div className="fb-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sentimentPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {sentimentPieData.map((entry, idx) => (
                      <Cell key={entry.name} fill={SENTIMENT_COLORS[idx % SENTIMENT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Individual Feedback Records (Read-Only, PII Hidden) */}
      <div className="fb-card">
        <div className="fb-card-header">
          <div>
            <h3>Submitted Feedback Records ({filteredFeedback.length})</h3>
            <p>Read-only student reviews with student identities hidden.</p>
          </div>
        </div>

        {filteredFeedback.length === 0 ? (
          <div className="fb-empty">No feedback records available for the selected filters.</div>
        ) : (
          <div className="fb-table-wrap">
            <table className="fb-table">
              <thead>
                <tr>
                  <th>Meal Date</th>
                  <th>Meal Type</th>
                  <th>Overall Rating</th>
                  <th>Category Ratings (T/Q/H/P)</th>
                  <th>Written Feedback</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {filteredFeedback.map(fb => (
                  <tr key={fb.id}>
                    <td>
                      <strong>{fb.mealDate}</strong>
                      {fb.source === 'demo' && (
                        <div>
                          <span className="fb-badge pending" style={{ marginTop: 4 }}>Demo</span>
                        </div>
                      )}
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>
                      <strong>{fb.mealId}</strong>
                      {fb.menuSnapshot && (
                        <div style={{ fontSize: 11.5, marginTop: 2 }}>{fb.menuSnapshot}</div>
                      )}
                    </td>
                    <td>
                      <FeedbackStarRating value={fb.overallRating} readOnly />
                      <div style={{ fontSize: 11.5, marginTop: 2 }}>{fb.overallRating} / 5</div>
                    </td>
                    <td>
                      Taste: {fb.tasteRating}★ · Quality: {fb.foodQualityRating}★
                      <br />
                      Hygiene: {fb.hygieneRating}★ · Portion: {fb.portionSizeRating}★
                    </td>
                    <td style={{ maxWidth: 280 }}>
                      {fb.comment || <span style={{ fontStyle: 'italic' }}>No written comment</span>}
                    </td>
                    <td>{new Date(fb.createdAt).toLocaleString()}</td>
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

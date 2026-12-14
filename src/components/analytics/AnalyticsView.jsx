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
  faChartLine,
  faUtensils,
  faRecycle,
  faLeaf,
  faPlus,
  faTrash,
  faCircleInfo,
  faTriangleExclamation,
  faCheck,
  faUsers,
  faAward,
  faRotateRight,
} from '@fortawesome/free-solid-svg-icons'
import {
  MEAL_TYPES,
  toLocalDateStr,
  getAnalyticsPrefs,
  saveAnalyticsPrefs,
  getWasteRecords,
  addWasteRecord,
  deleteWasteRecord,
  getDailySessions,
  getAttendanceLogs,
  resetDemoAnalyticsData,
  getDateRangeBounds,
  filterRecordsByDateRange,
  calculateAnalyticsKPIs,
  calculateMealPerformance,
  calculateWasteAnalytics,
  calculateHistoricalTrends,
  calculateSustainabilityMetrics,
  calculateBeyondAnalyticsIntegration,
} from '../../utils/analyticsStorage'
import { getAllBookings } from '../../utils/bookingStorage'
import AIAnalyticsInsights from '../ai/AIAnalyticsInsights'
import {
  getFeedbackByDateRange,
  calculateAverageRatings,
  calculateMealWiseFeedback,
  calculateFeedbackParticipation,
  calculateFeedbackTrends,
} from '../../utils/feedbackStorage'
import './AnalyticsView.css'

const RANGE_OPTIONS = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'month', label: 'This month' },
  { key: 'custom', label: 'Custom' },
]

const CHART_COLORS = {
  emerald: '#138052',
  emeraldLight: '#36B887',
  amber: '#D97706',
  slate: '#64748B',
  red: '#DC2626',
}

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: '8px',
  color: 'var(--text-primary)',
  fontSize: '12.5px',
}

export default function AnalyticsView({ user }) {
  const todayStr = toLocalDateStr(new Date())
  const [rangeKey, setRangeKey] = useState('7d')
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 6)
    return toLocalDateStr(d)
  })
  const [customEnd, setCustomEnd] = useState(todayStr)
  const [includeDemoData, setIncludeDemoData] = useState(
    () => getAnalyticsPrefs().includeDemoData
  )
  const [trendGranularity, setTrendGranularity] = useState('daily')
  const [refreshTick, setRefreshTick] = useState(0)

  // Waste Entry Form State
  const [wasteMealId, setWasteMealId] = useState('lunch')
  const [wasteDate, setWasteDate] = useState(todayStr)
  const [cookedInput, setCookedInput] = useState('')
  const [wastedInput, setWastedInput] = useState('')
  const [notesInput, setNotesInput] = useState('')
  const [formError, setFormError] = useState('')
  const [formSuccess, setFormSuccess] = useState('')

  useEffect(() => {
    const handleSync = () => setRefreshTick(t => t + 1)
    window.addEventListener('plateSyncAnalyticsUpdate', handleSync)
    window.addEventListener('plateSyncBookingUpdate', handleSync)
    window.addEventListener('plateSyncFeedbackUpdate', handleSync)
    window.addEventListener('plateSyncSurplusUpdate', handleSync)
    window.addEventListener('storage', handleSync)
    return () => {
      window.removeEventListener('plateSyncAnalyticsUpdate', handleSync)
      window.removeEventListener('plateSyncBookingUpdate', handleSync)
      window.removeEventListener('plateSyncFeedbackUpdate', handleSync)
      window.removeEventListener('plateSyncSurplusUpdate', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [])

  const handleToggleDemo = (checked) => {
    setIncludeDemoData(checked)
    saveAnalyticsPrefs({ includeDemoData: checked })
  }

  const handleResetDemo = () => {
    resetDemoAnalyticsData()
    setRefreshTick(t => t + 1)
  }

  // Load and filter datasets
  const allSessions = useMemo(
    () => getDailySessions(includeDemoData),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [includeDemoData, refreshTick]
  )
  const allWasteRecords = useMemo(
    () => getWasteRecords(includeDemoData),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [includeDemoData, refreshTick]
  )

  const rangeBounds = useMemo(
    () => getDateRangeBounds(rangeKey, customStart, customEnd),
    [rangeKey, customStart, customEnd]
  )

  const filteredSessions = useMemo(
    () => filterRecordsByDateRange(allSessions, rangeKey, customStart, customEnd),
    [allSessions, rangeKey, customStart, customEnd]
  )
  const filteredWaste = useMemo(
    () => filterRecordsByDateRange(allWasteRecords, rangeKey, customStart, customEnd),
    [allWasteRecords, rangeKey, customStart, customEnd]
  )

  const filteredBookings = useMemo(
    () =>
      getAllBookings().filter(
        b => b.mealDate >= rangeBounds.startDate && b.mealDate <= rangeBounds.endDate
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rangeBounds, refreshTick]
  )
  const filteredAttendanceLogs = useMemo(
    () =>
      filterRecordsByDateRange(getAttendanceLogs(), rangeKey, customStart, customEnd),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rangeKey, customStart, customEnd, refreshTick]
  )

  // Derived Analytics
  const kpis = useMemo(
    () =>
      calculateAnalyticsKPIs({
        sessions: filteredSessions,
        wasteRecords: filteredWaste,
        bookings: filteredBookings,
        attendanceLogs: filteredAttendanceLogs,
        includeDemoData,
      }),
    [filteredSessions, filteredWaste, filteredBookings, filteredAttendanceLogs, includeDemoData]
  )
  const mealPerf = useMemo(
    () => calculateMealPerformance(filteredSessions),
    [filteredSessions]
  )
  const wasteStats = useMemo(
    () => calculateWasteAnalytics(filteredWaste),
    [filteredWaste]
  )
  const historicalTrends = useMemo(
    () => calculateHistoricalTrends({ sessions: filteredSessions, wasteRecords: filteredWaste }),
    [filteredSessions, filteredWaste]
  )
  const beyondMetrics = useMemo(
    () =>
      calculateBeyondAnalyticsIntegration({
        wasteRecords: filteredWaste,
        startDate: rangeBounds.startDate,
        endDate: rangeBounds.endDate,
        includeDemoData,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filteredWaste, rangeBounds.startDate, rangeBounds.endDate, includeDemoData, refreshTick]
  )
  const sustainability = useMemo(
    () => calculateSustainabilityMetrics({ wasteRecords: filteredWaste, beyondMetrics }),
    [filteredWaste, beyondMetrics]
  )

  const feedbackMetrics = useMemo(() => {
    const list = getFeedbackByDateRange({
      startDate: rangeBounds.startDate,
      endDate: rangeBounds.endDate,
      includeDemo: includeDemoData,
    })
    const avg = calculateAverageRatings(list)
    const mealWise = calculateMealWiseFeedback(list)
    const trends = calculateFeedbackTrends(list)
    const participation = calculateFeedbackParticipation({
      feedbackList: list.filter(f => f.source !== 'demo'),
      attendanceLogs: filteredAttendanceLogs,
    })
    return { list, avg, mealWise, trends, participation }
  }, [rangeBounds, includeDemoData, filteredAttendanceLogs])

  // Live preview for waste form
  const formPreview = useMemo(() => {
    const c = Number(cookedInput)
    const w = Number(wastedInput)
    if (
      cookedInput === '' ||
      wastedInput === '' ||
      !Number.isFinite(c) ||
      !Number.isFinite(w) ||
      c < 0 ||
      w < 0 ||
      w > c
    ) {
      return null
    }
    const consumed = +(c - w).toFixed(2)
    const wastePct = c > 0 ? +((w / c) * 100).toFixed(1) : 0
    const utilPct = c > 0 ? +((consumed / c) * 100).toFixed(1) : 0
    return { consumed, wastePct, utilPct }
  }, [cookedInput, wastedInput])

  const handleAddWaste = (e) => {
    e.preventDefault()
    setFormError('')
    setFormSuccess('')

    const res = addWasteRecord({
      date: wasteDate,
      mealId: wasteMealId,
      foodCookedKg: cookedInput,
      foodWastedKg: wastedInput,
      notes: notesInput,
    })

    if (!res.success) {
      setFormError(res.error)
      return
    }

    setCookedInput('')
    setWastedInput('')
    setNotesInput('')
    setFormSuccess(
      `Saved ${res.record.mealId} waste log for ${res.record.date} (${res.record.wastePercent}% waste).`
    )
    setRefreshTick(t => t + 1)
    window.dispatchEvent(new CustomEvent('plateSyncAnalyticsUpdate'))
  }

  const handleDeleteWaste = (id) => {
    deleteWasteRecord(id)
    setRefreshTick(t => t + 1)
    window.dispatchEvent(new CustomEvent('plateSyncAnalyticsUpdate'))
  }

  const trendData =
    trendGranularity === 'weekly' ? historicalTrends.weekly : historicalTrends.daily
  const wasteTrendData =
    trendGranularity === 'weekly' ? wasteStats.weeklyTrend : wasteStats.dailyTrend

  const sustainabilityPieData = [
    { name: 'Food Consumed (kg)', value: sustainability.totalConsumedKg },
    { name: 'Food Wasted (kg)', value: sustainability.totalWastedKg },
  ]

  return (
    <div className="analytics-section">
      {/* ── Top Controls & Date Range Filter ── */}
      <div className="analytics-toolbar">
        <div className="analytics-toolbar-left">
          <p className="section-label">MESS ADMIN · ADVANCED ANALYTICS</p>
          <h2>Operations, Waste &amp; Sustainability</h2>
          <p>
            Showing data for <strong>{rangeBounds.label}</strong>
            {user?.hostel ? ` · ${user.hostel}` : ''}
          </p>
        </div>

        <div className="analytics-filters">
          {RANGE_OPTIONS.map(opt => (
            <button
              key={opt.key}
              type="button"
              className={`analytics-range-btn${rangeKey === opt.key ? ' active' : ''}`}
              onClick={() => setRangeKey(opt.key)}
            >
              {opt.label}
            </button>
          ))}

          {rangeKey === 'custom' && (
            <div className="analytics-custom-dates">
              <input
                type="date"
                aria-label="Start date"
                value={customStart}
                max={todayStr}
                onChange={e => setCustomStart(e.target.value)}
              />
              <span>to</span>
              <input
                type="date"
                aria-label="End date"
                value={customEnd}
                max={todayStr}
                onChange={e => setCustomEnd(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      {/* ── Data Source Transparency Banner ── */}
      <div className="analytics-source-bar">
        <div className="analytics-source-badges">
          <FontAwesomeIcon icon={faCircleInfo} />
          <span>Data transparency:</span>
          <span className="source-pill admin">
            <FontAwesomeIcon icon={faCheck} />
            {kpis.adminRecordCount} Admin-Recorded
          </span>
          <span className="source-pill demo">
            <FontAwesomeIcon icon={faTriangleExclamation} />
            {kpis.demoRecordCount} Demo Seeded
          </span>
        </div>

        <div className="analytics-source-actions">
          <label className="analytics-toggle-label">
            <input
              type="checkbox"
              checked={includeDemoData}
              onChange={e => handleToggleDemo(e.target.checked)}
            />
            Include seeded demo history
          </label>
          <button
            type="button"
            className="analytics-range-btn"
            onClick={handleResetDemo}
            title="Restore default 30-day seeded demo history without removing admin records"
          >
            <FontAwesomeIcon icon={faRotateRight} style={{ marginRight: 5 }} />
            Reset Demo Seed
          </button>
        </div>
      </div>

      {/* ── PlateSync Intelligence (Phase 2 AI) ── */}
      <AIAnalyticsInsights
        rangeKey={rangeKey}
        customStart={customStart}
        customEnd={customEnd}
        rangeLabel={rangeBounds.label}
        startDate={rangeBounds.startDate}
        endDate={rangeBounds.endDate}
        includeDemoData={includeDemoData}
        hasData={filteredSessions.length > 0 || filteredWaste.length > 0 || beyondMetrics.hasSurplusData}
      />

      {/* ── A. Analytics Overview KPI Cards ── */}
      <div className="analytics-kpi-grid">
        <article className="analytics-kpi-card">
          <div className="analytics-kpi-top">
            <small>Total Meal Bookings</small>
            <span className="analytics-kpi-icon">
              <FontAwesomeIcon icon={faUtensils} />
            </span>
          </div>
          <strong className="analytics-kpi-value">{kpis.totalBookings.toLocaleString()}</strong>
          <span className="analytics-kpi-sub">
            Confirmed plates · {kpis.cancelledBookings} cancelled
          </span>
        </article>

        <article className="analytics-kpi-card">
          <div className="analytics-kpi-top">
            <small>Actual Student Attendance</small>
            <span className="analytics-kpi-icon">
              <FontAwesomeIcon icon={faUsers} />
            </span>
          </div>
          <strong className="analytics-kpi-value accent">
            {kpis.actualAttendance.toLocaleString()}
          </strong>
          <span className="analytics-kpi-sub">
            {kpis.walkInCount} walk-in · No-shows: {kpis.noShowCount !== null ? kpis.noShowCount : 'N/A'}
          </span>
        </article>

        <article className="analytics-kpi-card">
          <div className="analytics-kpi-top">
            <small>Attendance Percentage</small>
            <span className="analytics-kpi-icon">
              <FontAwesomeIcon icon={faChartLine} />
            </span>
          </div>
          <strong className="analytics-kpi-value accent">{kpis.attendancePercent}%</strong>
          <span className="analytics-kpi-sub">Actual vs. confirmed bookings</span>
        </article>

        <article className="analytics-kpi-card">
          <div className="analytics-kpi-top">
            <small>Total Food Cooked</small>
            <span className="analytics-kpi-icon">
              <FontAwesomeIcon icon={faUtensils} />
            </span>
          </div>
          <strong className="analytics-kpi-value">{kpis.totalFoodCookedKg} kg</strong>
          <span className="analytics-kpi-sub">Prepared across logged meals</span>
        </article>

        <article className="analytics-kpi-card">
          <div className="analytics-kpi-top">
            <small>Total Food Wasted</small>
            <span className="analytics-kpi-icon warm">
              <FontAwesomeIcon icon={faRecycle} />
            </span>
          </div>
          <strong className="analytics-kpi-value warm">{kpis.totalFoodWastedKg} kg</strong>
          <span className="analytics-kpi-sub">Unconsumed surplus / plate waste</span>
        </article>

        <article className="analytics-kpi-card">
          <div className="analytics-kpi-top">
            <small>Food Waste Percentage</small>
            <span className="analytics-kpi-icon warm">
              <FontAwesomeIcon icon={faTriangleExclamation} />
            </span>
          </div>
          <strong className="analytics-kpi-value warm">{kpis.foodWastePercent}%</strong>
          <span className="analytics-kpi-sub">Share of cooked food wasted</span>
        </article>
      </div>

      {/* ── B. Meal Performance Analytics ── */}
      <section className="analytics-card">
        <div className="analytics-card-header">
          <div>
            <p className="section-label">MEAL PERFORMANCE</p>
            <h3>Bookings vs. Actual Attendance by Meal</h3>
            <p>Compare demand and counter turnout across Breakfast, Lunch, Snacks, and Dinner.</p>
          </div>
        </div>

        <div className="analytics-highlight-row">
          <div className="analytics-highlight-pill">
            <small>
              <FontAwesomeIcon icon={faAward} style={{ marginRight: 5 }} />
              MOST POPULAR MEAL
            </small>
            <strong>
              {mealPerf.mostPopularMeal ? mealPerf.mostPopularMeal.mealName : 'No data'}
            </strong>
            <span>
              {mealPerf.mostPopularMeal
                ? `${mealPerf.mostPopularMeal.attendance.toLocaleString()} attended (${mealPerf.mostPopularMeal.attendanceRate}%)`
                : 'Select a range with records'}
            </span>
          </div>

          <div className="analytics-highlight-pill">
            <small>LEAST POPULAR MEAL</small>
            <strong>
              {mealPerf.leastPopularMeal ? mealPerf.leastPopularMeal.mealName : 'No data'}
            </strong>
            <span>
              {mealPerf.leastPopularMeal
                ? `${mealPerf.leastPopularMeal.attendance.toLocaleString()} attended (${mealPerf.leastPopularMeal.attendanceRate}%)`
                : 'Select a range with records'}
            </span>
          </div>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="analytics-empty">
            No meal session records found for this date range. Try enabling seeded demo history or marking attendance in the Mark Attendance tab.
          </div>
        ) : (
          <div className="analytics-two-col">
            <div className="analytics-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mealPerf.meals} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="mealName" stroke="var(--text-secondary)" fontSize={12} />
                  <YAxis stroke="var(--text-secondary)" fontSize={12} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Bar
                    dataKey="bookings"
                    name="Bookings"
                    fill={CHART_COLORS.slate}
                    radius={[5, 5, 0, 0]}
                  />
                  <Bar
                    dataKey="attendance"
                    name="Actual Attendance"
                    fill={CHART_COLORS.emerald}
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="analytics-table-wrap">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>Meal</th>
                    <th>Bookings</th>
                    <th>Attended</th>
                    <th>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {mealPerf.meals.map(m => (
                    <tr key={m.mealId}>
                      <td><strong>{m.mealName}</strong></td>
                      <td>{m.bookings.toLocaleString()}</td>
                      <td>{m.attendance.toLocaleString()}</td>
                      <td><strong>{m.attendanceRate}%</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* ── C. Food Waste Analytics (Upgraded WasteAnalysis) ── */}
      <section className="analytics-card">
        <div className="analytics-card-header">
          <div>
            <p className="section-label">FOOD WASTE ANALYTICS</p>
            <h3>Log &amp; Analyze Kitchen Food Waste</h3>
            <p>
              Record daily cooked and wasted quantities per meal. Utilization and waste percentages are calculated automatically.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddWaste}>
          <div className="waste-form-grid">
            <div className="waste-form-field">
              <label htmlFor="waste-meal-select">Meal Type</label>
              <select
                id="waste-meal-select"
                value={wasteMealId}
                onChange={e => setWasteMealId(e.target.value)}
              >
                {MEAL_TYPES.map(m => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>

            <div className="waste-form-field">
              <label htmlFor="waste-date-input">Date</label>
              <input
                id="waste-date-input"
                type="date"
                value={wasteDate}
                max={todayStr}
                onChange={e => setWasteDate(e.target.value)}
                required
              />
            </div>

            <div className="waste-form-field">
              <label htmlFor="waste-cooked-input">Food Cooked (kg)</label>
              <input
                id="waste-cooked-input"
                type="number"
                min="0"
                step="0.1"
                placeholder="e.g. 120"
                value={cookedInput}
                onChange={e => setCookedInput(e.target.value)}
                required
              />
            </div>

            <div className="waste-form-field">
              <label htmlFor="waste-wasted-input">Food Wasted (kg)</label>
              <input
                id="waste-wasted-input"
                type="number"
                min="0"
                step="0.1"
                placeholder="e.g. 18.5"
                value={wastedInput}
                onChange={e => setWastedInput(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="waste-preview-strip">
            <div className="waste-preview-metrics">
              <span>
                Food Consumed:{' '}
                <strong>{formPreview ? `${formPreview.consumed} kg` : '—'}</strong>
              </span>
              <span>
                Waste %:{' '}
                <strong>{formPreview ? `${formPreview.wastePct}%` : '—'}</strong>
              </span>
              <span>
                Utilization %:{' '}
                <strong>{formPreview ? `${formPreview.utilPct}%` : '—'}</strong>
              </span>
            </div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                aria-label="Optional waste note"
                placeholder="Optional note (e.g. heavy rain reduced turnout)"
                value={notesInput}
                onChange={e => setNotesInput(e.target.value)}
                style={{
                  padding: '8px 11px',
                  borderRadius: 7,
                  border: '1px solid var(--border)',
                  background: 'var(--bg-card)',
                  color: 'var(--text-primary)',
                  fontSize: 12.5,
                  minWidth: 220,
                }}
              />
              <button type="submit" className="primary-button" style={{ padding: '9px 16px', fontSize: 13 }}>
                <FontAwesomeIcon icon={faPlus} style={{ marginRight: 6 }} />
                Record Waste Entry
              </button>
            </div>
          </div>

          {formError && <p className="waste-error-msg" role="alert">{formError}</p>}
          {formSuccess && <p className="menu-mgmt-success">{formSuccess}</p>}
        </form>

        {filteredWaste.length === 0 ? (
          <div className="analytics-empty" style={{ marginTop: 18 }}>
            No food waste records found for {rangeBounds.label}. Use the form above to record kitchen waste.
          </div>
        ) : (
          <>
            <div className="analytics-two-col" style={{ marginTop: 20 }}>
              <div>
                <h4 style={{ margin: '0 0 10px', fontSize: 14, color: 'var(--text-primary)' }}>
                  Meal-wise Food Consumed vs. Wasted (kg)
                </h4>
                <div className="analytics-chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={wasteStats.byMeal} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="mealName" stroke="var(--text-secondary)" fontSize={12} />
                      <YAxis stroke="var(--text-secondary)" fontSize={12} unit=" kg" />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend />
                      <Bar
                        dataKey="consumedKg"
                        name="Consumed (kg)"
                        stackId="a"
                        fill={CHART_COLORS.emerald}
                      />
                      <Bar
                        dataKey="wastedKg"
                        name="Wasted (kg)"
                        stackId="a"
                        fill={CHART_COLORS.amber}
                        radius={[5, 5, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px', fontSize: 14, color: 'var(--text-primary)' }}>
                  {trendGranularity === 'weekly' ? 'Weekly' : 'Daily'} Waste Trend (kg &amp; %)
                </h4>
                <div className="analytics-chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={wasteTrendData} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
                      <YAxis stroke="var(--text-secondary)" fontSize={12} unit=" kg" />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="wastedKg"
                        name="Wasted (kg)"
                        stroke={CHART_COLORS.amber}
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {wasteStats.insights.length > 0 && (
              <div className="assumptions-box" style={{ borderStyle: 'solid' }}>
                <strong>Waste Reduction Insights:</strong>
                <ul className="waste-insights-list">
                  {wasteStats.insights.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="analytics-table-wrap" style={{ marginTop: 18 }}>
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Meal</th>
                    <th>Cooked</th>
                    <th>Consumed</th>
                    <th>Wasted</th>
                    <th>Waste %</th>
                    <th>Source</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWaste.slice(0, 15).map(rec => (
                    <tr key={rec.id}>
                      <td>{rec.date}</td>
                      <td style={{ textTransform: 'capitalize' }}><strong>{rec.mealId}</strong></td>
                      <td>{rec.foodCookedKg} kg</td>
                      <td>{rec.foodConsumedKg} kg</td>
                      <td>{rec.foodWastedKg} kg</td>
                      <td><strong>{rec.wastePercent}%</strong></td>
                      <td>
                        <span className={`source-pill ${rec.source === 'admin' ? 'admin' : 'demo'}`}>
                          {rec.source === 'admin' ? 'Admin' : 'Demo'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="icon-btn-danger"
                          onClick={() => handleDeleteWaste(rec.id)}
                          title="Delete waste record"
                        >
                          <FontAwesomeIcon icon={faTrash} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* ── D. Historical Trends Analytics ── */}
      <section className="analytics-card">
        <div className="analytics-card-header">
          <div>
            <p className="section-label">HISTORICAL TRENDS</p>
            <h3>Bookings, Attendance &amp; Food Wastage Over Time</h3>
            <p>Track demand accuracy and waste trends across daily or weekly intervals.</p>
          </div>

          <div className="analytics-filters">
            <button
              type="button"
              className={`analytics-range-btn${trendGranularity === 'daily' ? ' active' : ''}`}
              onClick={() => setTrendGranularity('daily')}
            >
              Daily
            </button>
            <button
              type="button"
              className={`analytics-range-btn${trendGranularity === 'weekly' ? ' active' : ''}`}
              onClick={() => setTrendGranularity('weekly')}
            >
              Weekly
            </button>
          </div>
        </div>

        {trendData.length === 0 ? (
          <div className="analytics-empty">
            No historical trend data available for the selected period.
          </div>
        ) : (
          <div className="analytics-chart-box" style={{ height: 330 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
                <YAxis yAxisId="left" stroke="var(--text-secondary)" fontSize={12} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="var(--text-secondary)"
                  fontSize={12}
                  unit=" kg"
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="bookings"
                  name="Bookings"
                  stroke={CHART_COLORS.slate}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="attendance"
                  name="Actual Attendance"
                  stroke={CHART_COLORS.emerald}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="wastedKg"
                  name="Food Wasted (kg)"
                  stroke={CHART_COLORS.amber}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* ── E. Sustainability Analytics ── */}
      <section className="analytics-card">
        <div className="analytics-card-header">
          <div>
            <p className="section-label">SUSTAINABILITY IMPACT</p>
            <h3>Food Saved &amp; Estimated Environmental Impact</h3>
            <p>
              Measures food saved against the hostel&apos;s pre-PlateSync waste baseline (194 kg/day).
            </p>
          </div>
        </div>

        {!sustainability.hasData ? (
          <div className="analytics-empty">
            No waste records available in this period to calculate sustainability impact.
          </div>
        ) : (
          <>
            <div className="analytics-two-col">
              <div className="sustainability-impact-grid">
                <div className="sustainability-stat">
                  <small>Estimated Food Saved</small>
                  <strong>{sustainability.estimatedFoodSavedKg} kg</strong>
                  <span>vs. {sustainability.baselineExpectedWasteKg} kg baseline waste</span>
                </div>

                <div className="sustainability-stat">
                  <small>Waste Reduction</small>
                  <strong>{sustainability.wasteReductionPercent}%</strong>
                  <span>Reduction from historical baseline</span>
                </div>

                <div className="sustainability-stat">
                  <small>Est. CO₂e Avoided</small>
                  <strong>{sustainability.estimatedCo2SavedKg} kg</strong>
                  <span>Estimate (~2.5 kg CO₂e / kg food)</span>
                </div>

                <div className="sustainability-stat">
                  <small>Est. Water Footprint Saved</small>
                  <strong>{sustainability.estimatedWaterSavedLiters.toLocaleString()} L</strong>
                  <span>~{sustainability.estimatedMealsEquivalent.toLocaleString()} prevention meal eq.</span>
                </div>

                <div className="sustainability-stat">
                  <small>Surplus Food Rescued</small>
                  <strong>{sustainability.surplusRescuedKg} kg</strong>
                  <span>Confirmed delivered via Beyond the Plate</span>
                </div>

                <div className="sustainability-stat">
                  <small>Actual Discarded Food</small>
                  <strong>{sustainability.actualDiscardedKg} kg</strong>
                  <span>{sustainability.totalWastedKg} kg mess waste + {sustainability.discardedSurplusKg} kg expired/discarded</span>
                </div>

                <div className="sustainability-stat">
                  <small>Est. Rescue Env. Impact</small>
                  <strong>{sustainability.rescueCo2SavedKg} kg CO₂e</strong>
                  <span>~{sustainability.rescueWaterSavedLiters.toLocaleString()} L water (distinct from prevention)</span>
                </div>

                <div className="sustainability-stat">
                  <small>Est. Social Impact</small>
                  <strong>{sustainability.estimatedSocialMealEquivalents.toLocaleString()}</strong>
                  <span>Est. meal equivalents at 0.4 kg/meal (not verified people fed)</span>
                </div>
              </div>

              <div className="analytics-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sustainabilityPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={98}
                      paddingAngle={3}
                    >
                      <Cell fill={CHART_COLORS.emerald} />
                      <Cell fill={CHART_COLORS.amber} />
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

              <div className="assumptions-box">
              <FontAwesomeIcon icon={faLeaf} style={{ color: 'var(--accent)', marginRight: 6 }} />
              <strong>Methodology &amp; Estimation Assumptions:</strong> Environmental metrics are{' '}
              <em>estimates</em>, not direct physical measurements. Food saved is calculated by
              comparing recorded waste against PlateSync&apos;s documented pre-system hostel baseline
              (Breakfast 60 kg, Lunch 60 kg, Snacks 14 kg, Dinner 60 kg = 194 kg/day). Carbon
              footprint uses an average factor of {sustainability.assumptions.co2PerKgWaste} kg CO₂e
              per kg of food waste, water footprint uses{' '}
              {sustainability.assumptions.waterLitersPerKgWaste.toLocaleString()} L/kg, and meal
              equivalents assume {sustainability.assumptions.avgMealWeightKg} kg per plated meal.
            </div>
          </>
        )}
      </section>

      {/* ── E2. Beyond the Plate Surplus & Food Rescue Analytics ── */}
      <section className="analytics-card">
        <div className="analytics-card-header">
          <div>
            <p className="section-label">BEYOND THE PLATE · SURPLUS &amp; RESCUE</p>
            <h3>Food Quantity Reconciliation &amp; Redistribution</h3>
            <p>
              Tracks confirmed delivered surplus alongside mess food preparation and waste for {rangeBounds.label}.
              {includeDemoData ? ' (Includes labelled Demo records)' : ' (Actual operational records only)'}
            </p>
          </div>
        </div>

        <div className="analytics-highlight-row" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
          <div className="analytics-highlight-pill">
            <small>TOTAL PREPARED / MESS CONSUMED</small>
            <strong>{beyondMetrics.totalPreparedKg} / {beyondMetrics.messConsumedKg} kg</strong>
            <span>From Waste Analysis logs</span>
          </div>
          <div className="analytics-highlight-pill">
            <small>REGISTERED / CONFIRMED DONATED</small>
            <strong>{beyondMetrics.registeredSurplusKg} / {beyondMetrics.confirmedDonatedKg} kg</strong>
            <span>{beyondMetrics.completedDonationsCount} delivered · {beyondMetrics.participatingPartnersCount} partner(s)</span>
          </div>
          <div className="analytics-highlight-pill">
            <small>PENDING / DISCARDED SURPLUS</small>
            <strong>{beyondMetrics.pendingOrReservedKg} / {beyondMetrics.discardedSurplusKg} kg</strong>
            <span>{beyondMetrics.remainingSurplusKg} kg remaining unallocated</span>
          </div>
          <div className="analytics-highlight-pill">
            <small>UTILIZATION / RESCUE RATE</small>
            <strong>
              {beyondMetrics.foodUtilizationPercent !== null ? `${beyondMetrics.foodUtilizationPercent}%` : 'N/A'} /{' '}
              {beyondMetrics.surplusRescueRate !== null ? `${beyondMetrics.surplusRescueRate}%` : 'N/A'}
            </strong>
            <span>
              Actual waste: {beyondMetrics.actualWastePercent !== null ? `${beyondMetrics.actualWastePercent}%` : 'N/A'}
            </span>
          </div>
        </div>

        <div className="analytics-two-col" style={{ marginTop: 18 }}>
          <div>
            <h4 style={{ margin: '0 0 10px', fontSize: 14, color: 'var(--text-primary)' }}>
              Meal-Wise Surplus &amp; Confirmed Donations (kg)
            </h4>
            {!beyondMetrics.hasSurplusData ? (
              <div className="analytics-empty">No surplus batches or donations in this period.</div>
            ) : (
              <div className="analytics-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={beyondMetrics.byMeal} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="mealName" stroke="var(--text-secondary)" fontSize={12} />
                    <YAxis stroke="var(--text-secondary)" fontSize={12} unit=" kg" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend />
                    <Bar dataKey="registeredKg" name="Registered Surplus (kg)" fill={CHART_COLORS.slate} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="donatedKg" name="Confirmed Donated (kg)" fill={CHART_COLORS.emerald} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="discardedKg" name="Discarded (kg)" fill={CHART_COLORS.red} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div>
            <h4 style={{ margin: '0 0 10px', fontSize: 14, color: 'var(--text-primary)' }}>
              {trendGranularity === 'weekly' ? 'Weekly' : 'Daily'} Confirmed Donation Trend (kg)
            </h4>
            {(trendGranularity === 'weekly' ? beyondMetrics.weeklyTrends : beyondMetrics.dailyTrends).length === 0 ? (
              <div className="analytics-empty">No confirmed deliveries in this period to plot trends.</div>
            ) : (
              <div className="analytics-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={trendGranularity === 'weekly' ? beyondMetrics.weeklyTrends : beyondMetrics.dailyTrends}
                    margin={{ top: 10, right: 12, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
                    <YAxis stroke="var(--text-secondary)" fontSize={12} unit=" kg" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="donatedKg" name="Confirmed Donated (kg)" fill={CHART_COLORS.emeraldLight} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        <div className="assumptions-box" style={{ marginTop: 14 }}>
          <FontAwesomeIcon icon={faCircleInfo} style={{ color: 'var(--accent)', marginRight: 6 }} />
          <strong>Reconciliation Note:</strong> {beyondMetrics.reconciliationNote}
        </div>
      </section>

      {/* ── F. Meal Satisfaction & Feedback Analytics ── */}
      <section className="analytics-card">
        <div className="analytics-card-header">
          <div>
            <p className="section-label">MEAL SATISFACTION ANALYTICS</p>
            <h3>Student Feedback &amp; Rating Performance</h3>
            <p>
              Reuses centralized feedback ratings for {rangeBounds.label}.
            </p>
          </div>
        </div>

        {feedbackMetrics.avg.count === 0 ? (
          <div className="analytics-empty">
            No meal feedback submissions recorded in this period.
          </div>
        ) : (
          <>
            <div className="analytics-highlight-row" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              <div className="analytics-highlight-pill">
                <small>OVERALL SATISFACTION</small>
                <strong>{feedbackMetrics.avg.overallAvg} / 5</strong>
                <span>{feedbackMetrics.avg.count} review(s)</span>
              </div>
              <div className="analytics-highlight-pill">
                <small>PARTICIPATION RATE</small>
                <strong>
                  {feedbackMetrics.participation.participationRate !== null
                    ? `${feedbackMetrics.participation.participationRate}%`
                    : 'N/A'}
                </strong>
                <span>
                  {feedbackMetrics.participation.feedbackCount} / {feedbackMetrics.participation.attendedCount} attended
                </span>
              </div>
              <div className="analytics-highlight-pill">
                <small>HIGHEST-RATED MEAL</small>
                <strong>
                  {feedbackMetrics.mealWise.highestRatedMeal
                    ? feedbackMetrics.mealWise.highestRatedMeal.mealName
                    : 'N/A'}
                </strong>
                <span>
                  {feedbackMetrics.mealWise.highestRatedMeal
                    ? `${feedbackMetrics.mealWise.highestRatedMeal.overallAvg}★ avg`
                    : 'No data'}
                </span>
              </div>
              <div className="analytics-highlight-pill">
                <small>LOWEST-RATED CATEGORY</small>
                <strong>
                  {feedbackMetrics.avg.lowestCategory
                    ? feedbackMetrics.avg.lowestCategory.category
                    : 'N/A'}
                </strong>
                <span>
                  {feedbackMetrics.avg.lowestCategory
                    ? `${feedbackMetrics.avg.lowestCategory.avg}★ avg`
                    : 'No data'}
                </span>
              </div>
            </div>

            <div className="analytics-two-col">
              <div className="analytics-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={feedbackMetrics.mealWise.meals}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="mealName" stroke="var(--text-secondary)" fontSize={12} />
                    <YAxis domain={[0, 5]} stroke="var(--text-secondary)" fontSize={12} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="overallAvg" name="Avg Rating" fill={CHART_COLORS.emerald} radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="analytics-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={feedbackMetrics.trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
                    <YAxis domain={[0, 5]} stroke="var(--text-secondary)" fontSize={12} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Line
                      type="monotone"
                      dataKey="overallAvg"
                      name="Satisfaction Trend"
                      stroke={CHART_COLORS.amber}
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}

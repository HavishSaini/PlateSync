import { useEffect, useMemo, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faStar,
  faCheck,
  faClock,
  faPenToSquare,
  faCircleInfo,
  faTriangleExclamation,
  faPaperPlane,
  faLock,
} from '@fortawesome/free-solid-svg-icons'
import {
  MAX_COMMENT_LENGTH,
  RATING_CATEGORIES,
  getStudentEligibleMeals,
  submitFeedback,
  updateFeedback,
} from '../../utils/feedbackStorage'
import { useToast } from '../../context/ToastContext'
import FeedbackStarRating from './FeedbackStarRating'
import './Feedback.css'

const EMPTY_RATINGS = {
  overallRating: 0,
  tasteRating: 0,
  foodQualityRating: 0,
  hygieneRating: 0,
  portionSizeRating: 0,
}

export default function StudentFeedbackView({ user }) {
  const { addToast } = useToast()
  const [tick, setTick] = useState(0)

  // Active form target: { mode: 'create', mealId, mealDate, mealName, menuSnapshot } or { mode: 'edit', feedback }
  const [activeTarget, setActiveTarget] = useState(null)
  const [ratings, setRatings] = useState(EMPTY_RATINGS)
  const [comment, setComment] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const handleSync = () => setTick(t => t + 1)
    window.addEventListener('plateSyncFeedbackUpdate', handleSync)
    window.addEventListener('plateSyncAnalyticsUpdate', handleSync)
    window.addEventListener('storage', handleSync)
    return () => {
      window.removeEventListener('plateSyncFeedbackUpdate', handleSync)
      window.removeEventListener('plateSyncAnalyticsUpdate', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [])

  const { pending, awaitingMealEnd, submitted, expiredMissed } = useMemo(
    () => getStudentEligibleMeals({ user, now: new Date() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, tick]
  )

  const openCreateForm = (item) => {
    setActiveTarget({
      mode: 'create',
      mealId: item.mealId,
      mealDate: item.mealDate,
      mealName: item.mealName,
      menuSnapshot: item.menuSnapshot,
      deadline: item.deadline,
    })
    setRatings(EMPTY_RATINGS)
    setComment('')
    setFormError('')
  }

  const openEditForm = (fb) => {
    setActiveTarget({
      mode: 'edit',
      feedback: fb,
      mealId: fb.mealId,
      mealDate: fb.mealDate,
      mealName: fb.mealName,
      menuSnapshot: fb.menuSnapshot,
      deadline: fb.deadline,
    })
    setRatings({
      overallRating: fb.overallRating,
      tasteRating: fb.tasteRating,
      foodQualityRating: fb.foodQualityRating,
      hygieneRating: fb.hygieneRating,
      portionSizeRating: fb.portionSizeRating,
    })
    setComment(fb.comment || '')
    setFormError('')
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!activeTarget || submitting) return
    setFormError('')

    for (const cat of RATING_CATEGORIES) {
      if (!ratings[cat.key] || ratings[cat.key] < 1) {
        const msg = `Please select a 1–5 star rating for ${cat.label}.`
        setFormError(msg)
        addToast({ message: msg, type: 'error' })
        return
      }
    }

    setSubmitting(true)
    const res =
      activeTarget.mode === 'edit'
        ? updateFeedback({
            user,
            feedbackId: activeTarget.feedback.id,
            ratings,
            comment,
          })
        : submitFeedback({
            user,
            mealId: activeTarget.mealId,
            mealDate: activeTarget.mealDate,
            ratings,
            comment,
          })

    setSubmitting(false)

    if (!res.success) {
      setFormError(res.error)
      addToast({ message: res.error, type: 'error' })
      return
    }

    addToast({
      message:
        activeTarget.mode === 'edit'
          ? `Updated your ${activeTarget.mealName} feedback.`
          : `Thank you! Submitted feedback for ${activeTarget.mealName}.`,
      type: 'success',
    })
    setActiveTarget(null)
    setRatings(EMPTY_RATINGS)
    setComment('')
    setTick(t => t + 1)
  }

  return (
    <div className="fb-section">
      {/* Info Banner */}
      <div className="fb-notice">
        <FontAwesomeIcon icon={faCircleInfo} style={{ marginTop: 2 }} />
        <span>
          Meal feedback is unlocked only for meals where your <strong>attendance was marked at the counter</strong>, and remains open for <strong>24 hours</strong> after serving ends.
        </span>
      </div>

      {/* Interactive Rating Form */}
      {activeTarget && (
        <form onSubmit={handleSubmit} className="fb-card" aria-label="Meal feedback form">
          <div className="fb-card-header">
            <div>
              <p className="section-label">
                {activeTarget.mode === 'edit' ? 'EDIT FEEDBACK' : 'RATE ATTENDED MEAL'}
              </p>
              <h3>
                {activeTarget.mealName} · {activeTarget.mealDate}
              </h3>
              {activeTarget.deadline && (
                <p>Editable until {activeTarget.deadline.toLocaleString()}</p>
              )}
            </div>
            <button
              type="button"
              className="fb-btn fb-btn-secondary"
              onClick={() => setActiveTarget(null)}
            >
              Cancel
            </button>
          </div>

          {activeTarget.menuSnapshot && (
            <div className="fb-menu-snapshot">
              <strong>Served Menu:</strong> {activeTarget.menuSnapshot}
            </div>
          )}

          {formError && (
            <div className="fb-notice warn" role="alert">
              <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginTop: 2 }} />
              <span>{formError}</span>
            </div>
          )}

          <div className="fb-rating-rows">
            {RATING_CATEGORIES.map(cat => (
              <div key={cat.key} className="fb-rating-field">
                <label>{cat.label} *</label>
                <FeedbackStarRating
                  label={cat.label}
                  value={ratings[cat.key]}
                  onChange={val => setRatings(prev => ({ ...prev, [cat.key]: val }))}
                />
              </div>
            ))}
          </div>

          <div>
            <label
              htmlFor="fb-comment"
              style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6, color: 'var(--text-primary)' }}
            >
              Written Feedback (Optional)
            </label>
            <textarea
              id="fb-comment"
              rows={3}
              maxLength={MAX_COMMENT_LENGTH}
              className="fb-textarea"
              value={comment}
              onChange={e => setComment(e.target.value)}
              placeholder="Share what you liked or what can be improved..."
            />
            <div className="fb-char-counter">
              {comment.length} / {MAX_COMMENT_LENGTH} characters
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="submit" className="fb-btn fb-btn-primary" disabled={submitting}>
              <FontAwesomeIcon icon={faPaperPlane} />
              {submitting
                ? 'Saving...'
                : activeTarget.mode === 'edit'
                ? 'Update Feedback'
                : 'Submit Feedback'}
            </button>
          </div>
        </form>
      )}

      {/* Pending Feedback */}
      <div className="fb-card">
        <div className="fb-card-header">
          <div>
            <h3>Pending Feedback ({pending.length})</h3>
            <p>Attended meals ready for your rating within the 24-hour window.</p>
          </div>
        </div>

        {pending.length === 0 ? (
          <div className="fb-empty">
            No pending meals to rate right now. Meals appear here after your attendance is recorded and the serving period ends.
          </div>
        ) : (
          <div className="fb-meal-grid">
            {pending.map(item => (
              <div key={item.key} className="fb-meal-item">
                <div className="fb-meal-top">
                  <div>
                    <h4>{item.mealName}</h4>
                    <span className="fb-meal-meta">{item.mealDate} · Attendance: Marked</span>
                  </div>
                  <span className="fb-badge pending">
                    <FontAwesomeIcon icon={faClock} />
                    Pending
                  </span>
                </div>

                {item.menuSnapshot && (
                  <div className="fb-menu-snapshot">{item.menuSnapshot}</div>
                )}

                <div className="fb-meal-meta">
                  Deadline: {item.deadline ? item.deadline.toLocaleString() : '24h after meal'}
                </div>

                <button
                  type="button"
                  className="fb-btn fb-btn-primary"
                  onClick={() => openCreateForm(item)}
                  style={{ alignSelf: 'flex-start' }}
                >
                  <FontAwesomeIcon icon={faStar} />
                  Rate Meal
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recently Attended (Awaiting Meal End) */}
      {awaitingMealEnd.length > 0 && (
        <div className="fb-card">
          <div className="fb-card-header">
            <div>
              <h3>Recently Attended Meals ({awaitingMealEnd.length})</h3>
              <p>Your attendance is recorded; feedback unlocks as soon as the meal period ends.</p>
            </div>
          </div>
          <div className="fb-meal-grid">
            {awaitingMealEnd.map(item => (
              <div key={item.key} className="fb-meal-item">
                <div className="fb-meal-top">
                  <div>
                    <h4>{item.mealName}</h4>
                    <span className="fb-meal-meta">{item.mealDate} · Attendance: Marked</span>
                  </div>
                  <span className="fb-badge neutral">
                    <FontAwesomeIcon icon={faClock} />
                    Opens at {item.mealEnd?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                {item.menuSnapshot && (
                  <div className="fb-menu-snapshot">{item.menuSnapshot}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Submitted Feedback & History */}
      <div className="fb-card">
        <div className="fb-card-header">
          <div>
            <h3>Submitted Feedback &amp; History ({submitted.length})</h3>
            <p>Your past ratings and comments. Edits are permitted within 24 hours of meal completion.</p>
          </div>
        </div>

        {submitted.length === 0 ? (
          <div className="fb-empty">
            You have not submitted any meal feedback yet.
          </div>
        ) : (
          <div className="fb-meal-grid">
            {submitted.map(fb => (
              <div key={fb.id} className="fb-meal-item">
                <div className="fb-meal-top">
                  <div>
                    <h4>{fb.mealName}</h4>
                    <span className="fb-meal-meta">
                      {fb.mealDate} · Submitted {new Date(fb.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <span className={`fb-badge ${fb.canEdit ? 'positive' : 'neutral'}`}>
                    <FontAwesomeIcon icon={fb.canEdit ? faCheck : faLock} />
                    {fb.canEdit ? 'Editable' : 'Closed'}
                  </span>
                </div>

                {fb.menuSnapshot && (
                  <div className="fb-menu-snapshot">{fb.menuSnapshot}</div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>Overall</strong>
                    <FeedbackStarRating value={fb.overallRating} readOnly />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Taste / Quality / Hygiene / Portion</span>
                    <span>
                      {fb.tasteRating}★ / {fb.foodQualityRating}★ / {fb.hygieneRating}★ / {fb.portionSizeRating}★
                    </span>
                  </div>
                </div>

                {fb.comment && (
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-primary)', fontStyle: 'italic' }}>
                    &ldquo;{fb.comment}&rdquo;
                  </p>
                )}

                {fb.canEdit && (
                  <button
                    type="button"
                    className="fb-btn fb-btn-secondary"
                    onClick={() => openEditForm(fb)}
                    style={{ alignSelf: 'flex-start' }}
                  >
                    <FontAwesomeIcon icon={faPenToSquare} />
                    Edit Feedback
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {expiredMissed.length > 0 && (
          <div className="fb-meal-meta">
            {expiredMissed.length} attended meal(s) from earlier dates passed the 24-hour feedback window without submission.
          </div>
        )}
      </div>
    </div>
  )
}

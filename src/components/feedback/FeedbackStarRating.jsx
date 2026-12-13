import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faStar } from '@fortawesome/free-solid-svg-icons'

export default function FeedbackStarRating({
  label,
  value = 0,
  onChange,
  readOnly = false,
}) {
  const [hovered, setHovered] = useState(0)

  if (readOnly) {
    return (
      <span className="fb-star-readonly" aria-label={`${label ? `${label}: ` : ''}${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map(star => (
          <FontAwesomeIcon
            key={star}
            icon={faStar}
            className={star <= value ? 'filled' : 'empty'}
          />
        ))}
      </span>
    )
  }

  const displayVal = hovered || value

  const handleKeyDown = (e, star) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault()
      onChange?.(Math.min(5, (value || 0) + 1))
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault()
      onChange?.(Math.max(1, (value || 2) - 1))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onChange?.(star)
    }
  }

  return (
    <div
      className="fb-stars-wrap"
      role="radiogroup"
      aria-label={label}
      onMouseLeave={() => setHovered(0)}
    >
      {[1, 2, 3, 4, 5].map(star => {
        const filled = star <= displayVal
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} star${star > 1 ? 's' : ''} for ${label}`}
            className={`fb-star-btn${filled ? ' filled' : ''}`}
            onMouseEnter={() => setHovered(star)}
            onClick={() => onChange?.(star)}
            onKeyDown={(e) => handleKeyDown(e, star)}
          >
            <FontAwesomeIcon icon={faStar} />
          </button>
        )
      })}
    </div>
  )
}

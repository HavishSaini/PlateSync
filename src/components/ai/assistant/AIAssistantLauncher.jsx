import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons'
import AIAssistantPanel from './AIAssistantPanel'
import './AIAssistant.css'

export default function AIAssistantLauncher({ user }) {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)

  // Strict admin-only visibility; hidden on login/signup and for students/guests
  if (!user || user.role !== 'admin') return null
  if (pathname === '/login' || pathname === '/signup' || pathname === '/signup-page') return null

  return (
    <>
      {!open && (
        <button
          type="button"
          className="aia-launcher-btn"
          onClick={() => setOpen(true)}
          aria-label="Open PlateSync AI Assistant"
          title="Ask PlateSync AI (Powered by Google Gemini)"
        >
          <FontAwesomeIcon icon={faWandMagicSparkles} />
          <span>PlateSync AI</span>
        </button>
      )}

      {open && (
        <AIAssistantPanel
          key={user.email}
          user={user}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

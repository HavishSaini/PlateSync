import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from './ToastContext'
import {
  ensureBeyondDemoSeeded,
  getActiveDonations,
  getCommunityImpactSummary,
  getCompletedDonations,
  getDonationDemoPrefs,
  getSurplusBatches,
} from '../utils/donationStorage'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function storageKey(user) {
  if (!user) return 'plateSyncNotifs_guest'
  // Namespace by email so notifications are user-specific
  return `plateSyncNotifs_${user.email}`
}

function dismissedKey(user) {
  if (!user) return 'plateSyncDismissedNotifs_guest'
  return `plateSyncDismissedNotifs_${user.email}`
}

function loadDismissed(user) {
  const key = dismissedKey(user)
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
}

function recordDismissed(user, identifier) {
  if (!identifier) return
  const key = dismissedKey(user)
  try {
    const set = loadDismissed(user)
    set.add(identifier)
    localStorage.setItem(key, JSON.stringify(Array.from(set)))
  } catch {
    // ignore
  }
}

function loadNotifs(user) {
  const key = storageKey(user)
  let userNotifs = []
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) userNotifs = parsed
    }
  } catch {
    userNotifs = []
  }

  // Merge any global broadcast notifications (e.g., admin menu updates)
  try {
    const rawBroadcasts = localStorage.getItem('plateSyncBroadcastNotifs')
    if (rawBroadcasts) {
      const broadcasts = JSON.parse(rawBroadcasts)
      if (Array.isArray(broadcasts)) {
        const dismissed = loadDismissed(user)
        const role = user?.role || 'student'
        let hasNew = false

        for (const b of broadcasts) {
          // If targeted to all or to user's role
          if (!b.targetRole || b.targetRole === 'all' || b.targetRole === role) {
            const ident = b.eventKey || b.id
            if (dismissed.has(ident)) continue
            const exists = userNotifs.some(n => (b.eventKey && n.eventKey === b.eventKey) || n.id === b.id)
            if (!exists) {
              userNotifs.push({
                ...b,
                read: false,
              })
              hasNew = true
            }
          }
        }

        if (hasNew) {
          userNotifs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
          try {
            localStorage.setItem(key, JSON.stringify(userNotifs))
          } catch {
            // ignore
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return userNotifs
}

function saveNotifs(user, notifs) {
  const key = storageKey(user)
  try {
    localStorage.setItem(key, JSON.stringify(notifs))
  } catch {
    // storage full — silently skip
  }
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------
const NotificationContext = createContext(null)

export function NotificationProvider({ user, children }) {
  const [notifications, setNotifications] = useState(() => loadNotifs(user))
  const userRef = useRef(user)

  const { addToast } = useToast()

  // Re-load when the logged-in user changes (login / logout)
  useEffect(() => {
    userRef.current = user
    setNotifications(loadNotifs(user))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email])

  // Sync notifications on storage updates or cross-session events
  useEffect(() => {
    const handleSync = (e) => {
      const updated = loadNotifs(userRef.current)
      setNotifications(updated)

      // Show real-time toast if a menu change notification was broadcast and user is student
      const notif = e?.detail?.notif
      if (notif && userRef.current?.role !== 'admin' && notif.category === 'menu') {
        addToast?.({
          message: `${notif.title}: Menu has been updated by the admin!`,
          type: 'info',
          duration: 5000,
        })
      }
    }

    window.addEventListener('storage', handleSync)
    window.addEventListener('plateSyncNotifUpdate', handleSync)
    window.addEventListener('plateSyncMenuUpdate', handleSync)
    return () => {
      window.removeEventListener('storage', handleSync)
      window.removeEventListener('plateSyncNotifUpdate', handleSync)
      window.removeEventListener('plateSyncMenuUpdate', handleSync)
    }
  }, [addToast])

  // Persist whenever notifications change
  useEffect(() => {
    saveNotifs(userRef.current, notifications)
  }, [notifications])

  // ------------------------------------------------------------------
  // Add a notification — dedup by eventKey
  // eventKey is an opaque string callers provide to prevent duplicates
  // ------------------------------------------------------------------
  const addNotification = useCallback(({
    title,
    message,
    category = 'general', // 'booking' | 'announcement' | 'reminder' | 'menu' | 'general'
    eventKey = null,       // unique key to prevent duplicate events
    actionLabel = null,
    actionPage = null,     // page name to navigate to
  }) => {
    setNotifications(prev => {
      // Dedup: if eventKey already exists, skip
      if (eventKey && prev.some(n => n.eventKey === eventKey)) return prev
      const newNotif = {
        id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title,
        message,
        category,
        eventKey: eventKey || null,
        actionLabel,
        actionPage,
        timestamp: new Date().toISOString(),
        read: false,
      }
      return [newNotif, ...prev]
    })
  }, [])

  // Evaluate Beyond the Plate notifications while app is active or reopened
  useEffect(() => {
    if (!user?.email) return

    const evaluateBeyondNotifications = () => {
      const prefs = getDonationDemoPrefs()
      const includeDemo = Boolean(prefs.includeDemoData)
      if (includeDemo) {
        ensureBeyondDemoSeeded()
      }

      const dismissed = loadDismissed(user)
      const notifyIfNew = (payload) => {
        if (payload.eventKey && dismissed.has(payload.eventKey)) return
        addNotification(payload)
      }

      const batches = getSurplusBatches(includeDemo)
      const activeDonations = getActiveDonations(includeDemo)
      const completedDonations = getCompletedDonations(includeDemo)
      const impact = getCommunityImpactSummary(includeDemo)
      const nowMs = Date.now()
      const fourHoursMs = 4 * 60 * 60 * 1000

      if (user.role === 'admin') {
        batches.forEach(b => {
          const demoTag = b.source === 'demo' ? ' [Demo]' : ''
          if (b.computedStatus === 'Approved for Donation' && (b.availableKg || 0) > 0) {
            notifyIfNew({
              title: `Surplus Awaiting Allocation${demoTag}`,
              message: `${b.availableKg} kg from ${b.mealDate} (${b.mealType}) is approved and ready for partner allocation.`,
              category: 'reminder',
              eventKey: `btp-admin-awaiting-${b.id}`,
              actionLabel: 'Open Beyond the Plate',
              actionPage: 'beyond-the-plate',
            })
          }
          if (b.computedStatus === 'Expired' && (b.availableKg || 0) > 0) {
            notifyIfNew({
              title: `Expired Surplus Batch${demoTag}`,
              message: `Batch ${b.id} (${b.mealDate} ${b.mealType}) passed its safe-use deadline and cannot be allocated.`,
              category: 'reminder',
              eventKey: `btp-admin-expired-${b.id}`,
              actionLabel: 'Review Surplus',
              actionPage: 'beyond-the-plate',
            })
          } else if (b.safeUseDeadline && b.computedStatus === 'Approved for Donation') {
            const ms = new Date(b.safeUseDeadline).getTime()
            if (!Number.isNaN(ms) && ms > nowMs && ms - nowMs <= fourHoursMs) {
              notifyIfNew({
                title: `Approaching Safe-Use Deadline${demoTag}`,
                message: `Batch ${b.id} (${b.mealType}) expires within 4 hours.`,
                category: 'reminder',
                eventKey: `btp-admin-deadline-${b.id}`,
                actionLabel: 'Allocate Now',
                actionPage: 'beyond-the-plate',
              })
            }
          }
        })

        activeDonations.forEach(d => {
          const demoTag = d.source === 'demo' ? ' [Demo]' : ''
          if (d.lifecycleStatus === 'Awaiting Acceptance') {
            notifyIfNew({
              title: `Pending Partner Acceptance${demoTag}`,
              message: `${d.partnerName} (${d.quantityKg} kg) is awaiting acceptance confirmation.`,
              category: 'reminder',
              eventKey: `btp-admin-pending-${d.id}`,
              actionLabel: 'Manage Donations',
              actionPage: 'beyond-the-plate',
            })
          }
        })

        completedDonations.slice(0, 3).forEach(d => {
          const demoTag = d.source === 'demo' ? ' [Demo]' : ''
          notifyIfNew({
            title: `Delivery Confirmed${demoTag}`,
            message: `${d.deliveredKg || d.quantityKg} kg confirmed delivered to ${d.partnerName}.`,
            category: 'announcement',
            eventKey: `btp-admin-delivered-${d.id}`,
            actionLabel: 'View Impact',
            actionPage: 'beyond-the-plate',
          })
        })
      } else if (user.role === 'student') {
        completedDonations.slice(0, 2).forEach(d => {
          const demoTag = d.source === 'demo' ? ' [Demo]' : ''
          notifyIfNew({
            title: `Community Donation Completed${demoTag}`,
            message: `${d.deliveredKg || d.quantityKg} kg of safe surplus from ${d.mealDate} (${d.mealType}) was shared with ${d.partnerName}.`,
            category: 'announcement',
            eventKey: `btp-student-delivered-${d.id}`,
            actionLabel: 'Explore Beyond the Plate',
            actionPage: 'beyond-the-plate',
          })
        })

        const milestones = [250, 100, 50]
        const hit = milestones.find(m => impact.totalFoodRescuedKg >= m)
        if (hit) {
          notifyIfNew({
            title: `Community Milestone: ${hit}+ kg Rescued`,
            message: `PlateSync campus food recovery has reached ${impact.totalFoodRescuedKg} kg (${impact.estimatedMealEquivalents} est. meal equivalents at 0.4 kg/meal).`,
            category: 'announcement',
            eventKey: `btp-student-milestone-${hit}-${includeDemo ? 'demo' : 'real'}`,
            actionLabel: 'View Community Impact',
            actionPage: 'beyond-the-plate',
          })
        }

        const todayStr = new Date().toISOString().slice(0, 10)
        notifyIfNew({
          title: 'Plan Better. Waste Less. Share More.',
          message: 'Confirming or cancelling meals in the 45-minute window prevents overcooking; safe unserved surplus is shared via Beyond the Plate.',
          category: 'reminder',
          eventKey: `btp-student-awareness-${todayStr}`,
          actionLabel: 'Beyond the Plate',
          actionPage: 'beyond-the-plate',
        })
      }
    }

    evaluateBeyondNotifications()
    window.addEventListener('plateSyncSurplusUpdate', evaluateBeyondNotifications)
    return () => {
      window.removeEventListener('plateSyncSurplusUpdate', evaluateBeyondNotifications)
    }
  }, [user, addNotification])

  const markRead = useCallback((id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n))
  }, [])

  const markAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
  }, [])

  const deleteNotification = useCallback((id) => {
    setNotifications(prev => {
      const target = prev.find(n => n.id === id)
      if (target) {
        recordDismissed(userRef.current, target.eventKey || target.id)
      }
      return prev.filter(n => n.id !== id)
    })
  }, [])

  const clearAll = useCallback(() => {
    setNotifications(prev => {
      prev.forEach(n => recordDismissed(userRef.current, n.eventKey || n.id))
      return []
    })
  }, [])

  const unreadCount = useMemo(() => notifications.filter(n => !n.read).length, [notifications])

  const value = useMemo(() => ({
    notifications,
    unreadCount,
    addNotification,
    markRead,
    markAllRead,
    deleteNotification,
    clearAll,
  }), [notifications, unreadCount, addNotification, markRead, markAllRead, deleteNotification, clearAll])

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const ctx = useContext(NotificationContext)
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider')
  return ctx
}

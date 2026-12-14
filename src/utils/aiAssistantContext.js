// ─── Centralized Assistant Context Selection & Data Preparation ──────────────
// Deterministically classifies admin questions + recent history + active route
// to assemble compact, PII-free operational summaries within payload limits.
// Never sends entire localStorage or calls Gemini to classify questions.
// ---------------------------------------------------------------------------

import { getAnalyticsPrefs, toLocalDateStr } from './analyticsStorage'
import { getLiveDemandDemoMode } from './attendanceStorage'
import { getDonationDemoPrefs } from './donationStorage'
import { getInventoryDemoConsumptionPrefs } from './inventoryForecasting'
import {
  prepareAnalyticsContext,
  prepareDemandContext,
  prepareDonationContext,
  prepareFeedbackContext,
  prepareInventoryContext,
} from './aiDataPreparation'

const DOMAIN_KEYWORDS = {
  inventory: ['inventory', 'stock', 'ingredient', 'restock', 'purchase', 'buy', 'cost', 'price', 'expiry', 'expired', 'overstock', 'coverage', 'rice', 'oil', 'dal', 'milk', 'flour', 'atta'],
  demand: ['demand', 'prepare', 'preparation', 'cook', 'servings', 'booking', 'bookings', 'buffer', 'breakfast', 'lunch', 'snacks', 'dinner', 'tonight', 'today', 'tomorrow'],
  analytics: ['waste', 'wasted', 'utilization', 'attendance', 'trend', 'trends', 'performance', 'week', 'month', 'no-show', 'compare', 'weekday', 'weekend'],
  feedback: ['feedback', 'rating', 'ratings', 'complaint', 'complaining', 'review', 'satisfaction', 'hygiene', 'taste', 'quality', 'portion', 'sentiment'],
  donations: ['donate', 'donated', 'donation', 'surplus', 'beyond', 'ngo', 'shelter', 'orphanage', 'rescue', 'rescued', 'partner'],
}

export function detectModuleLabel(pathname = '/dashboard') {
  if (pathname.includes('/beyond-the-plate')) return 'Beyond the Plate'
  if (pathname.includes('/dashboard')) return 'Admin Dashboard'
  return 'PlateSync Admin'
}

export function classifyAssistantQuestion(question = '', { pathname = '/dashboard', history = [] } = {}) {
  const q = String(question || '').toLowerCase()
  const matched = new Set()

  Object.entries(DOMAIN_KEYWORDS).forEach(([domain, words]) => {
    if (words.some(w => q.includes(w))) {
      matched.add(domain)
    }
  })

  // Follow-up pronoun/continuation heuristic using the previous user turn
  const isFollowUp =
    matched.size === 0 ||
    /\b(that|those|it|them|cost|how much|what about|next week|more details|why)\b/i.test(q)

  if (isFollowUp && Array.isArray(history) && history.length > 0) {
    const recentUserText = history
      .filter(m => m.role === 'user')
      .slice(-2)
      .map(m => String(m.content || '').toLowerCase())
      .join(' ')
    Object.entries(DOMAIN_KEYWORDS).forEach(([domain, words]) => {
      if (words.some(w => recentUserText.includes(w))) {
        matched.add(domain)
      }
    })
  }

  // Cross-module executive/prioritization queries
  if (/\b(prioritize|priority|summarize|summary|overview|overall)\b/i.test(q)) {
    matched.add('analytics')
    matched.add('demand')
    matched.add('inventory')
  }

  // Page context fallback
  if (matched.size === 0) {
    if (pathname.includes('/beyond-the-plate')) matched.add('donations')
    else {
      // Cross-module general operational summary
      matched.add('analytics')
      matched.add('demand')
      matched.add('inventory')
    }
  }

  return {
    domains: Array.from(matched),
    isCrossModule: matched.size > 1,
  }
}

export function getSuggestedQuestions(pathname = '/dashboard') {
  if (pathname.includes('/beyond-the-plate')) {
    return [
      'How much surplus food have we donated so far?',
      'Which meals generate the most surplus for redistribution?',
      'What are our pending or discarded surplus batches?',
      'What should I prioritize today?',
    ]
  }
  return [
    'What should I prioritize today?',
    'Which ingredients need restocking and how much will it cost?',
    'How much food should we prepare for dinner?',
    'Which meal generates the most food waste?',
    'What are students complaining about most?',
    'How much food have we donated through Beyond the Plate?',
    'Summarize this week’s mess performance.',
    'How can we improve food utilization without shortage risk?',
  ]
}

export function buildAssistantContext({
  question = '',
  history = [],
  pathname = '/dashboard',
  demoModeOverride = null, // null = respect per-module prefs; true/false = explicit override
} = {}) {
  const { domains } = classifyAssistantQuestion(question, { pathname, history })
  const todayStr = toLocalDateStr(new Date())

  const analyticsDemo =
    demoModeOverride !== null ? demoModeOverride : getAnalyticsPrefs().includeDemoData
  const demandDemo =
    demoModeOverride !== null ? demoModeOverride : getLiveDemandDemoMode()
  const donationDemo =
    demoModeOverride !== null ? demoModeOverride : getDonationDemoPrefs().includeDemoData
  const inventoryDemo =
    demoModeOverride !== null ? demoModeOverride : getInventoryDemoConsumptionPrefs().includeDemoData

  const context = {
    activePage: detectModuleLabel(pathname),
    referenceDate: todayStr,
    selectedDomains: domains,
    dataProvenance: {},
  }

  if (domains.includes('analytics')) {
    const aCtx = prepareAnalyticsContext({ rangeKey: '7d', includeDemoData: analyticsDemo })
    context.analytics = aCtx
    context.dataProvenance.analytics = analyticsDemo ? 'mixed_actual_and_demo' : 'actual_only'
  }

  if (domains.includes('demand')) {
    const dCtx = prepareDemandContext({ mealDate: todayStr, includeDemoData: demandDemo })
    context.liveDemand = dCtx
    context.dataProvenance.liveDemand = demandDemo ? 'simulated_plus_actual' : 'actual_only'
  }

  if (domains.includes('inventory')) {
    const iCtx = prepareInventoryContext({
      periodDays: 7,
      targetCoverageDays: 7,
      includeDemoData: inventoryDemo,
    })
    context.inventory = iCtx
    context.dataProvenance.inventory = inventoryDemo
      ? 'current_snapshot_plus_demo_consumption'
      : 'current_snapshot_plus_actual_consumption'
  }

  if (domains.includes('feedback')) {
    const startDt = new Date()
    startDt.setDate(startDt.getDate() - 29)
    const fCtx = prepareFeedbackContext({
      startDate: toLocalDateStr(startDt),
      endDate: todayStr,
      includeDemo: analyticsDemo,
    })
    context.feedback = fCtx
    context.dataProvenance.feedback = analyticsDemo ? 'mixed_actual_and_demo' : 'actual_only'
  }

  if (domains.includes('donations')) {
    const donCtx = prepareDonationContext({ includeDemo: donationDemo })
    context.beyondThePlate = donCtx
    context.dataProvenance.beyondThePlate = donationDemo ? 'mixed_actual_and_demo' : 'actual_only'
  }

  const anyDemo = Object.values(context.dataProvenance).some(v => v.includes('demo') || v.includes('simulated'))
  return {
    context,
    domains,
    anyDemo,
    dateRange: { startDate: todayStr, endDate: todayStr, label: 'Current Operational Context' },
  }
}

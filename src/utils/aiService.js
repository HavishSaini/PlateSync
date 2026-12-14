// ─── Shared Frontend AI Service ──────────────────────────────────────────────
// Communicates with /api/ai/analyze via fetch, handles timeouts, request
// cancellation, duplicate in-flight request prevention, response validation,
// and 30-minute localStorage caching via aiCache.js.
// ---------------------------------------------------------------------------

import {
  AI_PROMPT_VERSION,
  buildAICacheKey,
  getCachedAIInsight,
  setCachedAIInsight,
} from './aiCache'

const AI_ENDPOINT = '/api/ai/analyze'
const CLIENT_TIMEOUT_MS = 30000

const inFlightRequests = new Map()

function isValidStructuredPayload(data, analysisType) {
  if (!data || typeof data !== 'object') return false
  if (analysisType === 'assistant') {
    return Boolean(
      typeof data.answer === 'string' &&
        Array.isArray(data.keyFindings) &&
        Array.isArray(data.recommendations) &&
        Array.isArray(data.evidence) &&
        Array.isArray(data.dataLimitations) &&
        Array.isArray(data.suggestedFollowUps)
    )
  }
  return Boolean(
    typeof data.summary === 'string' &&
      Array.isArray(data.keyFindings) &&
      Array.isArray(data.recommendations) &&
      Array.isArray(data.warnings) &&
      Array.isArray(data.dataLimitations)
  )
}

/**
 * Core AI analysis client.
 * Never runs automatically on mount — call only from explicit user actions.
 */
export async function analyzeWithAI(
  analysisType,
  context,
  {
    dateRange = null,
    includeDemoData = false,
    question = '',
    history = [],
    cacheScope = '',
    filters = {},
    modelHint = 'default',
    forceRefresh = false,
    signal = null,
  } = {}
) {
  const boundedHistory =
    analysisType === 'assistant' && Array.isArray(history)
      ? history.slice(-8).map(m => ({ role: m.role, content: String(m.content || '').slice(0, 600) }))
      : []

  const cacheKey = buildAICacheKey({
    analysisType,
    context,
    filters: { ...filters, dateRange, cacheScope, history: boundedHistory },
    model: modelHint,
    includeDemoData,
    promptVersion: AI_PROMPT_VERSION,
    question,
  })

  if (!forceRefresh) {
    const cached = getCachedAIInsight(cacheKey)
    if (cached && isValidStructuredPayload(cached.data, analysisType)) {
      return {
        ok: true,
        fromCache: true,
        analysisType,
        model: cached.model,
        promptVersion: cached.promptVersion,
        generatedAt: cached.generatedAt,
        data: cached.data,
      }
    }
  }

  // Deduplicate identical concurrent in-flight requests
  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)
  }

  const runPromise = (async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS)

    const onExternalAbort = () => controller.abort()
    if (signal) {
      if (signal.aborted) controller.abort()
      else signal.addEventListener('abort', onExternalAbort, { once: true })
    }

    try {
      const response = await fetch(AI_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          analysisType,
          context,
          dateRange,
          includeDemoData: Boolean(includeDemoData),
          question: String(question || '').trim() || undefined,
          history: boundedHistory.length > 0 ? boundedHistory : undefined,
        }),
      })

      const contentType = response.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) {
        return {
          ok: false,
          code: 'ENDPOINT_UNAVAILABLE',
          error:
            'AI serverless endpoint (/api/ai/analyze) is unavailable in plain Vite dev mode. Run "npx vercel dev" locally or deploy to Vercel.',
        }
      }

      const json = await response.json()
      if (!response.ok || !json?.ok) {
        return {
          ok: false,
          code: json?.code || `HTTP_${response.status}`,
          error: json?.error || `AI request failed with status ${response.status}.`,
        }
      }

      if (!isValidStructuredPayload(json.data, analysisType)) {
        return {
          ok: false,
          code: 'INVALID_RESPONSE',
          error: 'Received an unexpected AI response structure.',
        }
      }

      const result = {
        ok: true,
        fromCache: false,
        analysisType: json.analysisType || analysisType,
        model: json.model || 'gemini-3.5-flash-lite',
        promptVersion: json.promptVersion || AI_PROMPT_VERSION,
        generatedAt: json.generatedAt || new Date().toISOString(),
        data: json.data,
      }

      setCachedAIInsight(cacheKey, {
        model: result.model,
        promptVersion: result.promptVersion,
        generatedAt: result.generatedAt,
        data: result.data,
      })

      return result
    } catch (err) {
      if (err?.name === 'AbortError') {
        return {
          ok: false,
          code: 'REQUEST_TIMEOUT',
          error: 'AI request timed out or was cancelled.',
        }
      }
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        error: 'Network error while reaching /api/ai/analyze.',
      }
    } finally {
      clearTimeout(timer)
      if (signal) signal.removeEventListener('abort', onExternalAbort)
      inFlightRequests.delete(cacheKey)
    }
  })()

  inFlightRequests.set(cacheKey, runPromise)
  return runPromise
}

export function getAnalyticsInsights(context, options = {}) {
  return analyzeWithAI('analytics', context, options)
}

export function getInventoryInsights(context, options = {}) {
  return analyzeWithAI('inventory', context, options)
}

export function getDemandInsights(context, options = {}) {
  return analyzeWithAI('demand', context, options)
}

export function getFeedbackInsights(context, options = {}) {
  return analyzeWithAI('feedback', context, options)
}

export function getDonationInsights(context, options = {}) {
  return analyzeWithAI('donations', context, options)
}

export function getReportSummaryInsights(context, options = {}) {
  return analyzeWithAI('report-summary', context, options)
}

export function askAssistant(context, options = {}) {
  return analyzeWithAI('assistant', context, options)
}

export function testAIConnection(options = {}) {
  return analyzeWithAI(
    'analytics',
    {
      connectionTest: true,
      note: 'Minimal fixed connection check from PlateSync Admin Analytics.',
      sampleSummary: { totalMealsTracked: 4 },
    },
    { ...options, forceRefresh: true }
  )
}

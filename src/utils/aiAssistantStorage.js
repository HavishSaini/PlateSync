// ─── Browser-Local Assistant Chat History Storage ────────────────────────────
// Persists bounded, admin-scoped conversations in localStorage under
// plateSyncAiAssistantHistory. Never stores API keys, passwords, or raw
// operational payloads. Browser-local only (not cross-device or server-auth).
// ---------------------------------------------------------------------------

export const AI_ASSISTANT_HISTORY_KEY = 'plateSyncAiAssistantHistory'
export const MAX_CONVERSATIONS_PER_ADMIN = 10
export const MAX_MESSAGES_PER_CONVERSATION = 30

export function getAdminScopeKey(user) {
  if (!user || user.role !== 'admin' || !user.email) return null
  return String(user.email).trim().toLowerCase()
}

function safeReadStore() {
  try {
    const raw = localStorage.getItem(AI_ASSISTANT_HISTORY_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function safeWriteStore(obj) {
  try {
    localStorage.setItem(AI_ASSISTANT_HISTORY_KEY, JSON.stringify(obj))
    return true
  } catch {
    return false
  }
}

function sanitizeMessage(msg) {
  if (!msg || typeof msg !== 'object') return null
  const role = msg.role === 'assistant' ? 'assistant' : 'user'
  const text = String(msg.text || '').slice(0, 2600)
  if (!text) return null
  return {
    id: String(msg.id || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    role,
    text,
    structured: msg.structured && typeof msg.structured === 'object' ? msg.structured : null,
    model: msg.model ? String(msg.model) : null,
    dataSourceLabel: msg.dataSourceLabel ? String(msg.dataSourceLabel) : null,
    timestamp: msg.timestamp || new Date().toISOString(),
    isError: Boolean(msg.isError),
  }
}

function sanitizeConversation(conv) {
  if (!conv || typeof conv !== 'object' || !conv.id) return null
  const messages = Array.isArray(conv.messages)
    ? conv.messages.map(sanitizeMessage).filter(Boolean).slice(-MAX_MESSAGES_PER_CONVERSATION)
    : []
  return {
    id: String(conv.id),
    title: String(conv.title || 'New Conversation').slice(0, 80),
    createdAt: conv.createdAt || new Date().toISOString(),
    updatedAt: conv.updatedAt || conv.createdAt || new Date().toISOString(),
    messages,
  }
}

export function createNewConversation(title = 'New Conversation') {
  const nowIso = new Date().toISOString()
  return {
    id: `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: String(title || 'New Conversation').slice(0, 80),
    createdAt: nowIso,
    updatedAt: nowIso,
    messages: [],
  }
}

export function loadAdminAssistantState(user) {
  const scope = getAdminScopeKey(user)
  if (!scope) return { conversations: [], activeConversationId: null }

  const store = safeReadStore()
  const adminBucket = store[scope]
  if (!adminBucket || typeof adminBucket !== 'object') {
    const first = createNewConversation()
    return { conversations: [first], activeConversationId: first.id }
  }

  const conversations = Array.isArray(adminBucket.conversations)
    ? adminBucket.conversations
        .map(sanitizeConversation)
        .filter(Boolean)
        .slice(0, MAX_CONVERSATIONS_PER_ADMIN)
    : []

  if (conversations.length === 0) {
    const first = createNewConversation()
    return { conversations: [first], activeConversationId: first.id }
  }

  const activeId = conversations.some(c => c.id === adminBucket.activeConversationId)
    ? adminBucket.activeConversationId
    : conversations[0].id

  return { conversations, activeConversationId: activeId }
}

export function saveAdminAssistantState(user, { conversations = [], activeConversationId = null }) {
  const scope = getAdminScopeKey(user)
  if (!scope) return false

  const store = safeReadStore()
  const boundedConvs = conversations
    .map(sanitizeConversation)
    .filter(Boolean)
    .slice(0, MAX_CONVERSATIONS_PER_ADMIN)

  store[scope] = {
    activeConversationId: activeConversationId || boundedConvs[0]?.id || null,
    conversations: boundedConvs,
  }

  return safeWriteStore(store)
}

export function clearAdminAssistantHistory(user) {
  const scope = getAdminScopeKey(user)
  if (!scope) return false
  const store = safeReadStore()
  delete store[scope]
  return safeWriteStore(store)
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faRobot,
  faXmark,
  faMinus,
  faExpand,
  faPlus,
  faTrash,
  faSpinner,
} from '@fortawesome/free-solid-svg-icons'
import { askAssistant } from '../../../utils/aiService'
import {
  buildAssistantContext,
  detectModuleLabel,
  getSuggestedQuestions,
} from '../../../utils/aiAssistantContext'
import {
  clearAdminAssistantHistory,
  createNewConversation,
  getAdminScopeKey,
  loadAdminAssistantState,
  saveAdminAssistantState,
} from '../../../utils/aiAssistantStorage'
import AIAssistantInput from './AIAssistantInput'
import AIAssistantMessage from './AIAssistantMessage'
import AIAssistantSuggestions from './AIAssistantSuggestions'

export default function AIAssistantPanel({ user, onClose }) {
  const { pathname } = useLocation()
  const [minimized, setMinimized] = useState(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [demoModeChoice, setDemoModeChoice] = useState('auto') // 'auto' | 'actual' | 'demo'
  const [lastFailedQuestion, setLastFailedQuestion] = useState('')

  const [chatState, setChatState] = useState(() => loadAdminAssistantState(user))
  const abortRef = useRef(null)
  const reqSeqRef = useRef(0)
  const activeConvRef = useRef(chatState.activeConversationId)
  const messagesEndRef = useRef(null)
  const scrollWrapRef = useRef(null)

  const activeConversation = useMemo(
    () =>
      chatState.conversations.find(c => c.id === chatState.activeConversationId) ||
      chatState.conversations[0],
    [chatState]
  )

  useEffect(() => {
    activeConvRef.current = activeConversation?.id || null
  }, [activeConversation?.id])

  // Persist changes to browser-local storage
  useEffect(() => {
    if (getAdminScopeKey(user)) {
      saveAdminAssistantState(user, chatState)
    }
  }, [user, chatState])

  // Cleanup active request on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  // Lock background page scroll on mobile full-screen assistant drawer
  useEffect(() => {
    if (minimized || typeof window === 'undefined' || window.innerWidth > 600) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [minimized])

  const scrollToBottom = () => {
    const el = scrollWrapRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140
    if (nearBottom || loading) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  useEffect(() => {
    scrollToBottom()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversation?.messages?.length, loading])

  const moduleLabel = detectModuleLabel(pathname)
  const suggestedQuestions = useMemo(() => getSuggestedQuestions(pathname), [pathname])

  const demoOverride =
    demoModeChoice === 'actual' ? false : demoModeChoice === 'demo' ? true : null

  const updateActiveMessages = (convId, updater) => {
    setChatState(prev => {
      const nextConvs = prev.conversations.map(c => {
        if (c.id !== convId) return c
        const nextMsgs = updater(c.messages || [])
        const firstUser = nextMsgs.find(m => m.role === 'user')
        return {
          ...c,
          title: firstUser ? firstUser.text.slice(0, 48) : c.title,
          updatedAt: new Date().toISOString(),
          messages: nextMsgs.slice(-30),
        }
      })
      return { ...prev, conversations: nextConvs }
    })
  }

  const handleSendQuestion = async (rawText) => {
    const questionText = String(rawText ?? input).trim()
    if (!questionText || loading || !activeConversation) return

    const convId = activeConversation.id
    const mySeq = ++reqSeqRef.current
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setInput('')
    setLastFailedQuestion('')
    setLoading(true)

    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: questionText,
      timestamp: new Date().toISOString(),
    }

    const boundedHistory = (activeConversation.messages || [])
      .filter(m => !m.isError)
      .slice(-8)
      .map(m => ({ role: m.role, content: m.text }))

    updateActiveMessages(convId, msgs => [...msgs, userMsg])

    const { context, anyDemo, dateRange } = buildAssistantContext({
      question: questionText,
      history: boundedHistory,
      pathname,
      demoModeOverride: demoOverride,
    })

    const res = await askAssistant(context, {
      question: questionText,
      history: boundedHistory,
      dateRange,
      includeDemoData: anyDemo,
      cacheScope: `${getAdminScopeKey(user)}:${convId}`,
      filters: { pathname, demoModeChoice },
      signal: controller.signal,
    })

    if (
      controller.signal.aborted ||
      reqSeqRef.current !== mySeq ||
      activeConvRef.current !== convId
    ) {
      return
    }

    setLoading(false)

    if (res.ok && res.data) {
      const assistantMsg = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: res.data.answer,
        structured: res.data,
        model: res.model,
        dataSourceLabel: anyDemo ? 'Includes Demo' : 'Actual Only',
        timestamp: res.generatedAt || new Date().toISOString(),
      }
      updateActiveMessages(convId, msgs => [...msgs, assistantMsg])
    } else {
      setLastFailedQuestion(questionText)
      const errMsg = {
        id: `e_${Date.now()}`,
        role: 'assistant',
        text: res.error || 'Unable to generate a response right now.',
        isError: true,
        timestamp: new Date().toISOString(),
      }
      updateActiveMessages(convId, msgs => [...msgs, errMsg])
    }
  }

  const handleStop = () => {
    reqSeqRef.current += 1
    abortRef.current?.abort()
    setLoading(false)
  }

  const handleNewConversation = () => {
    handleStop()
    const fresh = createNewConversation()
    setChatState(prev => ({
      activeConversationId: fresh.id,
      conversations: [fresh, ...prev.conversations].slice(0, 10),
    }))
  }

  const handleClearHistory = () => {
    handleStop()
    clearAdminAssistantHistory(user)
    const fresh = createNewConversation()
    setChatState({
      activeConversationId: fresh.id,
      conversations: [fresh],
    })
  }

  const messages = activeConversation?.messages || []

  return (
    <aside
      className={`aia-drawer${minimized ? ' minimized' : ''}`}
      role="dialog"
      aria-label="PlateSync AI Assistant"
    >
      <div className="aia-header">
        <div className="aia-header-title">
          <FontAwesomeIcon icon={faRobot} style={{ fontSize: 18 }} />
          <div>
            <h3>PlateSync AI</h3>
            <span>Powered by Google Gemini · gemini-3.5-flash-lite</span>
          </div>
        </div>

        <div className="aia-header-actions">
          <button
            type="button"
            className="aia-icon-btn"
            onClick={handleNewConversation}
            title="New conversation"
            aria-label="New conversation"
          >
            <FontAwesomeIcon icon={faPlus} />
          </button>
          <button
            type="button"
            className="aia-icon-btn"
            onClick={handleClearHistory}
            title="Clear chat history"
            aria-label="Clear chat history"
          >
            <FontAwesomeIcon icon={faTrash} />
          </button>
          <button
            type="button"
            className="aia-icon-btn"
            onClick={() => setMinimized(m => !m)}
            title={minimized ? 'Expand assistant' : 'Minimize assistant'}
            aria-label={minimized ? 'Expand assistant' : 'Minimize assistant'}
          >
            <FontAwesomeIcon icon={minimized ? faExpand : faMinus} />
          </button>
          <button
            type="button"
            className="aia-icon-btn"
            onClick={onClose}
            title="Close PlateSync AI"
            aria-label="Close PlateSync AI"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>
      </div>

      {!minimized && (
        <>
          <div className="aia-context-bar">
            <span>
              <strong>Context:</strong> {moduleLabel}
            </span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span>Data:</span>
              <select
                className="ai-select"
                style={{ padding: '2px 6px', fontSize: 11 }}
                value={demoModeChoice}
                onChange={e => setDemoModeChoice(e.target.value)}
                aria-label="Assistant data source mode"
              >
                <option value="auto">Module Defaults</option>
                <option value="actual">Actual Only</option>
                <option value="demo">Include Demo</option>
              </select>
            </label>
          </div>

          <div className="aia-messages" ref={scrollWrapRef}>
            {messages.length === 0 ? (
              <div className="aia-msg assistant">
                <p style={{ margin: '0 0 8px', fontWeight: 700 }}>
                  Hello, Admin! I&apos;m your PlateSync AI Assistant.
                </p>
                <p style={{ margin: '0 0 8px' }}>
                  I can help you understand meal demand, attendance, inventory, student feedback,
                  food waste, and community impact using the operational data available in PlateSync.
                </p>
                <p style={{ margin: 0 }}>What would you like to know today?</p>
                <AIAssistantSuggestions
                  questions={suggestedQuestions}
                  onSelect={(q) => handleSendQuestion(q)}
                  disabled={loading}
                />
              </div>
            ) : (
              messages.map(msg => (
                <AIAssistantMessage
                  key={msg.id}
                  message={msg}
                  onFollowUp={(q) => handleSendQuestion(q)}
                  onRetry={
                    msg.isError && lastFailedQuestion
                      ? () => handleSendQuestion(lastFailedQuestion)
                      : undefined
                  }
                />
              ))
            )}

            {loading && (
              <div className="aia-msg assistant">
                <FontAwesomeIcon icon={faSpinner} spin style={{ marginRight: 7, color: 'var(--accent)' }} />
                Analyzing PlateSync operational data...
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <AIAssistantInput
            value={input}
            onChange={setInput}
            onSend={() => handleSendQuestion()}
            onStop={handleStop}
            loading={loading}
          />
        </>
      )}
    </aside>
  )
}

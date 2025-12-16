'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { MdSend, MdAdd, MdMenu, MdX, MdDelete, MdContentCopy, MdCheck } from 'react-icons/md'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

interface Conversation {
  id: string
  title: string
  messages: Message[]
  created_at: Date
}

const AGENT_ID = '6940ec213cc5fbe223af8f08'

const SUGGESTED_PROMPTS = [
  'Tell me about the key features of this knowledge base',
  'How can I effectively use this chatbot?',
  'What are the best practices for asking questions?'
]

export default function ChatbotPage() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [hoveredMessageId, setHoveredMessageId] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Load conversations from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('conversations')
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        setConversations(parsed)
        if (parsed.length > 0) {
          setCurrentConversationId(parsed[0].id)
          setMessages(parsed[0].messages)
        }
      } catch (e) {
        console.error('Failed to load conversations:', e)
      }
    }
  }, [])

  // Save conversations to localStorage
  useEffect(() => {
    if (conversations.length > 0) {
      localStorage.setItem('conversations', JSON.stringify(conversations))
    }
  }, [conversations])

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Auto-collapse sidebar on mobile
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setSidebarOpen(false)
      } else {
        setSidebarOpen(true)
      }
    }

    window.addEventListener('resize', handleResize)
    handleResize()
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const generateConversationTitle = (firstMessage: string) => {
    return firstMessage.substring(0, 40) + (firstMessage.length > 40 ? '...' : '')
  }

  const createNewChat = () => {
    const newId = `conv-${Date.now()}`
    const newConversation: Conversation = {
      id: newId,
      title: 'New Conversation',
      messages: [],
      created_at: new Date(),
    }
    setConversations([newConversation, ...conversations])
    setCurrentConversationId(newId)
    setMessages([])
    setError(null)
  }

  const deleteConversation = (id: string) => {
    const updated = conversations.filter(c => c.id !== id)
    setConversations(updated)
    if (currentConversationId === id) {
      if (updated.length > 0) {
        setCurrentConversationId(updated[0].id)
        setMessages(updated[0].messages)
      } else {
        setCurrentConversationId(null)
        setMessages([])
      }
    }
  }

  const selectConversation = (id: string) => {
    const conv = conversations.find(c => c.id === id)
    if (conv) {
      setCurrentConversationId(id)
      setMessages(conv.messages)
      setError(null)
    }
    if (window.innerWidth < 1024) {
      setSidebarOpen(false)
    }
  }

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 2000)
    })
  }

  const sendMessage = useCallback(
    async (messageText: string) => {
      if (!messageText.trim() || loading) return

      // Create user message
      const userMessage: Message = {
        id: `msg-${Date.now()}`,
        role: 'user',
        content: messageText,
        timestamp: new Date(),
      }

      const newMessages = [...messages, userMessage]
      setMessages(newMessages)
      setInput('')
      setError(null)
      setLoading(true)

      try {
        // Update conversation if first message
        if (!currentConversationId) {
          createNewChat()
        }

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: messageText,
            agent_id: AGENT_ID,
            conversation_history: newMessages.map(m => ({
              role: m.role,
              content: m.content
            })),
          }),
        })

        const data = await response.json()

        if (data.success) {
          // Extract response text
          let responseText = ''
          if (typeof data.response === 'string') {
            responseText = data.response
          } else if (data.response && typeof data.response === 'object') {
            responseText = data.response.response ||
                          data.response.message ||
                          data.response.result ||
                          JSON.stringify(data.response)
          } else {
            responseText = data.raw_response || 'No response received'
          }

          const assistantMessage: Message = {
            id: `msg-${Date.now()}`,
            role: 'assistant',
            content: responseText,
            timestamp: new Date(),
          }

          const updatedMessages = [...newMessages, assistantMessage]
          setMessages(updatedMessages)

          // Update conversation
          setConversations(convs =>
            convs.map(c => {
              if (c.id === currentConversationId) {
                // Update title on first message
                const title = c.title === 'New Conversation'
                  ? generateConversationTitle(messageText)
                  : c.title
                return { ...c, messages: updatedMessages, title }
              }
              return c
            })
          )
        } else {
          setError(data.error || 'Failed to get response')
        }
      } catch (err) {
        setError('Failed to send message: ' + (err instanceof Error ? err.message : String(err)))
        console.error('Chat error:', err)
      } finally {
        setLoading(false)
      }
    },
    [messages, loading, currentConversationId]
  )

  const handleSendClick = () => {
    sendMessage(input)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value)
    // Auto-expand textarea
    e.target.style.height = 'auto'
    const newHeight = Math.min(e.target.scrollHeight, 120)
    e.target.style.height = newHeight + 'px'
  }

  const currentConversation = conversations.find(c => c.id === currentConversationId)

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 overflow-hidden">
      {/* Sidebar Overlay (Mobile) */}
      {sidebarOpen && window.innerWidth < 1024 && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`fixed lg:relative z-40 w-64 h-screen bg-slate-100 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-all duration-300 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Sidebar Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">Lyra Chat</h2>
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors"
              aria-label="Close sidebar"
            >
              <MdX size={20} className="text-slate-600 dark:text-slate-400" />
            </button>
          </div>
          <button
            onClick={createNewChat}
            className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-lg transition-colors font-medium"
          >
            <MdAdd size={20} />
            New Chat
          </button>
        </div>

        {/* Chat History */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {conversations.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
              No conversations yet
            </p>
          ) : (
            conversations.map(conv => (
              <div
                key={conv.id}
                className={`group p-3 rounded-lg cursor-pointer transition-all ${
                  currentConversationId === conv.id
                    ? 'bg-indigo-100 dark:bg-indigo-900/30 border border-indigo-300 dark:border-indigo-700'
                    : 'hover:bg-slate-200 dark:hover:bg-slate-800 border border-transparent'
                }`}
                onClick={() => selectConversation(conv.id)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-50 truncate">
                      {conv.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {getRelativeTime(conv.created_at)}
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteConversation(conv.id)
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-100 dark:hover:bg-red-900/30 rounded transition-all ml-2 flex-shrink-0"
                    aria-label="Delete conversation"
                  >
                    <MdDelete size={16} className="text-red-600 dark:text-red-400" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              aria-label="Toggle sidebar"
            >
              <MdMenu size={24} className="text-slate-600 dark:text-slate-400" />
            </button>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">Knowledge Base Chatbot</h1>
          </div>
          <button
            onClick={createNewChat}
            className="hidden sm:flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg transition-colors font-medium"
          >
            <MdAdd size={20} />
            New Chat
          </button>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="text-center max-w-md">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
                  <span className="text-2xl">💬</span>
                </div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50 mb-2">
                  Welcome to Lyra
                </h2>
                <p className="text-slate-600 dark:text-slate-400 mb-8">
                  Ask me anything about our knowledge base. Start with one of the suggestions below or type your own question.
                </p>
                <div className="space-y-3">
                  {SUGGESTED_PROMPTS.map((prompt, idx) => (
                    <button
                      key={idx}
                      onClick={() => sendMessage(prompt)}
                      disabled={loading}
                      className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors text-sm text-slate-700 dark:text-slate-300 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg, idx) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  onMouseEnter={() => setHoveredMessageId(msg.id)}
                  onMouseLeave={() => setHoveredMessageId(null)}
                >
                  <div
                    className={`max-w-2xl flex gap-3 ${
                      msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    {/* Avatar */}
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                        msg.role === 'user'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {msg.role === 'user' ? 'U' : 'A'}
                    </div>

                    {/* Message Content */}
                    <div className="flex-1 flex flex-col gap-2">
                      <div
                        className={`px-4 py-3 rounded-2xl ${
                          msg.role === 'user'
                            ? 'bg-indigo-600 text-white rounded-br-none'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-50 rounded-bl-none'
                        }`}
                      >
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                      </div>

                      {/* Message Actions */}
                      {hoveredMessageId === msg.id && (
                        <div className="flex items-center gap-2 px-1">
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {msg.timestamp.toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                          <button
                            onClick={() => copyToClipboard(msg.content, msg.id)}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors"
                            title="Copy message"
                            aria-label="Copy message"
                          >
                            {copiedId === msg.id ? (
                              <MdCheck size={16} className="text-green-600 dark:text-green-400" />
                            ) : (
                              <MdContentCopy size={16} className="text-slate-500 dark:text-slate-400" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center flex-shrink-0">
                      <span className="text-slate-700 dark:text-slate-300">A</span>
                    </div>
                    <div className="flex items-center gap-2 px-4 py-3 rounded-2xl rounded-bl-none bg-slate-200 dark:bg-slate-700">
                      <div className="flex gap-1">
                        {[0, 1, 2].map(i => (
                          <div
                            key={i}
                            className="w-2 h-2 rounded-full bg-slate-500 dark:bg-slate-400 animate-bounce"
                            style={{ animationDelay: `${i * 0.15}s` }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <div className="flex justify-center">
                  <div className="max-w-md bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
                    <p className="text-sm font-medium text-red-800 dark:text-red-200 mb-3">
                      {error}
                    </p>
                    <button
                      onClick={() => {
                        setError(null)
                        if (messages.length > 0) {
                          const lastUserMessage = [...messages]
                            .reverse()
                            .find(m => m.role === 'user')
                          if (lastUserMessage) {
                            sendMessage(lastUserMessage.content)
                          }
                        }
                      }}
                      className="text-sm px-3 py-2 bg-red-100 dark:bg-red-900/30 hover:bg-red-200 dark:hover:bg-red-900/50 text-red-800 dark:text-red-200 rounded transition-colors font-medium"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Input Area */}
        <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6">
          <div className="max-w-4xl mx-auto">
            <div className="flex gap-3">
              <div className="flex-1 relative">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={handleInputChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Type your message... (Shift+Enter for new line)"
                  disabled={loading}
                  rows={1}
                  className="w-full px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 placeholder-slate-500 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-400 focus:border-transparent resize-none"
                  style={{ minHeight: '40px', maxHeight: '120px' }}
                />
                <div className="absolute bottom-2 right-3 text-xs text-slate-400 dark:text-slate-500 pointer-events-none">
                  {input.length} / 4000
                </div>
              </div>
              <button
                onClick={handleSendClick}
                disabled={!input.trim() || loading}
                className="flex-shrink-0 w-10 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white disabled:text-slate-400 dark:disabled:text-slate-500 transition-colors flex items-center justify-center"
                title="Send message"
                aria-label="Send message"
              >
                <MdSend size={20} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function getRelativeTime(date: Date): string {
  const now = new Date()
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (seconds < 60) return 'Just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`

  return date.toLocaleDateString()
}

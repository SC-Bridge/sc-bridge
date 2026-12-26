import { useState, useEffect, useRef } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useChats, useChat, sendChatMessage, deleteChat, renameChat } from '../hooks/useAPI'
import { parseLootUuid } from '../lib/lootLinks'
import { accountName, analysisAccountsValue } from '../lib/accounts'
import AccountFilter from '../components/AccountFilter'
import Button from '../ui/Button'
import IconButton from '../ui/IconButton'
import TextArea from '../ui/TextArea'
import Markdown from '../ui/Markdown'
import { focusRing } from '../ui/focusRing'
import ConfirmDelete from './Insights/ConfirmDelete'

/**
 * "Chat about my fleet" on Insights' AI analysis tab (rebuilt on the kit in
 * UX overhaul plan 45). Multi-turn, saved per conversation. The provider and
 * model come from the selector above it. With 2+ RSI accounts
 * (`accountFilter.active`) each chat has an account scope: a new chat starts
 * from the page's account filter, and changing it applies from the next
 * message.
 */

// Item links (/loot/<uuid>) open the item's page in a new tab, like every
// other link, so the conversation stays where it is.
function ChatLink({ href, children }) {
  const uuid = parseLootUuid(href)
  return (
    <a href={uuid ? `/loot/${uuid}/detail` : href} target="_blank" rel="noopener noreferrer">{children}</a>
  )
}

export default function FleetChat({ provider, model, accounts, accountFilter }) {
  const { data: chatsData, refetch: refetchChats } = useChats()
  const chats = chatsData?.chats || []

  const [activeChatId, setActiveChatId] = useState(null)
  const { data: chatData } = useChat(activeChatId)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [confirming, setConfirming] = useState(null)
  const threadRef = useRef(null)

  // The chat's account scope (a set of ids). `scopeDirty` marks a change the
  // server has not seen yet; it is sent with the next message.
  const showScope = !!accountFilter?.active && Array.isArray(accounts)
  const [scopeIds, setScopeIds] = useState(() => new Set(accountFilter?.selectedIds ?? []))
  const [scopeDirty, setScopeDirty] = useState(false)
  const pageSelection = accountFilter?.selectedIds

  // A new chat follows the page's account filter until the scope is changed here.
  useEffect(() => {
    if (!activeChatId && !scopeDirty && pageSelection) setScopeIds(new Set(pageSelection))
  }, [activeChatId, scopeDirty, pageSelection])

  // Load a saved conversation when one is chosen.
  useEffect(() => {
    if (activeChatId && chatData?.messages) {
      setMessages(chatData.messages.map((m) => ({ role: m.role, content: m.content })))
      if (showScope && chatData.chat) {
        const names = chatData.chat.accounts
        const ids = names ? accounts.filter((a) => names.includes(accountName(a))).map((a) => a.id) : accounts.map((a) => a.id)
        setScopeIds(new Set(ids))
        setScopeDirty(false)
      }
    }
  }, [activeChatId, chatData, showScope, accounts])

  const scopeFilter = {
    active: showScope,
    selectedIds: scopeIds,
    isAll: showScope && scopeIds.size === accounts.length,
    selectAll: () => {
      setScopeIds(new Set(accounts.map((a) => a.id)))
      setScopeDirty(true)
    },
    toggle: (id) => {
      const next = new Set(scopeIds)
      if (next.has(id)) {
        if (next.size === 1) return
        next.delete(id)
      } else {
        next.add(id)
      }
      setScopeIds(next)
      setScopeDirty(true)
    },
  }
  const scopeLabel = showScope
    ? scopeFilter.isAll
      ? 'All accounts'
      : accounts.filter((a) => scopeIds.has(a.id)).map(accountName).join(', ')
    : ''

  // Keep the thread scrolled to the latest message.
  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, sending])

  const newChat = () => {
    setActiveChatId(null)
    setMessages([])
    setError(null)
    setScopeDirty(false)
  }

  const handleSend = async () => {
    const text = input.trim()
    if (!text || sending) return
    setError(null)
    setInput('')
    setMessages((prev) => [...prev, { role: 'user', content: text }])
    setSending(true)
    try {
      // A new chat sends its starting scope; a saved chat only a changed one.
      const accountsValue = showScope && (!activeChatId || scopeDirty) ? analysisAccountsValue(scopeFilter) : undefined
      const res = await sendChatMessage({
        chat_id: activeChatId || undefined,
        provider,
        model,
        message: text,
        accounts: accountsValue,
      })
      setScopeDirty(false)
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply, toolsUsed: res.tools_used }])
      if (!activeChatId && res.chat_id) setActiveChatId(res.chat_id)
      refetchChats()
    } catch (e) {
      setError(e.message || 'The message was not sent.')
    } finally {
      setSending(false)
    }
  }

  const handleDelete = async () => {
    const id = confirming
    setConfirming(null)
    try {
      await deleteChat(id)
      if (id === activeChatId) newChat()
      refetchChats()
    } catch (e) {
      setError(e.message || 'The chat was not deleted.')
    }
  }

  const startRename = (c) => {
    setEditingId(c.id)
    setEditingTitle(c.title || '')
  }

  const submitRename = async () => {
    const id = editingId
    const title = editingTitle.trim()
    setEditingId(null)
    if (!id || !title) return
    try {
      await renameChat(id, title)
      refetchChats()
    } catch (e) {
      setError(e.message || 'The chat was not renamed.')
    }
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-[16rem_minmax(0,1fr)]">
      <section aria-labelledby="your-chats" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="your-chats" className="font-wide text-lg font-semibold text-ink">Your chats</h2>
          <Button variant="secondary" onClick={newChat}><Plus aria-hidden="true" className="h-4 w-4" />New chat</Button>
        </div>
        {chats.length === 0 && <p className="text-sm text-ink-muted">Your saved chats show here.</p>}
        <ul aria-label="Your chats" className="space-y-1">
          {chats.map((c) => {
            const title = c.title || 'Untitled chat'
            const active = activeChatId === c.id
            return (
              <li key={c.id} className={`flex items-center gap-1 rounded-lg border ${active ? 'border-ink bg-surface-raised' : 'border-line'}`}>
                {editingId === c.id ? (
                  <input
                    aria-label="Chat name"
                    autoFocus
                    value={editingTitle}
                    maxLength={80}
                    onChange={(e) => setEditingTitle(e.target.value)}
                    onBlur={submitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); submitRename() }
                      if (e.key === 'Escape') { e.preventDefault(); setEditingId(null) }
                    }}
                    className={`m-1 min-h-11 min-w-0 flex-1 rounded-md border border-line bg-surface-card px-2 text-base text-ink ${focusRing}`}
                  />
                ) : (
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    title={title}
                    onClick={() => setActiveChatId(c.id)}
                    className={`min-h-11 min-w-0 flex-1 truncate rounded-lg px-3 text-left text-sm text-ink ${focusRing}`}
                  >
                    {title}
                  </button>
                )}
                <IconButton label={`Rename ${title}`} icon={Pencil} onClick={() => startRename(c)} />
                <IconButton label={`Delete ${title}`} icon={Trash2} onClick={() => setConfirming(c.id)} />
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-label="Conversation" className="flex min-h-[28rem] flex-col rounded-2xl border border-line bg-surface-card">
        {showScope && (
          <div className="space-y-2 border-b border-line p-4">
            <p className="text-sm text-ink-muted">{`Scope: ${scopeLabel}`}</p>
            <AccountFilter accounts={accounts} filter={scopeFilter} />
            {scopeDirty && activeChatId && <p className="text-sm text-ink-muted">Scope changes from your next message.</p>}
          </div>
        )}
        <div ref={threadRef} className="max-h-[60vh] flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && !sending && (
            <div className="space-y-1 py-8 text-center">
              <p className="text-base text-ink">Ask anything about your fleet.</p>
              <p className="text-sm text-ink-muted">For example: What should I buy next for mining? Is my Hermes worth keeping?</p>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              <div className={`max-w-[85%] rounded-xl px-4 py-3 ${m.role === 'user' ? 'bg-surface-raised' : 'border border-line'}`}>
                <p className="sr-only">{m.role === 'user' ? 'You said:' : 'The AI said:'}</p>
                {m.role === 'user' ? (
                  <p className="whitespace-pre-wrap text-base text-ink">{m.content}</p>
                ) : (
                  <>
                    <Markdown components={{ a: ChatLink }}>{m.content}</Markdown>
                    {Array.isArray(m.toolsUsed) && m.toolsUsed.length > 0 && (
                      <p className="mt-2 text-sm text-ink-muted">{`Looked up: ${[...new Set(m.toolsUsed)].join(', ')}`}</p>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
          {sending && <p role="status" className="text-sm text-ink-muted">Thinking…</p>}
        </div>

        {error && <p role="alert" className="border-t border-line px-4 py-3 text-base text-ink">{error}</p>}

        <div className="flex flex-wrap items-end gap-3 border-t border-line p-4">
          <TextArea
            label="Message"
            value={input}
            onChange={setInput}
            onKeyDown={onKeyDown}
            placeholder="Ask about your fleet…"
            rows={2}
            maxLength={2000}
            className="min-w-0 flex-1 basis-64"
          />
          <Button onClick={handleSend} disabled={sending || !input.trim()}>Send</Button>
        </div>
      </section>

      <ConfirmDelete
        open={confirming !== null}
        onOpenChange={(o) => { if (!o) setConfirming(null) }}
        title="Delete this chat?"
        onConfirm={handleDelete}
      />
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'

async function api(path, options) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('agent_token') || ''}` },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401) {
    localStorage.removeItem('agent_token')
    window.dispatchEvent(new Event('agent-logout'))
  }
  if (!res.ok) throw new Error(data.detail || `Request failed (${res.status})`)
  return data
}

const SENTIMENT_STYLE = {
  Positive: 'bg-emerald-100 text-emerald-800',
  Neutral: 'bg-slate-200 text-slate-700',
  Negative: 'bg-rose-100 text-rose-800',
}

function Badge({ children, className = 'bg-indigo-100 text-indigo-800' }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>{children}</span>
}

function Tags({ m }) {
  if (!m.category) return null
  return (
    <div className="mt-1 flex justify-end gap-1">
      <Badge>{m.category}</Badge>
      <Badge className={SENTIMENT_STYLE[m.sentiment]}>{m.sentiment}</Badge>
      {!!m.escalated && <Badge className="bg-amber-100 text-amber-800">Escalated</Badge>}
    </div>
  )
}

function Conversation({ messages }) {
  return messages.map((m, i) => (
    <div key={i} className={m.role === 'user' ? 'ml-auto max-w-[80%]' : 'mr-auto max-w-[80%]'}>
      <div
        className={`whitespace-pre-wrap rounded-2xl px-4 py-2 ${
          m.role === 'user' ? 'bg-indigo-600 text-white' : 'border border-slate-200 bg-white'
        }`}
      >
        {m.content}
      </div>
      {m.role === 'user' && <Tags m={m} />}
    </div>
  ))
}

function newSessionId() {
  const id = crypto.randomUUID()
  localStorage.setItem('session_id', id)
  return id
}

function Chat() {
  const [sessionId, setSessionId] = useState(() => localStorage.getItem('session_id') || newSessionId())
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const bottom = useRef(null)

  useEffect(() => {
    api(`/sessions/${sessionId}/messages`).then(setMessages).catch((e) => setError(e.message))
  }, [sessionId])
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, busy])

  async function send(e) {
    e.preventDefault()
    const text = input.trim()
    if (!text || busy) return
    setInput('')
    setError('')
    setBusy(true)
    setMessages((m) => [...m, { role: 'user', content: text }])
    try {
      const r = await api('/chat', { method: 'POST', body: JSON.stringify({ session_id: sessionId, message: text }) })
      setMessages((m) => [
        ...m.slice(0, -1),
        { role: 'user', content: text, category: r.category, sentiment: r.sentiment, escalated: r.escalated },
        { role: 'assistant', content: r.ticket_id ? `${r.response}\n\nTicket #${r.ticket_id}` : r.response },
      ])
    } catch (err) {
      setMessages((m) => m.slice(0, -1))
      setInput(text)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 text-sm text-slate-500">
        <span>Conversation</span>
        <button onClick={() => { setMessages([]); setSessionId(newSessionId()) }} className="rounded px-2 py-1 hover:bg-slate-100">
          New conversation
        </button>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
        {messages.length === 0 && !busy && (
          <p className="mt-16 text-center text-slate-400">Ask a question about billing, a technical issue, or anything else.</p>
        )}
        <Conversation messages={messages} />
        {busy && <div className="text-sm text-slate-400">Agent is typing…</div>}
        <div ref={bottom} />
      </div>
      {error && <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">{error}</div>}
      <form onSubmit={send} className="flex gap-2 border-t border-slate-200 p-3">
        <label htmlFor="msg" className="sr-only">Message</label>
        <input
          id="msg"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your message…"
          maxLength={4000}
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none"
        />
        <button disabled={busy || !input.trim()} className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white disabled:opacity-50">
          Send
        </button>
      </form>
    </div>
  )
}

function Tickets() {
  const [status, setStatus] = useState('open')
  const [tickets, setTickets] = useState([])
  const [selected, setSelected] = useState(null)
  const [thread, setThread] = useState([])
  const [error, setError] = useState('')

  const load = () => api(`/tickets${status ? `?status=${status}` : ''}`).then(setTickets).catch((e) => setError(e.message))
  useEffect(() => { load() }, [status])
  useEffect(() => {
    if (selected) api(`/tickets/${selected.id}/messages`).then(setThread).catch((e) => setError(e.message))
  }, [selected])

  async function setTicketStatus(t, next) {
    try {
      await api(`/tickets/${t.id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) })
      setSelected({ ...t, status: next })
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-[22rem_1fr]">
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex gap-1 border-b border-slate-200 p-2 text-sm">
          {[['open', 'Open'], ['resolved', 'Resolved'], ['', 'All']].map(([v, label]) => (
            <button key={label} onClick={() => setStatus(v)} className={`rounded px-3 py-1 ${status === v ? 'bg-indigo-600 text-white' : 'hover:bg-slate-100'}`}>
              {label}
            </button>
          ))}
        </div>
        {error && <p className="p-3 text-sm text-rose-700">{error}</p>}
        {tickets.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No tickets.</p>}
        <ul className="divide-y divide-slate-100">
          {tickets.map((t) => (
            <li key={t.id}>
              <button onClick={() => setSelected(t)} className={`w-full p-3 text-left hover:bg-slate-50 ${selected?.id === t.id ? 'bg-indigo-50' : ''}`}>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>#{t.id} · {t.created_at}</span>
                  <Badge className={t.status === 'open' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}>{t.status}</Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-sm">{t.query}</p>
                <div className="mt-1 flex gap-1"><Badge>{t.category}</Badge><Badge className={SENTIMENT_STYLE[t.sentiment]}>{t.sentiment}</Badge></div>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {!selected ? (
          <p className="mt-16 text-center text-slate-400">Select a ticket to see the conversation.</p>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Ticket #{selected.id}</h2>
              <button
                onClick={() => setTicketStatus(selected, selected.status === 'open' ? 'resolved' : 'open')}
                className="rounded-lg border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50"
              >
                {selected.status === 'open' ? 'Mark resolved' : 'Reopen'}
              </button>
            </div>
            <div className="space-y-3"><Conversation messages={thread} /></div>
          </>
        )}
      </div>
    </div>
  )
}

function Bars({ title, data, styles = {} }) {
  const max = Math.max(1, ...Object.values(data))
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-3 font-semibold">{title}</h3>
      {Object.keys(data).length === 0 && <p className="text-sm text-slate-400">No data yet.</p>}
      {Object.entries(data).map(([k, v]) => (
        <div key={k} className="mb-2">
          <div className="flex justify-between text-sm"><span>{k}</span><span className="text-slate-500">{v}</span></div>
          <div className="h-2 rounded bg-slate-100">
            <div className={`h-2 rounded ${styles[k] || 'bg-indigo-500'}`} style={{ width: `${(v / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function Analytics() {
  const [s, setS] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { api('/stats').then(setS).catch((e) => setError(e.message)) }, [])
  if (error) return <p className="text-rose-700">{error}</p>
  if (!s) return <p className="text-slate-400">Loading…</p>
  const rate = s.total ? Math.round((s.escalated / s.total) * 100) : 0
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {[['Queries handled', s.total], ['Escalation rate', `${rate}%`], ['Open tickets', s.open_tickets]].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Bars title="By category" data={s.by_category} />
        <Bars title="By sentiment" data={s.by_sentiment} styles={{ Positive: 'bg-emerald-500', Neutral: 'bg-slate-400', Negative: 'bg-rose-500' }} />
      </div>
    </div>
  )
}

// Tickets and Analytics are staff-only: the server checks the token (AGENT_TOKEN).
function AgentGate({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('agent_token'))
  const [input, setInput] = useState('')
  const [rejected, setRejected] = useState(false)
  useEffect(() => {
    const out = () => { setToken(null); setInput(''); setRejected(true) }
    window.addEventListener('agent-logout', out)
    return () => window.removeEventListener('agent-logout', out)
  }, [])
  if (token) return children
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); localStorage.setItem('agent_token', input); setToken(input) }}
      className="mx-auto mt-16 max-w-sm space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h2 className="font-semibold">Agent sign-in</h2>
      <label htmlFor="token" className="block text-sm text-slate-500">Agent token</label>
      <input id="token" type="password" value={input} onChange={(e) => setInput(e.target.value)}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-indigo-500 focus:outline-none" />
      {rejected && <p className="text-sm text-rose-700">Invalid agent token.</p>}
      <button disabled={!input} className="w-full rounded-lg bg-indigo-600 py-2 font-medium text-white disabled:opacity-50">Continue</button>
    </form>
  )
}

const TABS = { Chat, Tickets: () => <AgentGate><Tickets /></AgentGate>, Analytics: () => <AgentGate><Analytics /></AgentGate> }

export default function App() {
  const [tab, setTab] = useState('Chat')
  const Page = TABS[tab]
  return (
    <div className="mx-auto max-w-5xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">AI Customer Support</h1>
        <nav className="flex gap-1 rounded-lg bg-white p-1 shadow-sm">
          {Object.keys(TABS).map((t) => (
            <button key={t} onClick={() => setTab(t)} aria-current={tab === t ? 'page' : undefined}
              className={`rounded-md px-3 py-1.5 text-sm ${tab === t ? 'bg-indigo-600 text-white' : 'hover:bg-slate-100'}`}>
              {t}
            </button>
          ))}
        </nav>
      </header>
      <Page />
    </div>
  )
}

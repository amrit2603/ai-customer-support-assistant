import { useEffect, useState } from 'react'
import { api } from '../api'
import { Badge, RANGE_OPTIONS, SENTIMENT_STYLE, Select } from '../ui'
import { Conversation } from './Chat'

const card = 'rounded-3xl border border-black/10 bg-white shadow-sm'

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
  }, [selected?.id])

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
      <div className={card}>
        <div className="flex gap-1 border-b border-black/10 p-2 text-sm">
          {[['open', 'Open'], ['resolved', 'Resolved'], ['', 'All']].map(([v, label]) => (
            <button key={label} onClick={() => setStatus(v)}
              className={`rounded-lg px-3 py-1 ${status === v ? 'bg-black text-white' : 'hover:bg-neutral-100'}`}>{label}</button>
          ))}
        </div>
        {error && <p className="p-3 text-sm text-rose-700" role="alert">{error}</p>}
        {tickets.length === 0 && <p className="p-6 text-center text-sm text-neutral-400">No tickets.</p>}
        <ul className="divide-y divide-black/5">
          {tickets.map((t) => (
            <li key={t.id}>
              <button onClick={() => setSelected(t)}
                className={`w-full p-3 text-left hover:bg-neutral-50 ${selected?.id === t.id ? 'bg-neutral-100' : ''}`}>
                <div className="flex items-center justify-between text-xs text-neutral-500">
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
      <div className={`${card} p-5`}>
        {!selected ? (
          <p className="mt-16 text-center text-neutral-400">Select a ticket to see the conversation.</p>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Ticket #{selected.id}</h2>
              <button onClick={() => setTicketStatus(selected, selected.status === 'open' ? 'resolved' : 'open')} className="pill-dark py-2">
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
    <div className={`${card} p-5`}>
      <h3 className="mb-3 font-semibold">{title}</h3>
      {Object.keys(data).length === 0 && <p className="text-sm text-neutral-400">No data yet.</p>}
      {Object.entries(data).map(([k, v]) => (
        <div key={k} className="mb-3">
          <div className="flex justify-between text-sm"><span>{k}</span><span className="text-neutral-500">{v}</span></div>
          <div className="h-2 rounded-full bg-neutral-100">
            <div className={`h-2 rounded-full ${styles[k] || 'bg-black'}`} style={{ width: `${(v / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function Analytics() {
  const [range, setRange] = useState('week')
  const [s, setS] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { api(`/stats?range=${range}`).then(setS).catch((e) => setError(e.message)) }, [range])
  if (error) return <p className="text-rose-700" role="alert">{error}</p>
  if (!s) return <p className="text-neutral-400">Loading…</p>
  const rate = s.total ? Math.round((s.escalated / s.total) * 100) : 0
  return (
    <div className="space-y-4">
      <Select label="Time range" value={range} onChange={setRange} options={RANGE_OPTIONS} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Queries handled', s.total],
          ['Escalation rate', `${rate}%`],
          ['Satisfaction', s.csat == null ? '—' : `${s.csat}%`, `${s.rated} rated`],
          ['Open tickets', s.open_tickets, 'all time'],
        ].map(([label, value, note]) => (
          <div key={label} className={`${card} p-5`}>
            <p className="text-sm text-neutral-500">{label}</p>
            <p className="text-4xl font-extrabold tracking-tight">{value}</p>
            {note && <p className="text-xs text-neutral-400">{note}</p>}
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Bars title="By category" data={s.by_category} styles={{ Technical: 'bg-[#ff4d2e]', Billing: 'bg-[#8b3dff]', General: 'bg-black' }} />
        <Bars title="By sentiment" data={s.by_sentiment} styles={{ Positive: 'bg-emerald-500', Neutral: 'bg-neutral-400', Negative: 'bg-rose-500' }} />
      </div>
    </div>
  )
}

function SignIn({ onToken, rejected }) {
  const [input, setInput] = useState('')
  return (
    <form onSubmit={(e) => { e.preventDefault(); onToken(input) }} className={`${card} mx-auto mt-10 max-w-sm space-y-3 p-8`}>
      <h1 className="text-2xl font-bold">Agent sign-in</h1>
      <p className="text-sm text-neutral-500">Tickets and analytics are for the support team.</p>
      <label htmlFor="token" className="block text-sm font-medium">Agent token</label>
      <input id="token" type="password" value={input} onChange={(e) => setInput(e.target.value)} autoComplete="current-password"
        className="w-full rounded-xl border border-black/15 px-4 py-2.5 focus:border-black focus:outline-none" />
      {rejected && <p className="text-sm text-rose-700" role="alert">Invalid agent token.</p>}
      <button disabled={!input} className="pill-dark w-full">Continue</button>
    </form>
  )
}

export default function Agent() {
  const [token, setToken] = useState(() => localStorage.getItem('agent_token'))
  const [rejected, setRejected] = useState(false)
  const [tab, setTab] = useState('Tickets')
  useEffect(() => {
    const out = () => { setToken(null); setRejected(true) }
    window.addEventListener('agent-logout', out)
    return () => window.removeEventListener('agent-logout', out)
  }, [])

  if (!token) {
    return <SignIn rejected={rejected} onToken={(t) => { localStorage.setItem('agent_token', t); setToken(t) }} />
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight">Agent Dashboard</h1>
        <div className="flex items-center gap-1 rounded-xl bg-white p-1 shadow-sm">
          {['Tickets', 'Analytics'].map((t) => (
            <button key={t} onClick={() => setTab(t)} aria-current={tab === t ? 'page' : undefined}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium ${tab === t ? 'bg-black text-white' : 'hover:bg-neutral-100'}`}>{t}</button>
          ))}
          <button onClick={() => { localStorage.removeItem('agent_token'); setRejected(false); setToken(null) }}
            className="rounded-lg px-3 py-1.5 text-sm text-neutral-500 hover:bg-neutral-100">Sign out</button>
        </div>
      </div>
      {tab === 'Tickets' ? <Tickets /> : <Analytics />}
    </div>
  )
}

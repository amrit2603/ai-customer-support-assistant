import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, CircleCheck, Clock, Code, Copy, Database, Eye, Mail, EyeOff, KeyRound, LifeBuoy, Lightbulb, LogOut, MessageSquareQuote,
  RefreshCw, Send, Sparkles, Webhook,
} from 'lucide-react'
import { api } from '../api'
import { Badge, RANGE_OPTIONS, SENTIMENT_STYLE, Select } from '../ui'
import LiquidButton from '../kavyn/liquid-button'
import { Conversation, Markdown } from './Chat'

const card = 'rounded-3xl border border-black/10 bg-white shadow-sm'
const SLA_MINUTES = 30 // tickets waiting longer than this are flagged
const THREAD_MS = 4000 // open ticket: new customer messages and "customer is typing"
const PRIORITY_STYLE = { High: 'bg-rose-600 text-white', Medium: 'bg-amber-100 text-amber-800', Low: 'bg-neutral-200 text-neutral-700' }

// One-click starting points an agent can edit before sending.
const CANNED = [
  ['Apology', "I'm really sorry about this, and thank you for your patience. I'm looking into it right now."],
  ['Refund done', "I've issued a full refund to your original payment method. It usually shows within 5–7 business days."],
  ['Need order #', 'Could you share your order number and the email used at checkout? Then I can sort this out straight away.'],
  ['Escalated to eng', "I've passed this to our engineering team with all the details. I'll update you here within 24 hours."],
  ['Fixed?', 'That should be fixed now. Could you try again and let me know if anything still looks wrong?'],
]

// How a human should handle an upset customer, per desk.
const PLAYBOOK = {
  Billing: ['Acknowledge the charge problem and apologise once.', 'Confirm the order or invoice number before promising anything.', 'State the fix and its timeline (for example a refund in 5–7 business days).', 'Offer a goodwill gesture if they were charged twice.'],
  Technical: ['Acknowledge the impact on their day or work.', 'Ask for the device, app version and exact error.', 'Give one concrete step to try now, not a list of ten.', 'Promise a follow-up time if it needs engineering.'],
  General: ['Thank them for flagging it and apologise for the experience.', 'Restate their issue in one line so they feel heard.', 'Give a clear answer or an owner and a time.', 'Close by asking if anything else is blocking them.'],
}

// SQLite timestamps are UTC "YYYY-MM-DD HH:MM:SS".
const minutesSince = (ts) => (Date.now() - new Date(ts.replace(' ', 'T') + 'Z')) / 60000
const fmtMinutes = (m) => (m < 60 ? `${Math.round(m)}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`)

function Waiting({ t }) {
  if (t.status !== 'open') return null
  const m = minutesSince(t.created_at)
  const late = !t.first_reply_at && m > SLA_MINUTES
  return (
    <span className={`flex items-center gap-1 text-xs ${late ? 'font-semibold text-rose-600' : 'text-neutral-500'}`}>
      <Clock className="h-3 w-3" aria-hidden="true" />
      {t.first_reply_at ? 'replied' : `waiting ${fmtMinutes(m)}`}{late && ' · overdue'}
    </span>
  )
}

function ReplyBox({ ticket, onSent }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const lastTyping = useRef(0)

  function edit(value) {
    setText(value)
    if (Date.now() - lastTyping.current > 2500) { // the customer sees "Support team is typing"
      lastTyping.current = Date.now()
      api(`/tickets/${ticket.id}/typing`, { method: 'POST' }).catch(() => {})
    }
  }

  async function draft() {
    setBusy('draft'); setError('')
    try { setText((await api(`/tickets/${ticket.id}/suggest`, { method: 'POST' })).draft) } catch (e) { setError(e.message) }
    setBusy('')
  }
  async function send(resolve) {
    setBusy('send'); setError('')
    try {
      await api(`/tickets/${ticket.id}/reply`, { method: 'POST', body: JSON.stringify({ message: text, resolve }) })
      setText('')
      onSent(resolve)
    } catch (e) { setError(e.message) }
    setBusy('')
  }

  return (
    <div className="mt-4 rounded-2xl border border-black/10 bg-neutral-50 p-3">
      <label htmlFor="reply" className="mb-1 block text-sm font-medium">Reply to customer</label>
      <div className="mb-2 flex flex-wrap gap-1" aria-label="Canned replies">
        {CANNED.map(([label, body]) => (
          <button key={label} type="button" onClick={() => edit(text ? `${text}\n\n${body}` : body)}
            className="flex items-center gap-1 rounded-full border border-black/10 bg-white px-2.5 py-1 text-xs hover:border-black/30">
            <MessageSquareQuote className="h-3 w-3 text-neutral-400" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      <textarea id="reply" rows={4} value={text} onChange={(e) => edit(e.target.value)} maxLength={4000}
        placeholder="Write a reply, or let AI draft one for you to edit…"
        className="w-full resize-y rounded-xl border border-black/15 bg-white px-3 py-2 text-sm focus:border-black focus:outline-none" />
      {error && <p className="mt-1 text-sm text-rose-700" role="alert">{error}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button onClick={draft} disabled={!!busy} className="pill border border-black/15 bg-white py-2 hover:bg-neutral-100">
          <Sparkles className="h-4 w-4" aria-hidden="true" /> {busy === 'draft' ? 'Drafting…' : 'Draft with AI'}
        </button>
        <button onClick={() => send(false)} disabled={!!busy || !text.trim()} className="pill-dark py-2">
          <Send className="h-4 w-4" aria-hidden="true" /> Send
        </button>
        <button onClick={() => send(true)} disabled={!!busy || !text.trim()} className="pill bg-emerald-600 py-2 text-white hover:bg-emerald-700">
          <CircleCheck className="h-4 w-4" aria-hidden="true" /> Send & resolve
        </button>
      </div>
    </div>
  )
}

function Playbook({ ticket }) {
  if (ticket.sentiment !== 'Negative') return null
  return (
    <aside className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <LifeBuoy className="h-4 w-4" aria-hidden="true" /> Handling an upset {ticket.category?.toLowerCase()} customer
      </h3>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-amber-900">
        {(PLAYBOOK[ticket.category] || PLAYBOOK.General).map((step) => <li key={step}>{step}</li>)}
      </ol>
    </aside>
  )
}

function Tickets() {
  const [status, setStatus] = useState('open')
  const [tickets, setTickets] = useState([])
  const [selected, setSelected] = useState(null)
  const [thread, setThread] = useState([])
  const [error, setError] = useState('')
  const [customerTyping, setCustomerTyping] = useState(false)

  const load = () => api(`/tickets${status ? `?status=${status}` : ''}`).then(setTickets).catch((e) => setError(e.message))
  const loadThread = (id) => api(`/tickets/${id}/messages`).then(setThread).catch((e) => setError(e.message))
  useEffect(() => { load() }, [status])
  useEffect(() => {
    if (!selected) return
    loadThread(selected.id)
    setCustomerTyping(false)
    if (selected.status !== 'open') return
    const t = setInterval(() => {
      api(`/tickets/${selected.id}/messages`).then(setThread).catch(() => {})
      api(`/tickets/${selected.id}/status`).then((s) => setCustomerTyping(s.customer_typing)).catch(() => {})
    }, THREAD_MS)
    return () => clearInterval(t)
  }, [selected?.id, selected?.status])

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
                  <span className="flex items-center gap-1.5">#{t.id}
                    {t.priority && <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${PRIORITY_STYLE[t.priority]}`}>{t.priority}</span>}
                  </span>
                  <Waiting t={t} />
                  <Badge className={t.status === 'open' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}>{t.status}</Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-sm">{t.summary || t.query}</p>
                <div className="mt-1 flex gap-1"><Badge>{t.category}</Badge><Badge className={SENTIMENT_STYLE[t.sentiment]}>{t.sentiment}</Badge></div>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className={`${card} p-5`}>
        {!selected ? (
          <p className="mt-16 text-center text-neutral-400">Select a ticket to see the conversation and reply.</p>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">Ticket #{selected.id}</h2>
                <p className="text-xs text-neutral-500">Opened {selected.created_at} UTC</p>
                {selected.email && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-emerald-700">
                    <Mail className="h-3 w-3" aria-hidden="true" /> Replies are also emailed to {selected.email}
                  </p>
                )}
              </div>
              {selected.summary && (
                <p className="flex w-full items-start gap-2 rounded-xl bg-[#f5efff] px-3 py-2 text-sm md:order-last">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#8b3dff]" aria-hidden="true" />
                  <span><span className="font-semibold">AI summary{selected.priority && ` · ${selected.priority} priority`}:</span> {selected.summary}</span>
                </p>
              )}
              <button onClick={() => setTicketStatus(selected, selected.status === 'open' ? 'resolved' : 'open')}
                className="pill border border-black/15 py-2 hover:bg-neutral-100">
                {selected.status === 'open' ? 'Mark resolved' : 'Reopen'}
              </button>
            </div>
            <div className="max-h-[22rem] space-y-3 overflow-y-auto rounded-2xl bg-neutral-50 p-3">
              <Conversation messages={thread} />
              {customerTyping && <p className="text-xs font-medium text-neutral-500">Customer is typing…</p>}
            </div>
            <Playbook ticket={selected} />
            <ReplyBox ticket={selected} onSent={(resolved) => {
              loadThread(selected.id)
              setSelected({ ...selected, status: resolved ? 'resolved' : selected.status, first_reply_at: selected.first_reply_at || 'now' })
              load()
            }} />
          </>
        )}
      </div>
    </div>
  )
}

const SENTIMENT_COLORS = { positive: '#10b981', neutral: '#a3a3a3', negative: '#f43f5e' }

// Stacked bars: daily query volume over the last 14 days, split by sentiment.
function DailyChart({ daily }) {
  const days = [...Array(14)].map((_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10)
    return daily.find((r) => r.day === d) || { day: d, total: 0, positive: 0, neutral: 0, negative: 0 }
  })
  const max = Math.max(1, ...days.map((d) => d.total))
  const W = 560, H = 180, bw = W / 14
  return (
    <div className={`${card} p-5`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Queries per day · last 14 days</h3>
        <div className="flex gap-3 text-xs text-neutral-500">
          {Object.entries(SENTIMENT_COLORS).map(([k, c]) => (
            <span key={k} className="flex items-center gap-1 capitalize"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{k}</span>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 20}`} className="w-full" role="img" aria-label="Daily query volume by sentiment, last 14 days">
        <line x1="0" x2={W} y1={H} y2={H} stroke="#e5e5e5" />
        {days.map((d, i) => {
          let y = H
          return (
            <g key={d.day}>
              <title>{`${d.day}: ${d.total} queries (${d.positive} positive, ${d.neutral} neutral, ${d.negative} negative)`}</title>
              {['positive', 'neutral', 'negative'].map((k) => {
                const h = (d[k] / max) * (H - 10)
                y -= h
                return h > 0 && <rect key={k} x={i * bw + 6} y={y} width={bw - 12} height={h} fill={SENTIMENT_COLORS[k]} rx="2" />
              })}
              {i % 2 === 1 && <text x={i * bw + bw / 2} y={H + 14} textAnchor="middle" fontSize="10" fill="#737373">{d.day.slice(5)}</text>}
            </g>
          )
        })}
      </svg>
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

function Insights() {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const get = (refresh = false) => {
    setBusy(true); setError('')
    api(`/insights${refresh ? '?refresh=true' : ''}`).then(setData).catch((e) => setError(e.message)).finally(() => setBusy(false))
  }
  useEffect(() => { get() }, [])
  return (
    <div className="rounded-3xl border border-white/10 bg-[#0a0a0a] p-6 text-white shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold"><Lightbulb className="h-4 w-4 text-[#d8ff3d]" aria-hidden="true" /> AI insights · last 7 days</h3>
        <button onClick={() => get(true)} disabled={busy} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-400 hover:bg-white/10 hover:text-white disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" /> Refresh
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-rose-400" role="alert">{error}</p>}
      {!data && !error && <p className="mt-3 text-sm text-neutral-500">Reading this week's conversations…</p>}
      {data && !data.summary && <p className="mt-3 text-sm text-neutral-500">No customer messages this week yet.</p>}
      {data?.summary && (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="text-xs text-neutral-500">Top topics</span>
            {data.topics.map((t, i) => (
              <span key={t} className="animate-rise rounded-full bg-[#d8ff3d] px-2.5 py-0.5 text-xs font-semibold text-black" style={{ animationDelay: `${i * 80}ms` }}>{t}</span>
            ))}
          </div>
          <div className="mt-3 text-sm text-neutral-300"><Markdown>{data.summary}</Markdown></div>
          <p className="mt-2 text-xs text-neutral-600">Based on {data.based_on} messages</p>
        </>
      )}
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ['Queries handled', s.total],
          ['Escalation rate', `${rate}%`],
          ['Satisfaction', s.csat == null ? '—' : `${s.csat}%`, `${s.rated} rated`],
          ['Avg. first reply', s.avg_first_reply_minutes == null ? '—' : fmtMinutes(s.avg_first_reply_minutes), 'by a human, all time'],
          ['Open tickets', s.open_tickets, 'all time'],
        ].map(([label, value, note]) => (
          <div key={label} className={`${card} p-5`}>
            <p className="text-sm text-neutral-500">{label}</p>
            <p className="text-3xl font-extrabold tracking-tight">{value}</p>
            {note && <p className="text-xs text-neutral-400">{note}</p>}
          </div>
        ))}
      </div>
      <Insights />
      <DailyChart daily={s.daily} />
      <div className="grid gap-4 md:grid-cols-2">
        <Bars title="By category" data={s.by_category} styles={{ Technical: 'bg-[#ff4d2e]', Billing: 'bg-[#8b3dff]', General: 'bg-black' }} />
        <Bars title="By sentiment" data={s.by_sentiment} styles={{ Positive: 'bg-emerald-500', Neutral: 'bg-neutral-400', Negative: 'bg-rose-500' }} />
      </div>
    </div>
  )
}

function Integrations() {
  const [info, setInfo] = useState(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => { api('/integrations').then(setInfo).catch(() => setInfo({ webhook: false })) }, [])
  const snippet = `<script src="${location.origin}/widget.js" defer></script>`
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className={`${card} p-6`}>
        <h3 className="flex items-center gap-2 font-semibold"><Code className="h-4 w-4" aria-hidden="true" /> Chat widget for any website</h3>
        <p className="mt-1 text-sm text-neutral-500">Paste this before <code>&lt;/body&gt;</code> on your portfolio or any site to add a floating support chat.</p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-black p-3 text-xs text-[#d8ff3d]">{snippet}</pre>
        <button onClick={() => navigator.clipboard.writeText(snippet).then(() => setCopied(true))} className="pill-dark mt-3 py-2">
          <Copy className="h-4 w-4" aria-hidden="true" /> {copied ? 'Copied' : 'Copy snippet'}
        </button>
      </div>
      <div className={`${card} p-6`}>
        <h3 className="flex items-center gap-2 font-semibold"><Webhook className="h-4 w-4" aria-hidden="true" /> Escalation alerts (Slack / Discord)</h3>
        <p className="mt-1 text-sm text-neutral-500">Every escalated chat posts a message to your team channel, so nobody has to watch this page.</p>
        <p className="mt-3 text-sm">
          Status:{' '}
          {info == null ? '…' : info.webhook
            ? <span className="font-semibold text-emerald-700">Connected</span>
            : <span className="font-semibold text-neutral-500">Not connected</span>}
        </p>
        {info && !info.webhook && (
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-neutral-600">
            <li>Create an incoming webhook in Slack (Apps → Incoming Webhooks) or Discord (Channel settings → Integrations → Webhooks).</li>
            <li>In Render, add an environment variable <code>ESCALATION_WEBHOOK_URL</code> with that URL.</li>
          </ol>
        )}
      </div>
      <div className={`${card} p-6`}>
        <h3 className="flex items-center gap-2 font-semibold"><Mail className="h-4 w-4" aria-hidden="true" /> Email replies (Resend)</h3>
        <p className="mt-1 text-sm text-neutral-500">Customers with an open ticket can ask for an email copy of your reply.</p>
        <p className="mt-3 text-sm">Status: {info == null ? '…' : info.email
          ? <span className="font-semibold text-emerald-700">Connected</span>
          : <span className="font-semibold text-neutral-500">Not connected: add <code>RESEND_API_KEY</code> and <code>RESEND_FROM</code></span>}</p>
      </div>
      <div className={`${card} p-6`}>
        <h3 className="flex items-center gap-2 font-semibold"><Database className="h-4 w-4" aria-hidden="true" /> Database</h3>
        <p className="mt-1 text-sm text-neutral-500">Chats, tickets and ratings.</p>
        <p className="mt-3 text-sm">Status: {info == null ? '…' : info.database === 'postgres'
          ? <span className="font-semibold text-emerald-700">Postgres (Neon): data survives deploys</span>
          : <span className="font-semibold text-amber-700">SQLite: resets on each deploy. Add <code>DATABASE_URL</code> to keep data.</span>}</p>
      </div>
    </div>
  )
}

const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'

// Demo password: hidden as dots, then "decoded" one character at a time when revealed.
function DemoPassword({ token, onUse }) {
  const [shown, setShown] = useState(0) // characters decoded so far; -1 = hidden
  const [noise, setNoise] = useState('')
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  useEffect(() => {
    if (shown <= 0 || shown >= token.length) return
    const t = setTimeout(() => setShown(shown + 1), 28)
    return () => clearTimeout(t)
  }, [shown])
  useEffect(() => {
    if (shown <= 0 || shown >= token.length) return
    const t = setInterval(() => setNoise([...token].map(() => GLYPHS[Math.floor(Math.random() * GLYPHS.length)]).join('')), 40)
    return () => clearInterval(t)
  }, [shown > 0 && shown < token.length])
  const open = shown > 0
  const text = open ? token.slice(0, shown) + noise.slice(shown) : '•'.repeat(Math.min(token.length, 18))
  return (
    <div className="rounded-2xl border border-dashed border-[#8b3dff]/50 bg-[#f5efff] p-4">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6b21d8]">
        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> Demo access
      </p>
      <p className="mt-1 text-sm text-neutral-600">This is a public demo. Anyone can sign in with this password.</p>
      <div className="mt-3 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-black px-3 py-2 font-mono text-sm tracking-wider text-[#d8ff3d]" aria-live="polite">
          {text}
        </code>
        <button type="button" onClick={() => setShown(open ? 0 : still ? token.length : 1)} aria-label={open ? 'Hide password' : 'Reveal password'}
          className="rounded-lg border border-black/10 bg-white p-2 hover:border-black/30">
          {open ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {open && shown >= token.length && (
        <button type="button" onClick={onUse} className="mt-2 flex animate-rise items-center gap-1 text-sm font-semibold text-[#6b21d8] hover:underline">
          Use this password <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function SignIn({ onToken, rejected }) {
  const [input, setInput] = useState('')
  const [show, setShow] = useState(false)
  const [demo, setDemo] = useState(null)
  useEffect(() => { api('/demo').then((d) => setDemo(d.token)).catch(() => {}) }, [])
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (input) onToken(input) }} className={`${card} mx-auto mt-10 max-w-sm space-y-4 p-8`}>
      <div>
        <h1 className="text-2xl font-bold">Agent sign-in</h1>
        <p className="text-sm text-neutral-500">Tickets, AI insights and analytics for the support team.</p>
      </div>
      {demo && <DemoPassword token={demo} onUse={() => { setInput(demo); setShow(true) }} />}
      <div>
        <label htmlFor="token" className="mb-1 block text-sm font-medium">Agent password</label>
        <div className="relative">
          <input id="token" type={show ? 'text' : 'password'} value={input} onChange={(e) => setInput(e.target.value)} autoComplete="current-password"
            className="w-full rounded-xl border border-black/15 py-2.5 pl-4 pr-11 font-mono focus:border-black focus:outline-none" />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-neutral-400 hover:text-black">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>
      {rejected && <p className="text-sm text-rose-700" role="alert">Invalid agent password.</p>}
      <div className="flex justify-center"><LiquidButton type="submit" disabled={!input} className="h-20 w-full">Sign in <ArrowRight className="h-4 w-4" /></LiquidButton></div>
    </form>
  )
}

const TABS = { Tickets, Analytics, Integrations }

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
  const Page = TABS[tab]
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight">Agent Desk</h1>
        <div className="flex items-center gap-1 rounded-xl bg-white p-1 shadow-sm">
          {Object.keys(TABS).map((t) => (
            <button key={t} onClick={() => setTab(t)} aria-current={tab === t ? 'page' : undefined}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium ${tab === t ? 'bg-black text-white' : 'hover:bg-neutral-100'}`}>{t}</button>
          ))}
          <button onClick={() => { localStorage.removeItem('agent_token'); setRejected(false); setToken(null) }}
            className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm text-neutral-500 hover:bg-neutral-100">
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign out
          </button>
        </div>
      </div>
      <Page />
    </div>
  )
}

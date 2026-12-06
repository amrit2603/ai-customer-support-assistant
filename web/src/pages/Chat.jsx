import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  BookOpen, Check, Download, Gauge, Mail, Headset, ImagePlus, Languages, Mic, MicOff, NotebookPen, RotateCcw, Send,
  ThumbsDown, ThumbsUp, UserRound, X,
} from 'lucide-react'
import { api, sessionId, stream } from '../api'
import { Badge, DESKS, SENTIMENT_STYLE } from '../ui'

const POLL_MS = 8000 // how often an escalated chat checks for a human agent's reply
const STATUS_MS = 3000 // ticket status and "agent is typing"
const MAX_IMAGE = 4 * 1024 * 1024
const Speech = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)

// Model replies use markdown (bold, lists). react-markdown never renders raw HTML, and images are blocked
// so a prompt-injected reply can't load a URL that leaks data when the chat is viewed.
export const MD = {
  p: (p) => <p className="mb-2 last:mb-0" {...p} />,
  ol: (p) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0" {...p} />,
  ul: (p) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0" {...p} />,
  a: (p) => <a className="underline" target="_blank" rel="noreferrer" {...p} />,
  code: (p) => <code className="rounded bg-black/5 px-1 py-0.5 text-[0.9em]" {...p} />,
  h1: (p) => <p className="mb-2 font-bold" {...p} />,
  h2: (p) => <p className="mb-2 font-bold" {...p} />,
  h3: (p) => <p className="mb-2 font-semibold" {...p} />,
}

export function Markdown({ children }) {
  return <ReactMarkdown components={MD} disallowedElements={['img']} unwrapDisallowed>{children}</ReactMarkdown>
}

function Tags({ m }) {
  if (!m.category) return null
  return (
    <div className="mt-1 flex flex-wrap justify-end gap-1">
      <Badge>{m.category}</Badge>
      <Badge className={SENTIMENT_STYLE[m.sentiment]}>{m.sentiment}</Badge>
      {m.language && m.language !== 'English' && <Badge className="bg-sky-100 text-sky-800">{m.language}</Badge>}
      {!!m.escalated && <Badge className="bg-amber-100 text-amber-800">Escalated to a human</Badge>}
    </div>
  )
}

function Rating({ m, onRate }) {
  if (!m.id || !onRate || m.role !== 'assistant') return null
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {[[1, ThumbsUp, 'Helpful'], [-1, ThumbsDown, 'Not helpful']].map(([v, Icon, label]) => (
        <button key={v} onClick={() => onRate(m, v)} aria-label={label} aria-pressed={m.rating === v}
          className={`rounded-md p-1 transition ${m.rating === v ? 'bg-black text-white' : 'text-neutral-400 hover:bg-black/5 hover:text-black'}`}>
          <Icon className="h-3.5 w-3.5" />
        </button>
      ))}
      {m.sources?.length > 0 && (
        <span className="ml-1 flex items-center gap-1 text-xs text-neutral-400">
          <BookOpen className="h-3 w-3" aria-hidden="true" /> From: {m.sources.join(', ')}
        </span>
      )}
    </div>
  )
}

export function Conversation({ messages, onRate }) {
  return messages.map((m, i) => {
    const mine = m.role === 'user'
    const human = m.role === 'agent'
    return (
      <div key={m.id ?? `tmp-${i}`} className={mine ? 'ml-auto max-w-[85%]' : 'mr-auto max-w-[85%]'}>
        {human && (
          <p className="mb-1 flex items-center gap-1 text-xs font-medium text-emerald-700">
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" /> Support team
          </p>
        )}
        <div className={`rounded-2xl px-4 py-2.5 ${mine ? 'whitespace-pre-wrap rounded-br-md bg-black text-white'
          : human ? 'rounded-bl-md border border-emerald-200 bg-emerald-50' : 'rounded-bl-md border border-black/10 bg-white'}`}>
          {mine ? m.content : <Markdown>{m.content}</Markdown>}
          {m.streaming && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-black align-middle" aria-hidden="true" />}
        </div>
        {mine ? <Tags m={m} /> : <Rating m={m} onRate={onRate} />}
      </div>
    )
  })
}

// Mood of the last few customer messages, as a meter from upset to happy.
const SCORE = { Negative: 0, Neutral: 50, Positive: 100 }
function MoodMeter({ messages }) {
  const recent = messages.filter((m) => m.role === 'user' && m.sentiment).slice(-4)
  const score = recent.length ? Math.round(recent.reduce((s, m) => s + SCORE[m.sentiment], 0) / recent.length) : 50
  const label = !recent.length ? 'Waiting' : score < 34 ? 'Upset' : score < 67 ? 'Calm' : 'Happy'
  return (
    <div className="ml-auto flex items-center gap-2 text-xs text-neutral-500" title="How the conversation feels, from your last messages">
      <span className="hidden sm:inline">Mood</span>
      <span className={`relative h-1.5 w-14 rounded-full bg-gradient-to-r from-rose-400 via-amber-300 to-emerald-400 sm:w-20 ${recent.length ? '' : 'opacity-40'}`} role="meter"
        aria-label="Conversation mood" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-valuetext={label}>
        <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-black shadow transition-all duration-700"
          style={{ left: `${score}%` }} />
      </span>
      <span className="font-medium text-black">{label}</span>
    </div>
  )
}

function transcript(messages) {
  const who = { user: 'You', assistant: 'Assistant', agent: 'Support team' }
  const text = messages.map((m) => `${who[m.role]}${m.created_at ? ` (${m.created_at} UTC)` : ''}:\n${m.content}\n`).join('\n')
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: 'support-chat.txt',
  })
  a.click()
  URL.revokeObjectURL(a.href)
}

const readImage = (file) => new Promise((resolve, reject) => {
  const r = new FileReader()
  r.onload = () => resolve(r.result)
  r.onerror = reject
  r.readAsDataURL(file)
})

// Once a ticket is open, offer an email copy of the agent's reply (only when the server can send email).
function EmailMe({ sid, onDone }) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  async function save(e) {
    e.preventDefault()
    try {
      await api(`/sessions/${sid}/email`, { method: 'POST', body: JSON.stringify({ email }) })
      onDone()
    } catch {
      setError('Please enter a valid email.')
    }
  }
  return (
    <form onSubmit={save} className="flex animate-rise flex-wrap items-center gap-2 border-b border-black/5 bg-amber-50 px-4 py-2 text-xs">
      <Mail className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
      <label htmlFor={`email-${sid}`} className="text-amber-900">Also email me the reply</label>
      <input id={`email-${sid}`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
        className="min-w-0 flex-1 rounded-lg border border-black/15 bg-white px-2 py-1 focus:border-black focus:outline-none" />
      <button className="rounded-lg bg-black px-2.5 py-1 font-semibold text-white">Save</button>
      {error && <span className="w-full text-rose-700" role="alert">{error}</span>}
    </form>
  )
}

export default function Chat({ initial = '', compact = false }) {
  const [sid, setSid] = useState(() => sessionId())
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState(initial)
  const [image, setImage] = useState(null) // { url, name }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [followups, setFollowups] = useState([])
  const [status, setStatus] = useState({ ticket: null, agent_typing: false })
  const [summary, setSummary] = useState(null)
  const [listening, setListening] = useState(false)
  const bottom = useRef(null)
  const voice = useRef(null)
  const lastTyping = useRef(0)
  const load = () => api(`/sessions/${sid}/messages`).then(setMessages)

  useEffect(() => { load().catch((e) => setError(e.message)) }, [sid])
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) },
    [messages.length, messages.at(-1)?.content, busy, followups.length, status.agent_typing])

  // After an escalation, poll so the agent's reply and typing show without a reload.
  const ticket = status.ticket
  const waiting = ticket?.status === 'open' || messages.some((m) => m.escalated)
  useEffect(() => {
    const check = () => api(`/sessions/${sid}/status`).then(setStatus).catch(() => {})
    check()
    if (!waiting) return
    const s = setInterval(check, STATUS_MS)
    const m = setInterval(() => { if (!busy) load().catch(() => {}) }, POLL_MS)
    return () => { clearInterval(s); clearInterval(m) }
  }, [waiting, busy, sid])

  function onType(value) {
    setInput(value)
    if (ticket?.status === 'open' && Date.now() - lastTyping.current > 2500) {
      lastTyping.current = Date.now()
      api(`/sessions/${sid}/typing`, { method: 'POST' }).catch(() => {})
    }
  }

  async function send(text) {
    text = text.trim()
    if (!text || busy) return
    const img = image
    setInput('')
    setImage(null)
    setError('')
    setFollowups([])
    setBusy(true)
    const shown = text + (img ? '\n\n_(screenshot attached)_' : '')
    setMessages((m) => [...m, { role: 'user', content: shown }])
    const patch = (fn) => setMessages((ms) => [...ms.slice(0, -2), ...fn(ms.slice(-2))])
    let started = false
    try {
      await stream('/chat/stream', { session_id: sid, message: text, image: img?.url }, (e) => {
        if (e.type === 'meta') {
          started = true
          setMessages((ms) => [
            ...ms.slice(0, -1),
            { ...ms.at(-1), category: e.category, sentiment: e.sentiment, language: e.language, escalated: e.escalated },
            { role: 'assistant', content: '', sources: e.sources, streaming: true },
          ])
        } else if (e.type === 'token') {
          patch(([u, a]) => [u, { ...a, content: a.content + e.text }])
        } else if (e.type === 'done') {
          patch(([u, a]) => [u, {
            ...a, id: e.message_id, streaming: false,
            content: e.ticket_id ? `${e.response}\n\nYour ticket number is **#${e.ticket_id}**. A team member will reply here.` : e.response,
          }])
          setFollowups(e.followups || [])
          if (e.ticket_id) setStatus((s) => ({ ...s, ticket: { id: e.ticket_id, status: 'open' } }))
        } else if (e.type === 'error') {
          throw new Error(e.detail)
        }
      })
    } catch (err) {
      setMessages((m) => m.slice(0, started ? -2 : -1))
      setInput(text)
      setImage(img)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function rate(msg, rating) {
    setMessages((ms) => ms.map((x) => (x === msg ? { ...x, rating } : x)))
    try {
      await api(`/messages/${msg.id}/rating`, { method: 'POST', body: JSON.stringify({ session_id: sid, rating }) })
    } catch (e) {
      setError(e.message)
    }
  }

  async function talkToHuman() {
    setError('')
    setFollowups([])
    try {
      const r = await api(`/sessions/${sid}/escalate`, { method: 'POST' })
      setStatus((s) => ({ ...s, ticket: { id: r.ticket_id, status: 'open' } }))
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  async function summarize() {
    setSummary('…')
    try {
      setSummary((await api(`/sessions/${sid}/summary`, { method: 'POST' })).summary)
    } catch (e) {
      setSummary(null)
      setError(e.message)
    }
  }

  async function attach(file) {
    if (!file) return
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return setError('Please attach a PNG, JPEG, WebP or GIF image.')
    if (file.size > MAX_IMAGE) return setError('Images must be under 4 MB.')
    setImage({ url: await readImage(file), name: file.name })
  }

  function toggleVoice() {
    if (listening) return voice.current?.stop()
    const rec = new Speech()
    rec.lang = navigator.language || 'en-US'
    rec.interimResults = true
    const before = input ? `${input} ` : ''
    rec.onresult = (e) => setInput(before + Array.from(e.results, (r) => r[0].transcript).join(''))
    rec.onend = () => setListening(false)
    rec.onerror = (e) => { setListening(false); if (e.error !== 'aborted') setError('Voice input stopped: ' + e.error) }
    voice.current = rec
    setListening(true)
    rec.start()
  }

  const tool = 'flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-100 hover:text-black disabled:opacity-40'
  const hasChat = messages.some((m) => m.role === 'user')

  return (
    <div className={`flex flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-xl ${compact ? 'h-[32rem]' : 'h-[calc(100vh-11rem)] min-h-[28rem]'}`}>
      <div className="flex items-center justify-between gap-2 border-b border-black/10 px-3 py-3 sm:gap-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-black text-[#d8ff3d]">
            <Headset className="h-5 w-5" aria-hidden="true" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <p className="whitespace-nowrap font-semibold">Support Assistant</p>
            <p className={`text-xs text-neutral-400 ${ticket ? "" : "hidden sm:block"}`}>
              {ticket ? (
                <span className={`inline-flex items-center gap-1 font-medium ${ticket.status === 'open' ? 'text-amber-600' : 'text-emerald-600'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${ticket.status === 'open' ? 'animate-pulse bg-amber-500' : 'bg-emerald-500'}`} />
                  Ticket #{ticket.id} · {ticket.status === 'open' ? 'with our team' : 'resolved'}
                </span>
              ) : 'Replies instantly in your language'}
            </p>
          </div>
        </div>
        <MoodMeter messages={messages} />
        <button onClick={() => { setMessages([]); setError(''); setFollowups([]); setSummary(null); setStatus({ ticket: null, agent_typing: false }); setSid(sessionId(true)) }}
          className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-neutral-500 hover:bg-neutral-100">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> <span className="sr-only sm:not-sr-only">New chat</span>
        </button>
      </div>

      {hasChat && (
        <div className="flex flex-wrap gap-1 border-b border-black/5 px-4 py-1.5">
          {!ticket && <button onClick={talkToHuman} className={tool}><UserRound className="h-3.5 w-3.5" aria-hidden="true" /> Talk to a human</button>}
          <button onClick={summarize} disabled={busy} className={tool}><NotebookPen className="h-3.5 w-3.5" aria-hidden="true" /> Summarise chat</button>
          <button onClick={() => transcript(messages)} className={tool}><Download className="h-3.5 w-3.5" aria-hidden="true" /> Transcript</button>
          {ticket?.email && <span className="ml-auto flex items-center gap-1 px-2 py-1 text-xs text-emerald-700"><Check className="h-3.5 w-3.5" aria-hidden="true" /> Reply will be emailed</span>}
        </div>
      )}
      {ticket?.status === 'open' && !ticket.email && status.email_enabled && (
        <EmailMe sid={sid} onDone={() => setStatus((s) => ({ ...s, ticket: { ...s.ticket, email: true } }))} />
      )}

      <div className="dots-light flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {summary && (
          <div className="relative rounded-2xl border border-black/10 bg-white p-4 text-sm">
            <button onClick={() => setSummary(null)} aria-label="Close summary" className="absolute right-2 top-2 rounded p-1 hover:bg-black/5"><X className="h-3.5 w-3.5" /></button>
            <p className="mb-1 font-semibold">Chat summary</p>
            <Markdown>{summary}</Markdown>
          </div>
        )}
        {messages.length === 0 && !busy && (
          <div className="mx-auto mt-4 max-w-md text-center">
            <p className="text-xl font-semibold tracking-tight">How can we help?</p>
            <ul className="mt-3 flex flex-wrap justify-center gap-1.5 text-xs text-neutral-600">
              {[[Languages, 'Any language'], [Mic, 'Speak'], [ImagePlus, 'Attach a screenshot'], [Gauge, 'Mood meter'], [UserRound, 'Talk to a human']].map(([Icon, t]) => (
                <li key={t} className="flex items-center gap-1 rounded-full border border-black/10 bg-white px-2.5 py-1">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {t}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-col gap-2">
              {DESKS.map((d) => (
                <button key={d.key} onClick={() => send(d.sample)}
                  className="flex items-center gap-2 rounded-xl border border-black/10 bg-white px-3 py-2 text-left text-sm shadow-sm hover:border-black/30">
                  <d.Icon className="h-4 w-4 shrink-0 text-neutral-500" aria-hidden="true" /> {d.sample}
                </button>
              ))}
            </div>
          </div>
        )}
        <Conversation messages={messages} onRate={rate} />
        {busy && messages.at(-1)?.role === 'user' && (
          <div className="mr-auto flex gap-1 rounded-2xl border border-black/10 bg-white px-4 py-3" aria-label="Assistant is typing">
            {[0, 150, 300].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-neutral-400" style={{ animationDelay: `${d}ms` }} />)}
          </div>
        )}
        {status.agent_typing && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" /> Support team is typing
            <span className="flex gap-0.5">{[0, 150, 300].map((d) => <span key={d} className="h-1 w-1 animate-bounce rounded-full bg-emerald-600" style={{ animationDelay: `${d}ms` }} />)}</span>
          </p>
        )}
        {!busy && followups.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {followups.map((f) => (
              <button key={f} onClick={() => send(f)}
                className="rounded-full border border-black/15 bg-white px-3 py-1 text-left text-xs font-medium transition hover:border-black/40">
                {f}
              </button>
            ))}
          </div>
        )}
        <div ref={bottom} />
      </div>

      {error && <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">{error}</div>}
      {image && (
        <div className="flex items-center gap-2 border-t border-black/10 px-4 py-2 text-xs text-neutral-500">
          <img src={image.url} alt="" className="h-10 w-10 rounded-lg object-cover" />
          <span className="truncate">{image.name}</span>
          <button onClick={() => setImage(null)} aria-label="Remove screenshot" className="ml-auto rounded p-1 hover:bg-black/5"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); send(input) }} className="flex gap-2 border-t border-black/10 p-3">
        <label className="flex cursor-pointer items-center rounded-xl px-2 text-neutral-500 hover:bg-neutral-100 hover:text-black" title="Attach a screenshot">
          <ImagePlus className="h-5 w-5" aria-hidden="true" />
          <span className="sr-only">Attach a screenshot</span>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only"
            onChange={(e) => { attach(e.target.files[0]); e.target.value = '' }} />
        </label>
        {Speech && (
          <button type="button" onClick={toggleVoice} aria-pressed={listening} aria-label={listening ? 'Stop voice input' : 'Speak your message'}
            className={`flex items-center rounded-xl px-2 ${listening ? 'animate-pulse bg-rose-100 text-rose-600' : 'text-neutral-500 hover:bg-neutral-100 hover:text-black'}`}>
            {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
        )}
        <label htmlFor={compact ? 'msg-widget' : 'msg'} className="sr-only">Message</label>
        <input id={compact ? 'msg-widget' : 'msg'} value={input} onChange={(e) => onType(e.target.value)}
          placeholder={listening ? 'Listening…' : 'Type your message…'} maxLength={4000} autoComplete="off"
          className="min-w-0 flex-1 rounded-xl border border-black/15 px-4 py-2.5 focus:border-black focus:outline-none" />
        <button disabled={busy || !input.trim()} className="pill-dark px-4" aria-label="Send">
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  )
}

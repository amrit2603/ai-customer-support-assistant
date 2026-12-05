import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Headset, RotateCcw, Send, ThumbsDown, ThumbsUp, UserRound } from 'lucide-react'
import { api, sessionId } from '../api'
import { Badge, DESKS, SENTIMENT_STYLE } from '../ui'

const POLL_MS = 8000 // how often an escalated chat checks for a human agent's reply

// Model replies use markdown (bold, lists). react-markdown never renders raw HTML, and images are blocked
// so a prompt-injected reply can't load a URL that leaks data when the chat is viewed.
const MD = {
  p: (p) => <p className="mb-2 last:mb-0" {...p} />,
  ol: (p) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0" {...p} />,
  ul: (p) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0" {...p} />,
  a: (p) => <a className="underline" target="_blank" rel="noreferrer" {...p} />,
  code: (p) => <code className="rounded bg-black/5 px-1 py-0.5 text-[0.9em]" {...p} />,
  h1: (p) => <p className="mb-2 font-bold" {...p} />,
  h2: (p) => <p className="mb-2 font-bold" {...p} />,
  h3: (p) => <p className="mb-2 font-semibold" {...p} />,
}

function Tags({ m }) {
  if (!m.category) return null
  return (
    <div className="mt-1 flex justify-end gap-1">
      <Badge>{m.category}</Badge>
      <Badge className={SENTIMENT_STYLE[m.sentiment]}>{m.sentiment}</Badge>
      {!!m.escalated && <Badge className="bg-amber-100 text-amber-800">Escalated to a human</Badge>}
    </div>
  )
}

function Rating({ m, onRate }) {
  if (!m.id || !onRate || m.role !== 'assistant') return null
  return (
    <div className="mt-1 flex gap-1">
      {[[1, ThumbsUp, 'Helpful'], [-1, ThumbsDown, 'Not helpful']].map(([v, Icon, label]) => (
        <button key={v} onClick={() => onRate(m, v)} aria-label={label} aria-pressed={m.rating === v}
          className={`rounded-md p-1 transition ${m.rating === v ? 'bg-black text-white' : 'text-neutral-400 hover:bg-black/5 hover:text-black'}`}>
          <Icon className="h-3.5 w-3.5" />
        </button>
      ))}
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
          {mine ? m.content : <ReactMarkdown components={MD} disallowedElements={['img']} unwrapDisallowed>{m.content}</ReactMarkdown>}
        </div>
        {mine ? <Tags m={m} /> : <Rating m={m} onRate={onRate} />}
      </div>
    )
  })
}

export default function Chat({ initial = '', compact = false }) {
  const [sid, setSid] = useState(() => sessionId())
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const bottom = useRef(null)
  const load = () => api(`/sessions/${sid}/messages`).then(setMessages)

  useEffect(() => { load().catch((e) => setError(e.message)) }, [sid])
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [messages.length, busy])

  // After an escalation, poll so the agent's reply appears without a reload.
  const waiting = messages.some((m) => m.escalated)
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(() => { if (!busy) load().catch(() => {}) }, POLL_MS)
    return () => clearInterval(t)
  }, [waiting, busy, sid])

  async function send(text) {
    text = text.trim()
    if (!text || busy) return
    setInput('')
    setError('')
    setBusy(true)
    setMessages((m) => [...m, { role: 'user', content: text }])
    try {
      const r = await api('/chat', { method: 'POST', body: JSON.stringify({ session_id: sid, message: text }) })
      setMessages((m) => [
        ...m.slice(0, -1),
        { role: 'user', content: text, category: r.category, sentiment: r.sentiment, escalated: r.escalated },
        { id: r.message_id, role: 'assistant', content: r.ticket_id ? `${r.response}\n\nYour ticket number is **#${r.ticket_id}**. A team member will reply here.` : r.response },
      ])
    } catch (err) {
      setMessages((m) => m.slice(0, -1))
      setInput(text)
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

  return (
    <div className={`flex flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-xl ${compact ? 'h-[32rem]' : 'h-[calc(100vh-11rem)] min-h-[28rem]'}`}>
      <div className="flex items-center justify-between border-b border-black/10 px-5 py-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-black text-[#d8ff3d]">
            <Headset className="h-5 w-5" aria-hidden="true" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <p className="font-semibold">Support Assistant</p>
            <p className="text-xs text-neutral-400">{waiting ? 'A team member has been notified' : 'Replies instantly'}</p>
          </div>
        </div>
        <button onClick={() => { setMessages([]); setError(''); setSid(sessionId(true)) }}
          className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-neutral-500 hover:bg-neutral-100">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> New chat
        </button>
      </div>

      <div className="dots-light flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {messages.length === 0 && !busy && (
          <div className="mx-auto mt-6 max-w-md text-center">
            <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-black text-[#d8ff3d]">
              <Headset className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="text-2xl font-bold">How can we help?</p>
            <p className="mt-1 text-sm text-neutral-500">Pick a common question or type your own.</p>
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
        {busy && (
          <div className="mr-auto flex gap-1 rounded-2xl border border-black/10 bg-white px-4 py-3" aria-label="Assistant is typing">
            {[0, 150, 300].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-neutral-400" style={{ animationDelay: `${d}ms` }} />)}
          </div>
        )}
        <div ref={bottom} />
      </div>

      {error && <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">{error}</div>}
      <form onSubmit={(e) => { e.preventDefault(); send(input) }} className="flex gap-2 border-t border-black/10 p-3">
        <label htmlFor={compact ? 'msg-widget' : 'msg'} className="sr-only">Message</label>
        <input id={compact ? 'msg-widget' : 'msg'} value={input} onChange={(e) => setInput(e.target.value)}
          placeholder="Type your message…" maxLength={4000} autoComplete="off"
          className="flex-1 rounded-xl border border-black/15 px-4 py-2.5 focus:border-black focus:outline-none" />
        <button disabled={busy || !input.trim()} className="pill-dark px-4" aria-label="Send">
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  )
}

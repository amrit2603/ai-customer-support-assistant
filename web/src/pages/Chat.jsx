import { useEffect, useRef, useState } from 'react'
import { api, sessionId } from '../api'
import { Badge, DESKS, Mascot, SENTIMENT_STYLE } from '../ui'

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
  if (!m.id || !onRate) return null
  return (
    <div className="mt-1 flex gap-1 text-sm">
      {[[1, '👍', 'Helpful'], [-1, '👎', 'Not helpful']].map(([v, icon, label]) => (
        <button key={v} onClick={() => onRate(m, v)} aria-label={label} aria-pressed={m.rating === v}
          className={`rounded-md px-1.5 py-0.5 transition ${m.rating === v ? 'bg-black/10' : 'opacity-40 hover:opacity-100'}`}>
          {icon}
        </button>
      ))}
    </div>
  )
}

export function Conversation({ messages, onRate }) {
  return messages.map((m, i) => (
    <div key={m.id ?? `tmp-${i}`} className={m.role === 'user' ? 'ml-auto max-w-[85%]' : 'mr-auto max-w-[85%]'}>
      <div className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 ${
        m.role === 'user' ? 'rounded-br-md bg-black text-white' : 'rounded-bl-md border border-black/10 bg-white'}`}>
        {m.content}
      </div>
      {m.role === 'user' ? <Tags m={m} /> : <Rating m={m} onRate={onRate} />}
    </div>
  ))
}

export default function Chat({ initial = '', compact = false }) {
  const [sid, setSid] = useState(() => sessionId())
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const bottom = useRef(null)

  useEffect(() => {
    api(`/sessions/${sid}/messages`).then(setMessages).catch((e) => setError(e.message))
  }, [sid])
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [messages, busy])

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
        { id: r.message_id, role: 'assistant', content: r.ticket_id ? `${r.response}\n\nYour ticket number is #${r.ticket_id}.` : r.response },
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
        <div className="flex items-center gap-2">
          <span className="relative">
            <Mascot className="h-9 w-9" />
            <span className="absolute bottom-0.5 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" aria-hidden="true" />
          </span>
          <span className="font-semibold">Support Assistant</span>
          <span className="text-xs text-neutral-400">replies instantly</span>
        </div>
        <button onClick={() => { setMessages([]); setError(''); setSid(sessionId(true)) }}
          className="rounded-lg px-2 py-1 text-sm text-neutral-500 hover:bg-neutral-100">New chat</button>
      </div>

      <div className="dots-light flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {messages.length === 0 && !busy && (
          <div className="mx-auto mt-6 max-w-md text-center">
            <Mascot className="mx-auto mb-2 h-20 w-20" />
            <p className="text-2xl font-bold">How can we help?</p>
            <p className="mt-1 text-sm text-neutral-500">Pick a common question or type your own.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {DESKS.map((d) => (
                <button key={d.key} onClick={() => send(d.sample)}
                  className="rounded-full border border-black/10 bg-white px-3 py-1.5 text-sm shadow-sm hover:border-black/30">
                  {d.icon} {d.sample}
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
        <button disabled={busy || !input.trim()} className="pill-dark">Send</button>
      </form>
    </div>
  )
}

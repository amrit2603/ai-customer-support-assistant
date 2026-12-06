import { useEffect, useState } from 'react'
import { api } from '../api'
import { Bot, Globe, Headset, Receipt, Settings, Sparkles } from 'lucide-react'
import { DESKS, Select, RANGE_OPTIONS } from '../ui'

// Floating tiles around the hero, like the app-icon tiles in the design.
const TILES = [
  { Icon: Headset, cls: 'left-[16%] top-[12%] h-16 w-16 bg-black text-white', size: 'h-7 w-7', delay: '0s' },
  { Icon: Globe, cls: 'left-[4%] top-[40%] h-28 w-28 bg-black text-[#3dd6ff]', size: 'h-14 w-14', delay: '1s' },
  { Icon: Settings, cls: 'left-[14%] bottom-[6%] h-28 w-28 bg-neutral-200 text-neutral-500', size: 'h-12 w-12', delay: '2s' },
  { Icon: Receipt, cls: 'right-[12%] top-[14%] h-20 w-20 bg-[#8b3dff] text-white', size: 'h-9 w-9', delay: '1.5s' },
]

// Drop an illustration at web/public/hero.png to fill the big tile; until then it shows an icon.
function HeroArt() {
  const [missing, setMissing] = useState(false)
  return missing
    ? <Bot className="h-16 w-16 text-black" aria-hidden="true" />
    : <img src="/hero.png" alt="" onError={() => setMissing(true)} className="h-full w-full rounded-3xl object-cover" />
}

const STEPS = [
  ['01', 'Classify', 'Every message is sorted into Technical, Billing or General.'],
  ['02', 'Read the mood', 'Sentiment analysis spots frustrated customers instantly.'],
  ['03', 'Route', 'The query goes to the right specialist prompt, with conversation context.'],
  ['04', 'Reply or escalate', 'Happy paths get an instant answer; upset customers get a human and a ticket.'],
]

const FAQ = [
  ['Is the assistant available 24/7?', 'Yes. Replies are generated instantly at any hour; escalated tickets are picked up by the support team.'],
  ['When will a human take over?', 'Whenever a message reads as negative or frustrated, it is escalated automatically and you get a ticket number.'],
  ['Does it remember the conversation?', 'Yes. Recent messages in your conversation are used as context for each reply.'],
  ['How do I rate an answer?', 'Use the thumbs up / down buttons under any reply. Ratings help the team improve answers.'],
  ['Will a real person reply to me?', 'Yes. Escalated chats get a ticket, and a support agent replies right inside the same chat window.'],
]

function Hero({ go }) {
  return (
    <section className="dots-light relative overflow-hidden">
      {TILES.map(({ Icon, cls, size, delay }) => (
        <span key={cls} aria-hidden="true" style={{ animationDelay: delay }} className={`tile absolute hidden animate-float md:flex ${cls}`}>
          <Icon className={size} strokeWidth={1.75} />
        </span>
      ))}
      <span style={{ animationDelay: '0.5s' }}
        className="tile absolute bottom-[10%] right-[6%] hidden h-36 w-36 animate-float overflow-hidden bg-[#d8ff3d] md:flex">
        <HeroArt />
      </span>
      <div className="relative mx-auto flex max-w-2xl flex-col items-center px-6 py-28 text-center md:py-40">
        <h1 className="text-5xl font-extrabold leading-[1.05] tracking-tight md:text-7xl">
          AI-Powered<br />Customer Support
        </h1>
        <p className="mt-6 max-w-sm text-neutral-500">
          Instant answers for technical and billing questions, sentiment-aware routing, and a real human when it matters.
        </p>
        <div className="mt-8 flex gap-3">
          <button onClick={() => go('/chat')} className="pill-dark px-10">Start a Chat</button>
          <a href="#how" className="pill border border-black/10 bg-white hover:bg-neutral-100">How it works</a>
        </div>
      </div>
    </section>
  )
}

// Types out each line, pauses, then moves to the next; reduced-motion users get whole lines.
function Ticker({ lines }) {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [i, setI] = useState(0)
  const [n, setN] = useState(still ? Infinity : 0)
  useEffect(() => {
    const line = lines[i]
    const t = setTimeout(() => {
      if (n < line.length) setN(n + 1)
      else { setI((i + 1) % lines.length); setN(still ? Infinity : 0) }
    }, n < line.length ? 45 : 2200)
    return () => clearTimeout(t)
  }, [i, n])
  return (
    <span className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-2xl bg-white/90 px-3 py-2 text-left text-sm font-medium text-black shadow-lg backdrop-blur">
      <Sparkles className="h-4 w-4 shrink-0 text-[#8b3dff]" aria-hidden="true" />
      <span className="min-h-[1.25rem]" aria-hidden="true">
        {lines[i].slice(0, n)}
        <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-black align-middle" />
      </span>
      <span className="sr-only">{lines.join('. ')}</span>
    </span>
  )
}

function Desks({ go }) {
  const [range, setRange] = useState('day')
  const [counts, setCounts] = useState(null)
  useEffect(() => { api(`/public-stats?range=${range}`).then(setCounts).catch(() => setCounts(null)) }, [range])
  const label = RANGE_OPTIONS.find(([v]) => v === range)[1].toLowerCase()

  return (
    <section className="dots-dark text-white">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="mb-8 flex flex-wrap items-center gap-4">
          <h2 className="text-2xl font-semibold">Support Desks</h2>
          <Select label="Time range" value={range} onChange={setRange} options={RANGE_OPTIONS} />
          {counts && <span className="text-sm text-neutral-400">{counts.total} queries handled</span>}
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {DESKS.map((d) => (
            <button key={d.key} onClick={() => go('/chat', d.sample)}
              className="group rounded-2xl border border-white/15 bg-black p-3 text-left transition hover:-translate-y-1 hover:border-white/40">
              <div className={`relative flex aspect-[4/3.4] items-center justify-center overflow-hidden rounded-xl ${d.bg} ${d.pattern}`}>
                <d.Icon className="-mt-8 h-28 w-28 animate-float text-white drop-shadow-2xl transition group-hover:scale-110" strokeWidth={1.5} aria-hidden="true" />
                <Ticker lines={d.lines} />
              </div>
              <div className="py-5 text-center">
                <h3 className="text-2xl font-semibold text-neutral-200">{d.title}</h3>
                <p className="mt-1 text-xs text-neutral-500">{d.blurb}</p>
                <p className="mt-3 text-xs font-medium text-[#a78bfa]">
                  ◆ {counts ? `${counts.by_category[d.key] || 0} ${range === 'all' ? 'all time' : `this ${label}`}` : 'Ask now →'}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

function HowItWorks() {
  return (
    <section id="how" className="dots-dark border-t border-white/10 text-white">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="mb-8 text-2xl font-semibold">How it works</h2>
        <ol className="grid gap-4 md:grid-cols-4">
          {STEPS.map(([n, title, text]) => (
            <li key={n} className="rounded-2xl border border-white/15 bg-black/60 p-5">
              <span className="font-mono text-xs text-[#d8ff3d]">{n}</span>
              <h3 className="mt-2 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-neutral-400">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Faq() {
  return (
    <section id="faq" className="dots-dark border-t border-white/10 text-white">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <h2 className="mb-6 text-2xl font-semibold">Questions</h2>
        {FAQ.map(([q, a]) => (
          <details key={q} className="group border-b border-white/10 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between font-medium">
              {q}<span className="text-neutral-500 transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-neutral-400">{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

export default function Home({ go }) {
  return (
    <>
      <Hero go={go} />
      <Desks go={go} />
      <HowItWorks />
      <Faq />
    </>
  )
}

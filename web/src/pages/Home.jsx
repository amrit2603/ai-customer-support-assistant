import { useEffect, useState } from 'react'
import { api } from '../api'
import { DESKS, Mascot, Select, RANGE_OPTIONS } from '../ui'

// Floating tiles around the hero, like the app-icon tiles in the design.
const TILES = [
  { icon: '🎧', cls: 'left-[16%] top-[12%] h-16 w-16 bg-black text-3xl', delay: '0s' },
  { icon: '🌐', cls: 'left-[4%] top-[40%] h-28 w-28 bg-black text-6xl', delay: '1s' },
  { icon: '⚙️', cls: 'left-[14%] bottom-[6%] h-28 w-28 bg-neutral-200 text-5xl', delay: '2s' },
  { icon: '🧾', cls: 'right-[12%] top-[14%] h-20 w-20 bg-[#8b3dff] text-4xl', delay: '1.5s' },
  { icon: <Mascot className="h-28 w-28" />, key: 'mascot', cls: 'right-[6%] bottom-[10%] h-36 w-36 bg-[#d8ff3d]', delay: '0.5s' },
]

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
  ['How do I rate an answer?', 'Use the 👍 / 👎 buttons under any reply. Ratings help the team improve answers.'],
]

function Hero({ go }) {
  return (
    <section className="dots-light relative overflow-hidden">
      {TILES.map((t) => (
        <span key={t.key || t.icon} aria-hidden="true" style={{ animationDelay: t.delay }}
          className={`tile absolute hidden animate-float md:flex ${t.cls}`}>
          {t.icon}
        </span>
      ))}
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
                <span className="text-[7rem] drop-shadow-2xl transition group-hover:scale-110" aria-hidden="true">{d.icon}</span>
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

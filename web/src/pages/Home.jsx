import { useEffect, useState } from 'react'
import { api } from '../api'
import { ArrowRight, AudioLines, Bot, BookOpen, Languages, ScanText, Sparkles, Waypoints } from 'lucide-react'
import { DESKS, Select, RANGE_OPTIONS } from '../ui'
import DitherField from '../kavyn/dither-field'
import LiquidButton from '../kavyn/liquid-button'

// Floating tiles around the hero: one-colour ink tiles that match the dithered background.
const TILES = [
  { Icon: Languages, cls: 'left-[14%] top-[12%] h-16 w-16 bg-black text-[#d8ff3d]', size: 'h-7 w-7', delay: '0s' },
  { Icon: AudioLines, cls: 'left-[4%] top-[42%] h-24 w-24 bg-[#d8ff3d] text-black', size: 'h-11 w-11', delay: '1s' },
  { Icon: ScanText, cls: 'left-[13%] bottom-[8%] h-20 w-20 bg-black text-white', size: 'h-9 w-9', delay: '2s' },
  { Icon: BookOpen, cls: 'right-[12%] top-[14%] h-20 w-20 bg-white text-black', size: 'h-9 w-9', delay: '1.5s' },
]

const AI_FEATURES = [
  [Languages, 'Any language'], [AudioLines, 'Voice input'], [ScanText, 'Reads screenshots'],
  [BookOpen, 'Answers from help docs'], [Waypoints, 'Smart human handoff'],
]

// Drop an illustration at web/public/hero.png to fill the big tile; until then it shows an icon.
function HeroArt() {
  const [missing, setMissing] = useState(false)
  return missing
    ? <Bot className="h-16 w-16 text-white" aria-hidden="true" />
    : <img src="/hero.png" alt="" onError={() => setMissing(true)} className="h-full w-full rounded-3xl object-cover" />
}

const STEPS = [
  ['01', 'Understand', 'One AI pass reads the topic, the mood and the language of every message.'],
  ['02', 'Look it up', 'Relevant help articles are pulled in, so answers follow real policy, with sources.'],
  ['03', 'Answer live', 'The reply streams in word by word, in your language, with follow-up suggestions.'],
  ['04', 'Hand off', 'Upset customers get a human, a ticket and an AI summary waiting for the agent.'],
]

const FAQ = [
  ['Is the assistant available 24/7?', 'Yes. Replies are generated instantly at any hour; escalated tickets are picked up by the support team.'],
  ['When will a human take over?', 'Whenever a message reads as negative or frustrated, it is escalated automatically and you get a ticket number.'],
  ['Does it remember the conversation?', 'Yes. Recent messages in your conversation are used as context for each reply.'],
  ['How do I rate an answer?', 'Use the thumbs up / down buttons under any reply. Ratings help the team improve answers.'],
  ['Can I write in my own language or send a screenshot?', 'Yes. Write or speak in any language and the reply comes back in it. Attach a screenshot and the AI reads the error for you.'],
  ['Can I try the Agent Desk?', 'Yes. Click Agent Login: the demo password is right there on the sign-in page.'],
  ['Will a real person reply to me?', 'Yes. Escalated chats get a ticket, and a support agent replies right inside the same chat window.'],
]

function Hero({ go }) {
  return (
    <section className="relative">
      <DitherField pattern="waves" dither="bayer8" pixel={4} cursor="ripple" intensity={0.85} contrast={1.2} speed={0.6}
        className="min-h-[38rem] md:min-h-[44rem]">
        {TILES.map(({ Icon, cls, size, delay }) => (
          <span key={cls} aria-hidden="true" style={{ animationDelay: delay }} className={`tile absolute hidden animate-float md:flex ${cls}`}>
            <Icon className={size} strokeWidth={1.75} />
          </span>
        ))}
        <span style={{ animationDelay: '0.5s' }}
          className="tile absolute bottom-[10%] right-[6%] hidden h-36 w-36 animate-float overflow-hidden bg-[#8b3dff] md:flex">
          <HeroArt />
        </span>
        <div className="relative mx-auto flex max-w-2xl flex-col items-center py-16 text-center">
          <span className="mb-5 inline-flex items-center gap-1.5 rounded-full bg-black px-3 py-1 font-mono text-xs text-[#d8ff3d]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> AI SUPPORT, LIVE
          </span>
          <h1 className="text-5xl font-extrabold leading-[1.05] tracking-tight md:text-7xl">
            AI-Powered<br />Customer Support
          </h1>
          <p className="mt-6 max-w-md rounded-xl bg-white/60 px-2 text-neutral-600 backdrop-blur-sm">
            Streaming answers in any language, grounded in your help docs, with a real human the moment a customer gets upset.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <LiquidButton onClick={() => go('/chat')}>Start a chat <ArrowRight className="h-4 w-4" /></LiquidButton>
            <a href="#/agent" className="pill border border-black/10 bg-white hover:bg-neutral-100">Try the Agent Desk</a>
          </div>
          <ul className="mt-6 flex flex-wrap justify-center gap-2 text-xs font-medium">
            {AI_FEATURES.map(([Icon, label]) => (
              <li key={label} className="flex items-center gap-1.5 rounded-full border border-black/10 bg-white/80 px-3 py-1 backdrop-blur">
                <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
              </li>
            ))}
          </ul>
        </div>
      </DitherField>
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

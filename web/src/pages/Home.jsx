import { useEffect, useState } from 'react'
import {
  ArrowRight, AudioLines, BookOpen, ChartLine, Clock, FileText, Gauge, Headset, ImagePlus, KeyRound, Languages,
  ListChecks, MessageSquareQuote, Sparkles, UserRound, Wand2,
} from 'lucide-react'
import { api } from '../api'
import { DESKS, Select, RANGE_OPTIONS } from '../ui'
import DitherField from '../kavyn/dither-field'
import LiquidButton from '../kavyn/liquid-button'

// What a customer can do, each with a way to try it right now.
const CUSTOMER_FEATURES = [
  { Icon: Languages, title: 'Any language', text: 'Write in Hindi, Spanish or anything else. The answer comes back in the same language.', try: '¿Dónde está mi pedido?' },
  { Icon: BookOpen, title: 'Answers from help docs', text: 'Replies follow real policy and show the article they came from.', try: 'How do I get a refund for a double charge?' },
  { Icon: Gauge, title: 'Mood meter', text: 'The chat reads how you feel. When it turns upset, a human is pulled in.', try: 'This is the third time the app crashed and I am really annoyed' },
  { Icon: UserRound, title: 'Talk to a human', text: 'One click opens a ticket. Agent replies and typing show live in the same chat.', try: 'My invoice shows the wrong company name' },
  { Icon: AudioLines, title: 'Voice input', text: 'Tap the microphone and speak. Works in Chrome, Edge and Safari.' },
  { Icon: ImagePlus, title: 'Screenshot reading', text: 'Attach a screenshot. The AI reads the error on it and answers.' },
  { Icon: Sparkles, title: 'Smart follow-ups', text: 'Three likely next questions after every answer, one click away.', try: 'My phone won\'t turn on after the update' },
  { Icon: FileText, title: 'Summary and transcript', text: 'Get a three-line summary of the chat, or download the whole thing.' },
]

const AGENT_FEATURES = [
  [ListChecks, 'AI summary and priority on every ticket'],
  [Wand2, 'Draft with AI, then edit and send'],
  [MessageSquareQuote, 'Canned replies for common answers'],
  [Clock, 'Waiting time and overdue flags'],
  [ChartLine, 'Weekly AI insights and top topics'],
  [KeyRound, 'Demo password shown on the sign-in page'],
]

const STEPS = [
  ['01', 'Understand', 'One AI pass reads the topic, the mood and the language of every message.'],
  ['02', 'Look it up', 'Relevant help articles are pulled in, so answers follow real policy.'],
  ['03', 'Answer live', 'The reply streams in word by word, with follow-up suggestions.'],
  ['04', 'Hand off', 'Upset customers get a human, a ticket and an AI summary for the agent.'],
]

const FAQ = [
  ['Is the assistant available 24/7?', 'Yes. Replies are instant at any hour; escalated tickets are picked up by the support team.'],
  ['When will a human take over?', 'When a message reads as upset, or whenever you press "Talk to a human". You get a ticket number right away.'],
  ['Can I write in my own language or send a screenshot?', 'Yes. Write or speak in any language and the reply comes back in it. Attach a screenshot and the AI reads it.'],
  ['Does it remember the conversation?', 'Yes. Recent messages are used as context for each reply.'],
  ['Can I try the Agent Desk?', 'Yes. Open Agent login: the demo password is on the sign-in page.'],
]

// A static, true-to-life preview of the chat, so visitors see the features before they click.
function ProductPreview() {
  return (
    <div className="w-full max-w-md rounded-2xl border border-black/10 bg-white text-left shadow-[0_24px_60px_-20px_rgba(0,0,0,.35)]" aria-hidden="true">
      <div className="flex items-center justify-between border-b border-black/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-black text-[#d8ff3d]"><Headset className="h-4 w-4" /></span>
          <span className="text-sm font-semibold">Support Assistant</span>
        </div>
        <span className="flex items-center gap-1.5 text-[11px] text-neutral-500">
          Mood
          <span className="relative h-1 w-14 rounded-full bg-gradient-to-r from-rose-400 via-amber-300 to-emerald-400">
            <span className="absolute left-[72%] top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-black" />
          </span>
          <span className="font-medium text-black">Calm</span>
        </span>
      </div>
      <div className="space-y-2.5 bg-neutral-50 p-4 text-[13px] leading-relaxed">
        <div className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-black px-3 py-2 text-white">मेरा ऑर्डर अभी तक नहीं आया</div>
        <div className="flex justify-end gap-1 text-[10px]">
          <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-indigo-800">General</span>
          <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-sky-800">Hindi</span>
        </div>
        <div className="max-w-[88%] rounded-2xl rounded-bl-md border border-black/10 bg-white px-3 py-2">
          चिंता न करें! स्टैंडर्ड डिलीवरी में <b>3–5 कार्यदिवस</b> लगते हैं। ट्रैकिंग लिंक आपके ईमेल में है।
        </div>
        <p className="flex items-center gap-1 text-[10px] text-neutral-400"><BookOpen className="h-3 w-3" /> From: Orders, shipping and delivery</p>
        <div className="flex flex-wrap gap-1.5">
          {['ट्रैकिंग कहाँ मिलेगी?', 'ऑर्डर रद्द करें', 'किसी इंसान से बात'].map((f) => (
            <span key={f} className="rounded-full border border-black/15 bg-white px-2 py-0.5 text-[11px]">{f}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

function Hero({ go }) {
  return (
    <section className="border-b border-black/5">
      <DitherField pattern="waves" dither="bayer8" pixel={4} cursor="ripple" intensity={0.45} contrast={1.1} speed={0.5}
        className="min-h-[36rem]">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-2 py-14 md:px-6 lg:grid-cols-[1.25fr_1fr]">
          <div className="text-center lg:text-left">
            <span className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white/80 px-3 py-1 text-xs font-medium backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live demo · no sign-up
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-tight md:text-[3.5rem]">
              Answers in seconds.<br />A human when it matters.
            </h1>
            <p className="mx-auto mt-5 max-w-md text-base text-neutral-600 lg:mx-0">
              An AI support desk that replies in your language, grounded in real help articles, and hands upset
              customers to a person with the context already written up.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 lg:justify-start">
              <LiquidButton onClick={() => go('/chat')} className="h-14 w-48">Start a chat <ArrowRight className="h-4 w-4" /></LiquidButton>
              <a href="#/agent" className="group inline-flex items-center gap-1.5 text-sm font-semibold">
                Open the Agent Desk <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden="true" />
              </a>
            </div>
          </div>
          <div className="flex justify-center lg:justify-end"><ProductPreview /></div>
        </div>
      </DitherField>
    </section>
  )
}

function Features({ go }) {
  return (
    <section id="features" className="dots-light">
      <div className="mx-auto max-w-6xl px-6 py-20">
        <p className="text-sm font-semibold text-neutral-500">Features</p>
        <h2 className="mt-1 max-w-xl text-3xl font-bold tracking-tight">Everything a customer can do. Try any of them.</h2>
        <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-black/10 bg-black/10 sm:grid-cols-2 lg:grid-cols-4">
          {CUSTOMER_FEATURES.map((f) => (
            <div key={f.title} className="flex flex-col bg-white p-5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-100 text-black">
                <f.Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-[15px] font-semibold">{f.title}</h3>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-neutral-500">{f.text}</p>
              <button onClick={() => go('/chat', f.try || '')}
                className="group mt-4 inline-flex w-fit items-center gap-1 text-sm font-semibold">
                Try it <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-6 grid items-center gap-6 rounded-2xl border border-white/10 bg-[#0a0a0a] p-8 text-white md:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="text-sm font-semibold text-[#d8ff3d]">For the support team</p>
            <h3 className="mt-1 text-2xl font-bold tracking-tight">An Agent Desk anyone can open.</h3>
            <p className="mt-2 text-sm text-neutral-400">The password is on the sign-in page. Reply to the tickets you just created.</p>
            <a href="#/agent" className="pill-light mt-5 py-2">Open the Agent Desk <ArrowRight className="h-4 w-4" aria-hidden="true" /></a>
          </div>
          <ul className="grid gap-3 text-sm sm:grid-cols-2">
            {AGENT_FEATURES.map(([Icon, label]) => (
              <li key={label} className="flex items-center gap-3 rounded-xl border border-white/10 px-4 py-3">
                <Icon className="h-4 w-4 shrink-0 text-[#d8ff3d]" strokeWidth={1.75} aria-hidden="true" /> {label}
              </li>
            ))}
          </ul>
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
    <p className="mt-4 flex min-h-[1.25rem] items-center gap-2 font-mono text-xs text-neutral-300">
      <span className="text-[#d8ff3d]" aria-hidden="true">&gt;</span>
      <span aria-hidden="true">{lines[i].slice(0, n)}<span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-[#d8ff3d] align-middle" /></span>
      <span className="sr-only">{lines.join('. ')}</span>
    </p>
  )
}

function Desks({ go }) {
  const [range, setRange] = useState('day')
  const [counts, setCounts] = useState(null)
  useEffect(() => { api(`/public-stats?range=${range}`).then(setCounts).catch(() => setCounts(null)) }, [range])
  const label = RANGE_OPTIONS.find(([v]) => v === range)[1].toLowerCase()

  return (
    <section className="dots-dark text-white">
      <div className="mx-auto max-w-6xl px-6 py-20">
        <div className="mb-8 flex flex-wrap items-center gap-4">
          <h2 className="text-2xl font-semibold tracking-tight">Support Desks</h2>
          <Select label="Time range" value={range} onChange={setRange} options={RANGE_OPTIONS} />
          {counts && <span className="text-sm text-neutral-400">{counts.total} queries handled</span>}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {DESKS.map((d) => (
            <button key={d.key} onClick={() => go('/chat', d.sample)}
              className="group rounded-2xl border border-white/10 bg-[#0d0d0d] p-6 text-left transition hover:border-white/30">
              <div className="flex items-center justify-between">
                <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${d.chip}`}>
                  <d.Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="text-xs text-neutral-500">
                  {counts ? `${counts.by_category[d.key] || 0} ${range === 'all' ? 'all time' : `this ${label}`}` : ''}
                </span>
              </div>
              <h3 className="mt-5 text-lg font-semibold">{d.title}</h3>
              <p className="mt-1 text-sm text-neutral-400">{d.blurb}</p>
              <Ticker lines={d.lines} />
              <p className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-white">
                Ask: “{d.sample}” <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
              </p>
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
      <div className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="mb-8 text-2xl font-semibold tracking-tight">How it works</h2>
        <ol className="grid gap-4 md:grid-cols-4">
          {STEPS.map(([n, title, text]) => (
            <li key={n} className="rounded-2xl border border-white/10 bg-[#0d0d0d] p-5">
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
      <div className="mx-auto max-w-3xl px-6 py-20">
        <h2 className="mb-6 text-2xl font-semibold tracking-tight">Questions</h2>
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
      <Features go={go} />
      <Desks go={go} />
      <HowItWorks />
      <Faq />
    </>
  )
}

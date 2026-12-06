import { useEffect, useState } from 'react'
import { ArrowRight, Check, Cookie, MessageCircle, Moon, Sun, X } from 'lucide-react'
import { api } from './api'
import { Logo } from './ui'
import Home from './pages/Home'
import Chat from './pages/Chat'
import Agent from './pages/Agent'

const REPO = 'https://github.com/amrit2603/ai-customer-support-assistant'

// Hash routing: "#/chat" is a page; any other hash ("#faq") is a section on the home page.
function readRoute() {
  const h = location.hash.slice(1)
  return h.startsWith('/') ? h : '/'
}

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  function flip() {
    document.documentElement.classList.toggle('dark', !dark)
    localStorage.setItem('theme', dark ? 'light' : 'dark')
    setDark(!dark)
  }
  return (
    <button onClick={flip} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="rounded-xl p-2.5 hover:bg-black/5">
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  )
}

function Nav({ route, go }) {
  const links = [['/', 'Home'], ['/chat', 'Chat'], ['#how', 'How it works'], ['#faq', 'FAQ']]
  return (
    <header className="sticky top-0 z-30 border-b border-black/5 bg-[#f1f1f1]/85 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4" aria-label="Main">
        <div className="flex items-center gap-6">
          <a href="#/" aria-label="SupportAI home" className="flex items-center gap-2">
            <Logo /><span className="hidden font-extrabold tracking-tight sm:inline">SupportAI</span>
          </a>
          <ul className="flex gap-1 text-sm font-medium">
            {links.map(([to, label]) => {
              const active = to === route
              return (
                <li key={to}>
                  <a href={to.startsWith('#') ? to : `#${to}`} aria-current={active ? 'page' : undefined}
                    className={`rounded-lg px-2.5 py-1.5 ${active ? 'text-[#2f3cff]' : 'hover:bg-black/5'} ${to.startsWith('#') ? 'hidden md:inline' : ''}`}>
                    {label}
                  </a>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <button onClick={() => go('/agent')} className="pill-dark">Agent Login</button>
        </div>
      </nav>
    </header>
  )
}

function Footer() {
  const [email, setEmail] = useState('')
  const [sub, setSub] = useState('')
  const [cookies, setCookies] = useState(() => localStorage.getItem('cookie_consent'))
  const [more, setMore] = useState(false)

  async function subscribe(e) {
    e.preventDefault()
    try {
      await api('/subscribe', { method: 'POST', body: JSON.stringify({ email }) })
      setSub('Subscribed')
      setEmail('')
    } catch {
      setSub('Please enter a valid email.')
    }
  }

  return (
    <footer className="dots-dark relative overflow-hidden border-t border-white/10 font-mono text-xs text-white">
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 select-none text-center text-[9rem] font-black leading-none tracking-tighter text-white/[0.04] md:text-[14rem]">
        SUPPORT
      </span>
      <div className="relative mx-auto grid max-w-6xl gap-10 px-6 py-14 md:grid-cols-[1fr_1fr_auto_1fr]">
        <div className="space-y-4">
          <p>©{new Date().getFullYear()} SUPPORTAI</p>
          <p className="text-neutral-400">BUILT WITH LANGGRAPH + GROQ · UI BITS FROM KAVYNUI</p>
          <a href={REPO} className="inline-block underline-offset-4 hover:underline">VIEW SOURCE ↗</a>
        </div>

        <form onSubmit={subscribe} className="space-y-3">
          <label htmlFor="newsletter" className="block">MAILING LIST</label>
          <div className="flex w-60 items-center rounded-full border border-white/70 pl-4 pr-1">
            <input id="newsletter" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address" className="w-full bg-transparent py-1.5 placeholder:text-neutral-400 focus:outline-none" />
            <button aria-label="Subscribe" className="rounded-full p-1.5 hover:bg-white hover:text-black"><ArrowRight className="h-3.5 w-3.5" /></button>
          </div>
          {sub && <p className="text-neutral-400" role="status">{sub}</p>}
        </form>

        <div className="hidden justify-center md:flex" aria-hidden="true">
          <div className="-mb-14 flex flex-col items-center">
            <span className="flex h-24 w-24 animate-float items-center justify-center rounded-3xl bg-[#d8ff3d] text-black shadow-[0_20px_40px_rgba(216,255,61,.25)]">
              <Cookie className="h-12 w-12" strokeWidth={1.5} />
            </span>
            <span className="mt-2 h-16 w-32 rounded-t-3xl bg-gradient-to-b from-neutral-800 to-black" />
          </div>
        </div>

        <div className="space-y-3">
          <p>COOKIES POLICY</p>
          {cookies ? (
            <p className="flex items-center gap-1 text-neutral-400"><Check className="h-3.5 w-3.5" aria-hidden="true" /> PREFERENCES SAVED</p>
          ) : (
            <div className="flex gap-2">
              <button className="pill-outline" onClick={() => { localStorage.setItem('cookie_consent', 'accepted'); setCookies('accepted') }}>Accept</button>
              <button className="pill-outline" onClick={() => setMore((m) => !m)} aria-expanded={more}>Find out more</button>
            </div>
          )}
          {more && !cookies && (
            <p className="max-w-xs leading-relaxed text-neutral-400">
              No tracking cookies. We keep your chat session ID and preferences in your browser so conversations survive a reload.
            </p>
          )}
          <a href={REPO} aria-label="GitHub" className="inline-block pt-2 hover:opacity-70">
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.4c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.56-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.4-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" /></svg>
          </a>
        </div>
      </div>
    </footer>
  )
}

function ChatWidget() {
  const [open, setOpen] = useState(false)
  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && <div className="w-[min(24rem,calc(100vw-2.5rem))]"><Chat compact /></div>}
      <button onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close chat' : 'Open chat'} aria-expanded={open}
        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-black text-2xl text-white shadow-2xl transition hover:scale-105">
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  )
}

export default function App() {
  const [route, setRoute] = useState(readRoute)
  const [prefill, setPrefill] = useState('')

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute())
      const id = location.hash.slice(1)
      if (id && !id.startsWith('/')) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }))
      else window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  function go(path, text = '') {
    setPrefill(text)
    location.hash = path
  }

  // Bare chat for the embeddable widget (see public/widget.js).
  if (route === '/embed') return <div className="h-screen p-0"><Chat compact /></div>

  return (
    <div className="flex min-h-screen flex-col">
      <Nav route={route} go={go} />
      <main className="flex-1">
        {route === '/chat' ? (
          <div className="dots-light px-4 py-8"><div className="mx-auto max-w-3xl"><Chat key={prefill} initial={prefill} /></div></div>
        ) : route === '/agent' ? (
          <div className="dots-light min-h-[70vh] px-4 py-8"><div className="mx-auto max-w-6xl"><Agent /></div></div>
        ) : (
          <Home go={go} />
        )}
      </main>
      <Footer />
      {route === '/' && <ChatWidget />}
    </div>
  )
}

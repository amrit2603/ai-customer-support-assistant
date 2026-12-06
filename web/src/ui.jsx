import { ChevronDown, MessagesSquare, Receipt, Wrench } from 'lucide-react'

export const SENTIMENT_STYLE = {
  Positive: 'bg-emerald-100 text-emerald-800',
  Neutral: 'bg-neutral-200 text-neutral-700',
  Negative: 'bg-rose-100 text-rose-800',
}

export const DESKS = [
  {
    key: 'Technical', title: 'Technical Desk', Icon: Wrench, bg: 'bg-[#ff4d2e]',
    pattern: 'bg-[linear-gradient(rgba(255,255,255,.15)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.15)_1px,transparent_1px)] bg-[size:28px_28px]',
    blurb: 'Devices, apps, logins and bugs.',
    lines: ['Step-by-step fixes in seconds', 'Remembers what you already tried', 'Stuck? A human engineer steps in'], sample: "My phone won't turn on after the update",
  },
  {
    key: 'Billing', title: 'Billing Desk', Icon: Receipt, bg: 'bg-[#8b3dff]',
    pattern: 'bg-[radial-gradient(circle_at_30%_20%,rgba(120,255,200,.55),transparent_45%)]',
    blurb: 'Invoices, refunds and payments.',
    lines: ['Invoices and refunds, explained', 'Senses frustration, escalates fast', 'Your ticket number, instantly'], sample: 'Can I get an invoice for my last purchase?',
  },
  {
    key: 'General', title: 'General Desk', Icon: MessagesSquare, bg: 'bg-[#1d1d1d]',
    pattern: 'bg-[repeating-linear-gradient(45deg,rgba(255,255,255,.06)_0_2px,transparent_2px_14px)]',
    blurb: 'Orders, launches and everything else.',
    lines: ['Ask anything, any hour', 'Answers you can skim', 'Rate every reply to make it smarter'], sample: 'When does the new model launch?',
  },
]

export function Logo({ className = 'h-10 w-10' }) {
  return <img src="/favicon.svg" alt="" className={`rounded-xl shadow-md ${className}`} />
}

export function Badge({ children, className = 'bg-indigo-100 text-indigo-800' }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>{children}</span>
}

// White pill dropdown, as in the "Day ▾" control of the design.
export function Select({ label, value, onChange, options }) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cursor-pointer appearance-none rounded-lg bg-white py-1.5 pl-3 pr-9 text-sm font-semibold text-black shadow focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-black" aria-hidden="true" />
    </label>
  )
}

export const RANGE_OPTIONS = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['all', 'All time']]

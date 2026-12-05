export const SENTIMENT_STYLE = {
  Positive: 'bg-emerald-100 text-emerald-800',
  Neutral: 'bg-neutral-200 text-neutral-700',
  Negative: 'bg-rose-100 text-rose-800',
}

export const DESKS = [
  {
    key: 'Technical', title: 'Technical Desk', icon: '🛠️', bg: 'bg-[#ff4d2e]',
    pattern: 'bg-[linear-gradient(rgba(255,255,255,.15)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.15)_1px,transparent_1px)] bg-[size:28px_28px]',
    blurb: 'Devices, apps, logins and bugs.', sample: "My phone won't turn on after the update",
  },
  {
    key: 'Billing', title: 'Billing Desk', icon: '🧾', bg: 'bg-[#8b3dff]',
    pattern: 'bg-[radial-gradient(circle_at_30%_20%,rgba(120,255,200,.55),transparent_45%)]',
    blurb: 'Invoices, refunds and payments.', sample: 'Can I get an invoice for my last purchase?',
  },
  {
    key: 'General', title: 'General Desk', icon: '💬', bg: 'bg-[#1d1d1d]',
    pattern: 'bg-[repeating-linear-gradient(45deg,rgba(255,255,255,.06)_0_2px,transparent_2px_14px)]',
    blurb: 'Orders, launches and everything else.', sample: 'When does the new model launch?',
  },
]

export function Logo({ className = 'h-10 w-10 text-xl' }) {
  return (
    <span className={`flex items-center justify-center rounded-xl bg-black shadow-md ${className}`} aria-hidden="true">
      <span className="bg-[conic-gradient(from_90deg,#ff4d2e,#ffd400,#c6ff3d,#3dd6ff,#8b3dff,#ff4d2e)] bg-clip-text font-black text-transparent">✦</span>
    </span>
  )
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
      <span className="pointer-events-none absolute right-3 text-[10px] text-black">▼</span>
    </label>
  )
}

export const RANGE_OPTIONS = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['all', 'All time']]

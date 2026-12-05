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

export function Logo({ className = 'h-10 w-10' }) {
  return <img src="/favicon.svg" alt="" className={`rounded-xl shadow-md ${className}`} />
}

// Support-bot mascot: friendly face with a headset.
export function Mascot({ className = 'h-24 w-24', title }) {
  return (
    <svg viewBox="0 0 120 120" className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id="mascot-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#e4e4e4" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="110" rx="30" ry="5" fill="#000" opacity=".15" />
      <path d="M22 58a38 38 0 0 1 76 0" fill="none" stroke="#111" strokeWidth="7" strokeLinecap="round" />
      <rect x="26" y="34" width="68" height="62" rx="22" fill="url(#mascot-face)" stroke="#111" strokeWidth="4" />
      <rect x="14" y="52" width="14" height="26" rx="7" fill="#8b3dff" stroke="#111" strokeWidth="4" />
      <rect x="92" y="52" width="14" height="26" rx="7" fill="#8b3dff" stroke="#111" strokeWidth="4" />
      <path d="M99 78c0 14-10 20-24 20" fill="none" stroke="#111" strokeWidth="4" strokeLinecap="round" />
      <circle cx="72" cy="98" r="5" fill="#ff4d2e" stroke="#111" strokeWidth="3" />
      <ellipse cx="47" cy="62" rx="6" ry="8" fill="#111" /><ellipse cx="73" cy="62" rx="6" ry="8" fill="#111" />
      <circle cx="49" cy="59" r="2" fill="#fff" /><circle cx="75" cy="59" r="2" fill="#fff" />
      <path d="M50 78q10 9 20 0" fill="none" stroke="#111" strokeWidth="4" strokeLinecap="round" />
      <circle cx="38" cy="76" r="4" fill="#ff4d2e" opacity=".35" /><circle cx="82" cy="76" r="4" fill="#ff4d2e" opacity=".35" />
      <path d="M60 34v-9" stroke="#111" strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="21" r="6" fill="#d8ff3d" stroke="#111" strokeWidth="4" />
    </svg>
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

import { useId } from 'react'

export function LappifyLogo({ tone = 'dark', className = '' }) {
  const raw = useId().replace(/:/g, '')
  const tag = tone === 'light' ? 'text-white/90' : 'text-slate-500'
  return (
    <div className={`flex flex-col items-center ${className}`}>
      <svg viewBox="0 0 320 62" className="h-11 w-auto" aria-hidden="true">
        <defs>
          <linearGradient id={raw} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#3DDC4A" />
            <stop offset="38%" stopColor="#C6E22A" />
            <stop offset="68%" stopColor="#3AA0FF" />
            <stop offset="100%" stopColor="#2457FF" />
          </linearGradient>
        </defs>
        <text x="160" y="46" textAnchor="middle" fontFamily="Trebuchet MS, Segoe UI, sans-serif" fontSize="32" fontStyle="italic" fontWeight="800" fill={`url(#${raw})`}>
          Vetri Buyback
        </text>
      </svg>
      <p className={`-mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] ${tag}`}>Laptop Sales & Service</p>
    </div>
  )
}

export function SettingsMark() {
  return (
    <div className="flex h-full flex-col items-center justify-center text-[#F25C19]">
      <svg viewBox="0 0 72 42" className="mb-2 h-12 w-16" aria-hidden="true">
        <rect x="8" y="4" width="56" height="28" rx="3" fill="none" stroke="#F25C19" strokeWidth="3" />
        <path d="M4 38h64" stroke="#F25C19" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <div className="text-center text-[22px] font-extrabold leading-none tracking-wide">Vetri Buyback</div>
      <div className="mt-2 text-[10px] font-semibold tracking-[0.22em]">BUY • TRADE • UPGRADE</div>
    </div>
  )
}

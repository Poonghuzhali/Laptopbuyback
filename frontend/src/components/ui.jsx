import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, MoreVertical, X } from 'lucide-react'
import { DASHBOARD_STATUS, WORKFLOW_STATUS } from '../format'

export function Pill({ status, map = 'dashboard', label }) {
  const source = map === 'workflow' ? WORKFLOW_STATUS : DASHBOARD_STATUS
  const style = source[status] || { bg: '#F1F5F9', color: '#475569', label: status || '—' }
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: style.bg, color: style.color }}>
      {label || style.label}
    </span>
  )
}

export function Avatar({ initials, color = '#F25C19', size = 36 }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full text-xs font-bold text-white"
      style={{ background: color, width: size, height: size }}
    >
      {initials}
    </span>
  )
}

export function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className={`max-h-[90vh] w-full overflow-auto rounded-2xl bg-white p-6 shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`} onClick={(event) => event.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h3 className="text-lg font-bold text-ink">{title}</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function ActionMenu({ items }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const close = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((value) => !value)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Actions">
        <MoreVertical size={16} />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-48 overflow-hidden rounded-xl border border-slate-100 bg-white py-1 text-left shadow-xl">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setOpen(false)
                item.onClick()
              }}
              className={`block w-full px-3 py-2 text-left text-sm hover:bg-orange-50 ${item.danger ? 'text-rose-600' : 'text-slate-700'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function PageButtons({ page, count, pageSize, onPage }) {
  const pages = Math.max(1, Math.ceil(count / pageSize))
  const windowStart = Math.max(1, Math.min(page - 2, pages - 4))
  const visible = Array.from({ length: Math.min(5, pages) }, (_, index) => windowStart + index).filter((item) => item <= pages)
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 disabled:opacity-40">
        <ChevronLeft size={16} />
      </button>
      {visible.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onPage(item)}
          className={`grid h-8 w-8 place-items-center rounded-lg text-sm font-semibold ${item === page ? 'bg-[#F25C19] text-white' : 'text-slate-500 hover:bg-slate-100'}`}
        >
          {item}
        </button>
      ))}
      <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 disabled:opacity-40">
        <ChevronRight size={16} />
      </button>
    </div>
  )
}

export function Field({ label, children }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-slate-600">{label}</span>
      {children}
    </label>
  )
}

export function TextField(props) {
  return <input {...props} className={`h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#F25C19] ${props.className || ''}`} />
}

export function SelectField(props) {
  return <select {...props} className={`h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[#F25C19] ${props.className || ''}`} />
}

export function PrimaryButton({ children, className = '', ...props }) {
  return (
    <button {...props} className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#F25C19] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#ea520f] disabled:opacity-60 ${className}`}>
      {children}
    </button>
  )
}

export function SoftBadge({ children, tone = 'green' }) {
  const tones = {
    green: 'bg-emerald-50 text-emerald-600',
    orange: 'bg-orange-50 text-orange-600',
    red: 'bg-rose-50 text-rose-600',
    amber: 'bg-amber-50 text-amber-600',
    blue: 'bg-sky-50 text-sky-600',
    slate: 'bg-slate-100 text-slate-600',
  }
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tones[tone]}`}>{children}</span>
}

export function CheckRow({ checked, label, onChange }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex items-center gap-2 text-sm text-slate-600">
      <span className={`grid h-4 w-4 place-items-center rounded border ${checked ? 'border-[#F25C19] bg-[#F25C19] text-white' : 'border-slate-300 bg-white'}`}>
        {checked && <Check size={12} strokeWidth={3} />}
      </span>
      {label}
    </button>
  )
}

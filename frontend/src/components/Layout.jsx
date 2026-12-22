import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  ChevronDown,
  CreditCard,
  Laptop,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  Store,
  Users,
} from 'lucide-react'
import api from '../api'
import { useAuth, useRefresh } from '../auth'
import { LappifyLogo } from './Logo'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/buyback', label: 'Buyback', icon: Laptop },
  { to: '/employees', label: 'Employees', icon: Users },
  { to: '/payments', label: 'Payments', icon: CreditCard },
  { to: '/sellers', label: 'Sellers', icon: Store },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const META = {
  '/dashboard': ['Dashboard 👋', "Hello Admin! Here's what's happening with your buyback operations today."],
  '/buyback': ['Buyback', ''],
  '/employees': ['Employee 👋', 'Manage field employees, assignments and buyback operations.'],
  '/payments': ['Payments', 'Track seller payouts, pending transfers and settlement status.'],
  '/sellers': ['Sellers', 'Manage and monitor all seller accounts, KYC status and buyback activity.'],
  '/inventory': ['Inventory & Asset Vault', 'Comprehensive lifecycle tracking for acquired laptops post-buyback — inspection audits, warehouse custody, specs & liquidation readiness.'],
  '/reports': ['Reports', 'Analyse buyback throughput, purchase value and settlement performance.'],
  '/settings': ['Settings', 'Manage your company profile and application information.'],
}

export default function Layout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { tick } = useRefresh()
  const [notes, setNotes] = useState({ unread: 0, results: [] })
  const [openNotes, setOpenNotes] = useState(false)
  const [openProfile, setOpenProfile] = useState(false)
  const noteRef = useRef(null)
  const profileRef = useRef(null)
  const [title, subtitle] = META[pathname] || ['Vetri Buyback', '']

  useEffect(() => {
    let ignore = false
    api.get('/api/notifications/').then(({ data }) => {
      if (!ignore) setNotes(data)
    }).catch(() => {})
    return () => { ignore = true }
  }, [pathname, tick])

  useEffect(() => {
    const close = (event) => {
      if (noteRef.current && !noteRef.current.contains(event.target)) setOpenNotes(false)
      if (profileRef.current && !profileRef.current.contains(event.target)) setOpenProfile(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const markAll = async () => {
    const { data } = await api.post('/api/notifications/')
    setNotes((current) => ({ unread: data.unread, results: current.results.map((item) => ({ ...item, is_read: true })) }))
  }

  const onLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="flex min-h-full items-start bg-[#F5F7FB]">
      <aside className="sticky top-0 flex h-screen w-[220px] shrink-0 flex-col overflow-y-auto bg-[#F25C19] py-5 text-white">
        <div className="px-4 pb-6">
          <LappifyLogo tone="light" />
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `mx-3 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-white text-[#F25C19] shadow-sm' : 'text-white hover:bg-white/10'}`}
              >
                <Icon size={18} />
                {item.label}
              </NavLink>
            )
          })}
        </nav>
        <button type="button" onClick={onLogout} className="mx-3 mt-4 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white hover:bg-white/10">
          <LogOut size={18} />
          Logout
        </button>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-[74px] items-center justify-between border-b border-slate-100 bg-white px-6">
          <h1 className="text-[22px] font-bold tracking-tight text-ink">{title}</h1>
          <div className="flex items-center gap-3">
            <div className="relative" ref={noteRef}>
              <button type="button" onClick={() => { setOpenNotes((value) => !value); setOpenProfile(false) }} className="relative grid h-10 w-10 place-items-center rounded-full border border-slate-200 text-slate-600" aria-label="Notifications">
                <Bell size={18} />
                {notes.unread > 0 && (
                  <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#F25C19] px-1 text-[10px] font-bold text-white">{notes.unread}</span>
                )}
              </button>
              {openNotes && (
                <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <p className="font-semibold">Notifications</p>
                    <button type="button" onClick={markAll} className="text-xs font-semibold text-[#F25C19]">Mark all read</button>
                  </div>
                  <div className="max-h-80 overflow-auto">
                    {notes.results.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={async () => {
                          const { data } = await api.post(`/api/notifications/${item.id}/read/`)
                          setNotes((current) => ({
                            unread: data.unread,
                            results: current.results.map((row) => row.id === item.id ? { ...row, is_read: true } : row),
                          }))
                        }}
                        className={`block w-full border-b border-slate-50 px-4 py-3 text-left hover:bg-orange-50/50 ${item.is_read ? 'opacity-60' : ''}`}
                      >
                        <p className="text-sm font-semibold text-ink">{item.title}</p>
                        <p className="text-xs text-slate-500">{item.body}</p>
                        <p className="mt-1 text-[11px] text-slate-400">{item.time_label}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="relative" ref={profileRef}>
              <button type="button" onClick={() => { setOpenProfile((value) => !value); setOpenNotes(false) }} className="flex items-center gap-2 rounded-full border border-slate-200 py-1 pl-1 pr-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[#FFF1EA] text-[#F25C19]">
                  <Users size={16} />
                </span>
                <span className="text-left leading-tight">
                  <span className="block text-sm font-semibold text-ink">{user?.full_name || 'Admin User'}</span>
                  <span className="block text-[11px] text-slate-400">{user?.role || 'Administrator'}</span>
                </span>
                <ChevronDown size={16} className="text-slate-400" />
              </button>
              {openProfile && (
                <div className="absolute right-0 z-40 mt-2 w-48 overflow-hidden rounded-xl border border-slate-100 bg-white py-1 shadow-xl">
                  <button type="button" onClick={() => { setOpenProfile(false); navigate('/settings') }} className="block w-full px-3 py-2 text-left text-sm hover:bg-orange-50">Profile & settings</button>
                  <button type="button" onClick={onLogout} className="block w-full px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50">Logout</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="px-6 py-4">
          {subtitle && <p className="mb-4 text-sm text-slate-500">{subtitle}</p>}
          <Outlet />
        </main>
      </div>
    </div>
  )
}

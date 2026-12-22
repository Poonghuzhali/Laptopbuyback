import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, Cell, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Clock, FileText, IndianRupee, Laptop, Loader2, Wallet } from 'lucide-react'
import api from '../api'
import { useRefresh } from '../auth'
import { ActionMenu, Avatar, Field, Modal, Pill, PrimaryButton, SelectField } from '../components/ui'
import { CHART_COLORS, DASHBOARD_STATUS, errorText, formatDate, inr, inrCompact } from '../format'

const KPI = [
  { key: 'total_requests', trend: 'total_trend', label: 'Total Buyback Requests', icon: FileText, wrap: 'bg-orange-50 text-[#F25C19]', format: (value) => Number(value).toLocaleString('en-IN') },
  { key: 'pending_approvals', trend: 'pending_trend', label: 'Pending Approvals', icon: Clock, wrap: 'bg-amber-50 text-amber-500', format: (value) => Number(value).toLocaleString('en-IN') },
  { key: 'pending_payments', trend: 'payments_trend', label: 'Pending Payments', icon: Wallet, wrap: 'bg-violet-50 text-violet-500', format: (value) => Number(value).toLocaleString('en-IN') },
  { key: 'purchase_value', trend: 'purchase_trend', label: 'Total Purchase Value', icon: IndianRupee, wrap: 'bg-emerald-50 text-emerald-600', format: inrCompact },
]

function PointLabel({ x, y, value }) {
  return <text x={x} y={y - 12} textAnchor="middle" fill="#9A3412" fontSize="11" fontWeight="600">₹{value}L</text>
}

export default function Dashboard() {
  const { tick, bump } = useRefresh()
  const [period, setPeriod] = useState('6m')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [employees, setEmployees] = useState([])
  const [active, setActive] = useState(null)
  const [mode, setMode] = useState('')
  const [status, setStatus] = useState('new')
  const [employeeId, setEmployeeId] = useState('')
  const [price, setPrice] = useState('')
  const [allActivity, setAllActivity] = useState(null)
  const [saving, setSaving] = useState(false)
  const [assignError, setAssignError] = useState('')

  const load = () => {
    api.get('/api/dashboard/summary/', { params: { period } })
      .then(({ data: payload }) => { setData(payload); setError('') })
      .catch((err) => setError(errorText(err, 'Could not load the dashboard.')))
  }

  useEffect(() => { load() }, [period, tick])

  useEffect(() => {
    api.get('/api/employees/', { params: { page_size: 100 } }).then(({ data: payload }) => setEmployees(payload.results)).catch(() => {})
  }, [tick])

  const open = (row, nextMode) => {
    setActive(row)
    setMode(nextMode)
    setStatus(row.status)
    setPrice(row.final_price || row.quoted_price || '')
    setEmployeeId(row.assigned_employee || '')
    setAssignError('')
  }

  const saveStatus = async () => {
    setSaving(true)
    try {
      await api.patch(`/api/buybacks/${active.id}/`, { status })
      setMode('')
      bump()
    } finally {
      setSaving(false)
    }
  }

  const saveAssign = async () => {
    if (!employeeId) {
      setAssignError('Select an available employee for this request.')
      return
    }
    setSaving(true)
    setAssignError('')
    try {
      await api.patch(`/api/buybacks/${active.id}/`, { assigned_employee: Number(employeeId) })
      setMode('')
      bump()
    } catch (err) {
      setAssignError(errorText(err, 'Could not assign this employee.'))
    } finally {
      setSaving(false)
    }
  }

  const savePrice = async () => {
    setSaving(true)
    try {
      await api.patch(`/api/buybacks/${active.id}/`, { final_price: Number(price) })
      setMode('')
      bump()
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setSaving(true)
    try {
      await api.delete(`/api/buybacks/${active.id}/`)
      setMode('')
      bump()
    } finally {
      setSaving(false)
    }
  }

  if (!data && !error) {
    return <div className="grid h-64 place-items-center text-slate-400"><Loader2 className="animate-spin" /></div>
  }
  if (error) return <div className="rounded-2xl bg-white p-6 text-rose-600">{error}</div>

  const chartData = data.status_distribution.map((row) => ({ ...row, fill: CHART_COLORS[row.key] }))
  const total = data.kpis.total_requests

  return (
    <div className="space-y-4">
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {KPI.map((card) => {
          const Icon = card.icon
          const trend = data.kpis[card.trend]
          const up = trend >= 0
          return (
            <article key={card.key} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-slate-500">{card.label}</p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-ink">{card.format(data.kpis[card.key])}</p>
                  <p className={`mt-2 text-sm font-medium ${up ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {up ? '↑' : '↓'} {Math.abs(trend).toFixed(1)}% from last month
                  </p>
                </div>
                <span className={`grid h-12 w-12 place-items-center rounded-2xl ${card.wrap}`}><Icon size={22} /></span>
              </div>
            </article>
          )
        })}
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <h2 className="font-bold text-ink">Buyback Request Status</h2>
          <div className="mt-2 grid items-center gap-2 md:grid-cols-[220px_1fr]">
            <div className="relative h-[230px]">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={chartData} dataKey="count" nameKey="label" innerRadius={68} outerRadius={90} paddingAngle={2} stroke="none">
                    {chartData.map((row) => <Cell key={row.key} fill={row.fill} />)}
                  </Pie>
                  <Tooltip formatter={(value, _name, item) => [`${value} (${item.payload.percent}%)`, item.payload.label]} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                <div>
                  <div className="text-xl font-extrabold text-ink">{Number(total).toLocaleString('en-IN')}</div>
                  <div className="text-[10px] font-semibold tracking-wide text-slate-400">TOTAL REQUESTS</div>
                </div>
              </div>
            </div>
            <div className="space-y-2.5">
              {chartData.map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: row.fill }} />
                    {row.label}
                  </span>
                  <span className="font-semibold text-ink">{row.count.toLocaleString('en-IN')} ({Number(row.percent).toFixed(1)}%)</span>
                </div>
              ))}
            </div>
          </div>
        </article>

        <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold text-ink">Purchase Value Trend</h2>
            <select value={period} onChange={(event) => setPeriod(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm">
              <option value="6m">Last 6 Months</option>
              <option value="12m">Last 12 Months</option>
              <option value="year">This Year</option>
            </select>
          </div>
          <div className="h-[250px]">
            <ResponsiveContainer>
              <AreaChart data={data.trend} margin={{ top: 28, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="valueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F25C19" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#F25C19" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis ticks={[0, 10, 20, 30, 40, 50, 60]} domain={[0, 64]} tickFormatter={(value) => (value === 0 ? '₹0' : `₹${value}L`)} tick={{ fill: '#94A3B8', fontSize: 12 }} axisLine={false} tickLine={false} width={48} />
                <Tooltip formatter={(value) => [`₹${value}L`, 'Purchase value']} />
                <Area type="monotone" dataKey="value" stroke="#F25C19" strokeWidth={3} fill="url(#valueFill)" dot={{ r: 4, fill: '#F25C19' }}>
                  <LabelList dataKey="value" content={<PointLabel />} />
                </Area>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.9fr)]">
        <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-bold text-ink"><Laptop size={18} className="text-[#F25C19]" /> Recent Buyback Requests</h2>
            <Link to="/buyback" className="text-sm font-semibold text-[#F25C19]">View All →</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  {['Request ID', 'Seller', 'Laptop', 'Status', 'Created Date', 'Act'].map((heading) => <th key={heading} className="pb-3 font-medium">{heading}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.recent_requests.map((row) => (
                  <tr key={row.id} className="border-t border-slate-100">
                    <td className="py-3 font-semibold text-ink">{row.request_id}</td>
                    <td className="py-3">
                      <span className="flex items-center gap-2">
                        <Avatar initials={row.seller_initials} color={row.seller_color} size={32} />
                        {row.seller_name}
                      </span>
                    </td>
                    <td className="py-3">
                      <span className="flex items-center gap-2 text-slate-600"><Laptop size={14} className="text-slate-400" />{row.laptop_model}</span>
                    </td>
                    <td className="py-3"><Pill status={row.status} /></td>
                    <td className="py-3 text-slate-500">{formatDate(row.created_at)}</td>
                    <td className="py-3">
                      <ActionMenu items={[
                        { label: 'View Details', onClick: () => open(row, 'view') },
                        { label: 'Change Status', onClick: () => open(row, 'status') },
                        { label: 'Assign Employee', onClick: () => open(row, 'assign') },
                        { label: 'Delete Request', onClick: () => open(row, 'delete'), danger: true },
                      ]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <h2 className="font-bold text-ink">Latest Activity</h2>
          <div className="relative mt-4 space-y-4 pl-2">
            <span className="absolute bottom-8 left-[18px] top-2 w-px bg-slate-100" />
            {data.activity.map((item) => (
              <div key={item.id} className="relative flex gap-3">
                <span className="z-10 mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-white" style={{ background: item.color }}>
                  <span className="h-2 w-2 rounded-full bg-white" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">{item.title}</p>
                  <p className="text-xs text-slate-500">{item.description}</p>
                  <p className="text-[11px] text-slate-400">{item.actor_name} · {item.time_label}</p>
                </div>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => api.get('/api/activity/', { params: { page_size: 20 } }).then(({ data: payload }) => setAllActivity(payload.results))} className="mt-4 text-sm font-semibold text-[#F25C19]">
            View All Activity →
          </button>
        </article>
      </section>

      {mode === 'view' && active && (
        <Modal title={active.request_id} onClose={() => setMode('')} wide>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <p><span className="text-slate-400">Seller</span><br />{active.seller_name}</p>
            <p><span className="text-slate-400">Laptop</span><br />{active.laptop_brand} {active.laptop_model}</p>
            <p><span className="text-slate-400">Quoted</span><br />{inr(active.quoted_price)}</p>
            <p><span className="text-slate-400">Final</span><br />{active.final_price ? inr(active.final_price) : 'Not set'}</p>
            <p><span className="text-slate-400">Status</span><br /><Pill status={active.status} /></p>
            <p><span className="text-slate-400">Employee</span><br />{active.assigned_name || 'Unassigned'}</p>
          </div>
          <div className="mt-4">
            <Field label="Revise price (₹)">
              <input value={price} onChange={(event) => setPrice(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3" />
            </Field>
            <PrimaryButton className="mt-3" onClick={savePrice} disabled={saving}>Save price</PrimaryButton>
          </div>
        </Modal>
      )}
      {mode === 'status' && (
        <Modal title="Change status" onClose={() => setMode('')}>
          <Field label={active.request_id}>
            <SelectField value={status} onChange={(event) => setStatus(event.target.value)}>
              {Object.entries(DASHBOARD_STATUS).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
            </SelectField>
          </Field>
          <PrimaryButton className="mt-4 w-full" onClick={saveStatus} disabled={saving}>Update status</PrimaryButton>
        </Modal>
      )}
      {mode === 'assign' && (
        <Modal title="Assign employee" onClose={() => setMode('')}>
          <Field label={active.request_id}>
            <SelectField value={employeeId} onChange={(event) => { setAssignError(''); setEmployeeId(event.target.value) }}>
              <option value="">Select an available employee</option>
              {employees.filter((employee) => employee.availability === 'available' || String(employee.id) === String(employeeId)).map((employee) => (
                <option key={employee.id} value={employee.id}>{employee.name} · {employee.employee_code}{employee.availability === 'available' ? '' : ' (currently assigned)'}</option>
              ))}
            </SelectField>
          </Field>
          {assignError && <p className="mt-2 text-sm text-rose-600">{assignError}</p>}
          <PrimaryButton className="mt-4 w-full" onClick={saveAssign} disabled={saving || !employeeId}>Assign available employee</PrimaryButton>
        </Modal>
      )}
      {mode === 'delete' && (
        <Modal title="Delete request" onClose={() => setMode('')}>
          <p className="text-sm text-slate-600">Remove {active.request_id} for {active.seller_name}? Dashboard totals update immediately.</p>
          <button type="button" onClick={remove} disabled={saving} className="mt-4 w-full rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white">Delete request</button>
        </Modal>
      )}
      {allActivity && (
        <Modal title="All activity" onClose={() => setAllActivity(null)} wide>
          <div className="space-y-3">
            {allActivity.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-100 p-3">
                <p className="font-semibold">{item.title}</p>
                <p className="text-sm text-slate-500">{item.description}</p>
                <p className="text-xs text-slate-400">{item.actor_name} · {item.time_label}</p>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}

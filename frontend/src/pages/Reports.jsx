import { useEffect, useState } from 'react'
import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Loader2 } from 'lucide-react'
import api from '../api'
import { useRefresh } from '../auth'
import { CHART_COLORS, errorText, inrCompact } from '../format'

export default function Reports() {
  const { tick } = useRefresh()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api.get('/api/reports/summary/').then(({ data: payload }) => setData(payload)).catch((err) => setError(errorText(err, 'Could not load reports.')))
  }, [tick])
  if (error) return <p className="text-rose-600">{error}</p>
  if (!data) return <div className="grid h-40 place-items-center text-slate-400"><Loader2 className="animate-spin" /></div>
  const slices = data.status_distribution.map((row) => ({ ...row, fill: CHART_COLORS[row.key] }))
  const exportReport = () => {
    const lines = ['Status,Count,Percent', ...data.status_distribution.map((row) => `${row.label},${row.count},${row.percent}`)]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'lappify-report.csv'
    link.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" onClick={exportReport} className="rounded-xl bg-[#F25C19] px-4 py-2 text-sm font-semibold text-white">Download report</button>
      </div>
      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-sm text-slate-500">Buyback requests</p><p className="text-2xl font-bold">{data.kpis.total_requests.toLocaleString('en-IN')}</p></article>
        <article className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-sm text-slate-500">Purchase value</p><p className="text-2xl font-bold">{inrCompact(data.kpis.purchase_value)}</p></article>
        <article className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-sm text-slate-500">Vault value</p><p className="text-2xl font-bold">{inrCompact(data.inventory.value)}</p></article>
      </section>
      <section className="grid gap-4 xl:grid-cols-2">
        <article className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-2 font-bold">Status mix</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={slices} dataKey="count" nameKey="label" innerRadius={50} outerRadius={80}>
                  {slices.map((row) => <Cell key={row.key} fill={row.fill} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-2 font-bold">12 month purchase trend</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={data.trend}>
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={(value) => `${value}L`} />
                <Tooltip />
                <Area type="monotone" dataKey="value" stroke="#F25C19" fill="#F25C1933" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>
      <section className="grid gap-4 xl:grid-cols-2">
        <article className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-bold">Top employees by completed tasks</h2>
          {data.top_employees.map((employee) => (
            <div key={employee.id} className="flex items-center justify-between border-t border-slate-100 py-2 text-sm">
              <span>{employee.name}<span className="ml-2 text-xs text-slate-400">{employee.employee_code}</span></span>
              <span className="font-semibold text-emerald-600">{employee.completed_tasks} completed</span>
            </div>
          ))}
        </article>
        <article className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-bold">Settlements</h2>
          <p className="text-sm">Paid {data.payments.paid} · {inrCompact(data.payments.paid_amount)}</p>
          <p className="text-sm">Pending {data.payments.pending} · {inrCompact(data.payments.pending_amount)}</p>
          <p className="text-sm">Failed {data.payments.failed}</p>
          <p className="mt-3 text-sm text-slate-500">Refurbished assets in vault: {data.inventory.refurbished} of {data.inventory.total}</p>
        </article>
      </section>
    </div>
  )
}

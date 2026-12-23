import { useEffect, useState } from 'react'
import { Mail, Phone, Search, X } from 'lucide-react'
import api from '../api'
import { useRefresh } from '../auth'
import { Avatar, Modal, PageButtons, Pill, SoftBadge } from '../components/ui'
import { errorText, formatDate, formatTime } from '../format'

const KYC = { approved: ['green', 'KYC Approved'], pending: ['orange', 'KYC Pending'], rejected: ['red', 'KYC Rejected'] }
const LATEST = { active: ['amber', 'Active Request'], completed: ['green', 'Completed'], rejected: ['red', 'Rejected'] }

export default function Sellers() {
  const { tick } = useRefresh()
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [payload, setPayload] = useState(null)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)

  const load = () => {
    api.get('/api/sellers/', { params: { search, date_from: dateFrom, date_to: dateTo, page, page_size: 6 } })
      .then(({ data }) => { setPayload(data); setError('') })
      .catch((err) => setError(errorText(err, 'Could not load sellers.')))
  }
  useEffect(() => { load() }, [search, dateFrom, dateTo, page, tick])

  const open = async (row) => {
    const { data } = await api.get(`/api/sellers/${row.id}/`)
    setDetail(data)
  }

  const start = payload ? (page - 1) * 6 + (payload.results.length ? 1 : 0) : 0
  const end = payload ? (page - 1) * 6 + payload.results.length : 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[280px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search by Seller Name, Mobile Number, Email or Request ID" className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-[#F25C19]" />
        </label>
        <label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-500">
          <input type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPage(1) }} />
          <span>to</span>
          <input type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(1) }} />
          {(dateFrom || dateTo) && <button type="button" onClick={() => { setDateFrom(''); setDateTo(''); setPage(1) }} aria-label="Clear dates"><X size={14} /></button>}
          {!dateFrom && !dateTo && <span>Select Date Range</span>}
        </label>
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between text-sm text-slate-500">
          <span>Showing {start} – {end} of {payload?.count || 0} sellers</span>
          {payload && <PageButtons page={page} count={payload.count} pageSize={6} onPage={setPage} />}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wide text-slate-400">
              <tr>{['Seller Name', 'Seller Reference / ID', 'Contact Information', 'Total Buyback Requests', 'Active Request', 'KYC Status', 'Latest Request Status', 'Last Activity', 'Action'].map((heading) => <th key={heading} className="px-2 pb-3 font-medium">{heading}</th>)}</tr>
            </thead>
            <tbody>
              {payload?.results.map((row) => {
                const kyc = KYC[row.kyc_status] || KYC.pending
                const latest = LATEST[row.latest_request_status] || LATEST.active
                return (
                  <tr key={row.id} className="border-t border-slate-100">
                    <td className="px-2 py-3">
                      <span className="flex items-center gap-2 font-semibold">
                        <Avatar initials={row.initials} color={row.avatar_color} size={34} />
                        {row.name}
                      </span>
                    </td>
                    <td className="px-2 py-3 text-slate-500">{row.reference_id}</td>
                    <td className="px-2 py-3 text-slate-600">
                      <span className="flex items-center gap-1"><Phone size={12} /> {row.phone}</span>
                      <span className="flex items-center gap-1 text-xs text-slate-400"><Mail size={12} /> {row.email}</span>
                    </td>
                    <td className="px-2 py-3 text-center font-semibold">{row.total_buyback_requests}</td>
                    <td className="px-2 py-3 text-center font-semibold">{row.active_requests}</td>
                    <td className="px-2 py-3"><SoftBadge tone={kyc[0]}>{kyc[1]}</SoftBadge></td>
                    <td className="px-2 py-3"><SoftBadge tone={latest[0]}>{latest[1]}</SoftBadge></td>
                    <td className="px-2 py-3 text-slate-500"><span className="block">{formatDate(row.last_activity)}</span><span className="text-xs">{formatTime(row.last_activity)}</span></td>
                    <td className="px-2 py-3"><button type="button" onClick={() => open(row)} className="rounded-lg bg-[#F25C19] px-3 py-1.5 text-xs font-semibold text-white">View</button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {detail && (
        <Modal title={detail.name} onClose={() => setDetail(null)} wide>
          <div className="mb-4 flex items-center gap-3">
            <Avatar initials={detail.initials} color={detail.avatar_color} />
            <div>
              <p className="font-semibold">{detail.reference_id}</p>
              <p className="text-sm text-slate-500">{detail.phone} · {detail.email}</p>
              <p className="text-sm text-slate-500">{detail.address}</p>
            </div>
          </div>
          <label className="mb-4 block text-sm">
            KYC status
            <select value={detail.kyc_status} onChange={async (event) => {
              const { data } = await api.patch(`/api/sellers/${detail.id}/`, { kyc_status: event.target.value })
              setDetail({ ...detail, ...data })
              load()
            }} className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3">
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
          <h4 className="mb-2 font-semibold">Related requests</h4>
          <div className="space-y-2">
            {(detail.buybacks || []).length === 0 && <p className="text-sm text-slate-400">No linked buyback rows yet.</p>}
            {(detail.buybacks || []).map((row) => (
              <div key={row.id} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm">
                <span>{row.request_id} · {row.laptop_model}</span>
                <Pill status={row.status} />
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Loader2, Plus, Search } from 'lucide-react'
import api from '../api'
import { useRefresh } from '../auth'
import { Field, Modal, PageButtons, PrimaryButton, SelectField, SoftBadge, TextField } from '../components/ui'
import { errorText, formatDate, inr, inrCompact } from '../format'

const empty = { seller_name: '', request_id: '', amount: '', method: 'NEFT', status: 'pending' }

export default function Payments() {
  const { tick, bump } = useRefresh()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [payload, setPayload] = useState(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(empty)

  const load = () => {
    api.get('/api/payments/', { params: { search, status, page, page_size: 8 } })
      .then(({ data }) => { setPayload(data); setError('') })
      .catch((err) => setError(errorText(err, 'Could not load payments.')))
  }
  useEffect(() => { load() }, [search, status, page, tick])

  const markPaid = async (row) => {
    await api.patch(`/api/payments/${row.id}/`, { status: 'paid' })
    bump(); load()
  }

  const summary = payload?.summary
  return (
    <div className="space-y-4">
      {summary && (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Card label="Pending payments" value={summary.pending} note={inrCompact(summary.pending_amount)} />
          <Card label="Paid out" value={summary.paid} note={inrCompact(summary.paid_amount)} />
          <Card label="Failed transfers" value={summary.failed} note="Needs a retry" />
          <Card label="Pending value" value={inrCompact(summary.pending_amount)} note="Still to settle" />
        </section>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[240px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search payment, seller or request" className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-[#F25C19]" />
        </label>
        <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
          <option value="failed">Failed</option>
        </select>
        <button type="button" onClick={() => setOpen(true)} className="inline-flex h-11 items-center gap-1 rounded-xl bg-[#F25C19] px-4 text-sm font-semibold text-white"><Plus size={16} /> Record payment</button>
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        {!payload && <div className="grid h-40 place-items-center text-slate-400"><Loader2 className="animate-spin" /></div>}
        {payload && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-slate-400">
                  <tr>{['Payment ID', 'Seller', 'Request', 'Amount', 'Method', 'Status', 'Date', 'Action'].map((heading) => <th key={heading} className="pb-3 pr-3 font-medium">{heading}</th>)}</tr>
                </thead>
                <tbody>
                  {payload.results.map((row) => (
                    <tr key={row.id} className="border-t border-slate-100">
                      <td className="py-3 pr-3 font-semibold">{row.payment_code}</td>
                      <td className="py-3 pr-3">{row.seller_name}</td>
                      <td className="py-3 pr-3 text-slate-500">{row.request_id}</td>
                      <td className="py-3 pr-3 font-semibold">{inr(row.amount)}</td>
                      <td className="py-3 pr-3">{row.method}</td>
                      <td className="py-3 pr-3"><SoftBadge tone={row.status === 'paid' ? 'green' : row.status === 'failed' ? 'red' : 'amber'}>{row.status}</SoftBadge></td>
                      <td className="py-3 pr-3 text-slate-500">{formatDate(row.created_at)}</td>
                      <td className="py-3">
                        {row.status !== 'paid' && <button type="button" onClick={() => markPaid(row)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Mark paid</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex justify-end">
              <PageButtons page={page} count={payload.count} pageSize={8} onPage={setPage} />
            </div>
          </>
        )}
      </section>
      {open && (
        <Modal title="Record payment" onClose={() => setOpen(false)}>
          <div className="space-y-3">
            <Field label="Seller"><TextField value={form.seller_name} onChange={(event) => setForm({ ...form, seller_name: event.target.value })} /></Field>
            <Field label="Request ID"><TextField value={form.request_id} onChange={(event) => setForm({ ...form, request_id: event.target.value })} /></Field>
            <Field label="Amount"><TextField value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></Field>
            <Field label="Method">
              <SelectField value={form.method} onChange={(event) => setForm({ ...form, method: event.target.value })}>
                <option>NEFT</option><option>UPI</option><option>IMPS</option>
              </SelectField>
            </Field>
            <PrimaryButton className="w-full" onClick={async () => {
              await api.post('/api/payments/', { ...form, amount: Number(form.amount || 0) })
              setOpen(false); setForm(empty); bump(); load()
            }}>Save payment</PrimaryButton>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Card({ label, value, note }) {
  return (
    <article className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      <p className="text-xs text-slate-400">{note}</p>
    </article>
  )
}

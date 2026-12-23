import { useEffect, useState } from 'react'
import { Box, Download, Loader2, Plus, Printer, Search, ShieldCheck } from 'lucide-react'
import api, { downloadCsv } from '../api'
import { useRefresh } from '../auth'
import { Field, Modal, PageButtons, PrimaryButton, TextField } from '../components/ui'
import { errorText, formatDate, formatTime, inr, inrCompact } from '../format'

const STATUS_LABEL = {
  purchased_received: 'Purchased / Received',
  in_qc: 'In QC',
  refurbished: 'Refurbished',
  ready_for_dispatch: 'Ready for Dispatch',
}

const empty = { brand: '', model: '', specs: '', price: '', seller_name: '', seller_phone: '', seller_ref: '' }

export default function Inventory() {
  const { tick } = useRefresh()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [payload, setPayload] = useState(null)
  const [selected, setSelected] = useState(null)
  const [tab, setTab] = useState('specs')
  const [error, setError] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState(empty)
  const [printOpen, setPrintOpen] = useState(false)

  const load = () => {
    api.get('/api/inventory/', { params: { search, status, page, page_size: 5 } })
      .then(({ data }) => {
        setPayload(data)
        setError('')
        setSelected((current) => data.results.find((row) => row.id === current?.id) || data.results[0] || null)
      })
      .catch((err) => setError(errorText(err, 'Could not load inventory.')))
  }
  useEffect(() => { load() }, [search, status, page, tick])

  const summary = payload?.summary
  const start = payload ? (page - 1) * 5 + (payload.results.length ? 1 : 0) : 0
  const end = payload ? (page - 1) * 5 + payload.results.length : 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[260px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search Asset ID, Model, Specs..." className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-[#F25C19]" />
        </label>
        <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <option value="all">All Status</option>
          {Object.entries(STATUS_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}
      {summary && (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Stat icon={<Box size={18} />} tint="bg-orange-50 text-[#F25C19]" kicker="Total acquired assets" value={`${summary.total_units} Units`} note="Active catalog across all regional hubs" badge={`+${summary.units_this_week} units this wk`} />
          <Stat icon={<Box size={18} />} tint="bg-sky-50 text-sky-600" kicker="Purchased / Received" value={`${summary.purchased_received} Assets`} note="Pending secondary warehouse QC audit" badge="Dock Intake" />
          <Stat icon={<ShieldCheck size={18} />} tint="bg-emerald-50 text-emerald-600" kicker="Refurbished & Passed" value={`${summary.refurbished} Assets`} note="Certified & prepared for retail redistribution" badge="Grade A / A+" />
          <Stat icon={<span className="font-bold">₹</span>} tint="bg-violet-50 text-violet-600" kicker="Total vault value" value={inrCompact(summary.vault_value)} note="Current acquisition value locked" badge={`Yield ${Number(summary.yield_percent).toFixed(1)}%`} />
        </section>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.8fr)]">
        <div>
          <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold">Inventory Ledger</h2>
                <p className="text-xs text-slate-400">Live custody records of acquired customer laptops</p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => downloadCsv('/api/inventory/export/', 'lappify-inventory.csv')} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold"><Download size={14} /> Export CSV</button>
                <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-1 rounded-lg bg-[#F25C19] px-3 py-2 text-sm font-semibold text-white"><Plus size={14} /> Manual Inward</button>
              </div>
            </div>
            {!payload && <div className="grid h-40 place-items-center text-slate-400"><Loader2 className="animate-spin" /></div>}
            {payload && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-[11px] uppercase tracking-wide text-slate-400">
                    <tr>{['Asset ID', 'Device & Model', 'Key Specs', 'Date', 'Seller Ref', 'Price'].map((heading) => <th key={heading} className="pb-3 pr-3 font-medium">{heading}</th>)}</tr>
                  </thead>
                  <tbody>
                    {payload.results.map((row) => (
                      <tr key={row.id} onClick={() => { setSelected(row); setTab('specs') }} className={`cursor-pointer border-t border-slate-100 ${selected?.id === row.id ? 'bg-orange-50/60' : ''}`}>
                        <td className={`py-3 pr-3 font-semibold ${selected?.id === row.id ? 'text-[#F25C19]' : ''}`}>{row.asset_id}</td>
                        <td className="py-3 pr-3">
                          <span className="flex items-center gap-2">
                            <span className="grid h-7 min-w-7 place-items-center rounded-md bg-slate-100 px-1 text-[10px] font-bold">{row.brand_short}</span>
                            <span><span className="block font-medium">{row.brand}</span><span className="text-xs text-slate-400">{row.model}</span></span>
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-slate-500">{row.specs}</td>
                        <td className="py-3 pr-3 text-slate-500">{formatDate(row.intake_at)}</td>
                        <td className="py-3 pr-3"><span className="block">{row.seller_name}</span><span className="text-xs text-slate-400">{row.seller_ref}</span></td>
                        <td className="py-3 font-semibold">{inr(row.price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {payload && (
              <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
                <span>Showing {start} to {end} of {payload.count} assets</span>
                <PageButtons page={page} count={payload.count} pageSize={5} onPage={setPage} />
              </div>
            )}
          </section>
          <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-[#0F172A] px-5 py-4 text-white">
            <div>
              <p className="font-semibold">Automated Barcode & Warehouse Dispatch Ready</p>
              <p className="text-sm text-slate-300">All received units are tagged with encrypted Vetri Buyback asset tokens upon digital verification acceptance.</p>
            </div>
            <button type="button" onClick={() => setPrintOpen(true)} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#F25C19] px-4 py-2.5 text-sm font-semibold"><Printer size={16} /> Print Barcodes</button>
          </div>
        </div>
        {selected && <AssetPanel item={selected} tab={tab} setTab={setTab} />}
      </div>

      {createOpen && (
        <Modal title="Manual inward" onClose={() => setCreateOpen(false)}>
          <div className="space-y-3">
            {[['brand', 'Brand'], ['model', 'Model'], ['specs', 'Key specs'], ['price', 'Price'], ['seller_name', 'Seller'], ['seller_phone', 'Phone'], ['seller_ref', 'Seller ref']].map(([key, label]) => (
              <Field key={key} label={label}><TextField value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></Field>
            ))}
            <PrimaryButton className="w-full" onClick={async () => {
              await api.post('/api/inventory/', { ...form, price: Number(form.price || 0), brand_short: form.brand.slice(0, 4).toUpperCase() })
              setCreateOpen(false); setForm(empty); setPage(1); load()
            }}>Add asset</PrimaryButton>
          </div>
        </Modal>
      )}
      {printOpen && payload && (
        <Modal title="Print barcodes" onClose={() => setPrintOpen(false)} wide>
          <div className="print-sheet grid gap-4 sm:grid-cols-2">
            {payload.results.map((row) => (
              <div key={row.id} className="rounded-xl border border-slate-200 p-4">
                <Barcode value={row.asset_id} />
                <p className="mt-2 text-center text-sm font-bold">{row.asset_id}</p>
                <p className="text-center text-xs text-slate-500">{row.brand} {row.model}</p>
              </div>
            ))}
          </div>
          <PrimaryButton className="mt-4" onClick={() => window.print()}>Print</PrimaryButton>
        </Modal>
      )}
    </div>
  )
}

function Stat({ icon, tint, kicker, value, note, badge }) {
  return (
    <article className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between">
        <span className={`grid h-10 w-10 place-items-center rounded-xl ${tint}`}>{icon}</span>
        <span className="rounded-full bg-slate-50 px-2 py-1 text-[11px] font-semibold text-emerald-600">{badge}</span>
      </div>
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{kicker}</p>
      <p className="text-2xl font-bold text-ink">{value}</p>
      <p className="text-xs text-slate-400">{note}</p>
    </article>
  )
}

function AssetPanel({ item, tab, setTab }) {
  const tabs = [['specs', 'Specs & Details'], ['inspection', 'Inspection & QC'], ['payment', 'Payment & KYC'], ['timeline', 'Timeline']]
  return (
    <aside className="rounded-2xl border border-slate-100 bg-white shadow-sm">
      <div className="rounded-t-2xl bg-[#0F172A] px-4 py-4 text-white">
        <div className="flex items-center justify-between text-xs text-slate-300">
          <span>ACTIVE ASSET {item.asset_id}</span>
          <span className="rounded-full bg-white/10 px-2 py-1">{STATUS_LABEL[item.status] || item.status}</span>
        </div>
        <h3 className="mt-1 text-lg font-bold">{item.model}</h3>
        <p className="text-xs text-slate-300">Acquired from Buyback Ref {item.buyback_ref}</p>
      </div>
      <div className="flex gap-1 overflow-auto border-b border-slate-100 px-3 pt-2 text-xs font-semibold">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" onClick={() => setTab(key)} className={`whitespace-nowrap border-b-2 px-2 py-2 ${tab === key ? 'border-[#F25C19] text-[#F25C19]' : 'border-transparent text-slate-400'}`}>{label}</button>
        ))}
      </div>
      <div className="space-y-4 p-4 text-sm">
        {tab === 'specs' && (
          <>
            <Block title="1. Asset information" extra="In Warehouse Vault">
              <Pair label="Asset ID" value={item.asset_id} />
              <Pair label="Intake date & time" value={`${formatDate(item.intake_at)}, ${formatTime(item.intake_at)}`} />
              <Pair label="Current custody" value={item.custody} />
              <Pair label="Assigned rack" value={item.rack} />
            </Block>
            <Block title="2. Technical hardware specifications">
              <Pair label="Brand / OEM" value={item.brand} />
              <Pair label="Exact model" value={item.model} />
              <Pair label="Processor" value={item.processor} />
              <Pair label="Unified RAM" value={item.ram} />
              <Pair label="Primary storage" value={item.storage} />
              <Pair label="GPU / Graphics" value={item.gpu} />
              <Pair label="Chassis color" value={item.color} />
              <Pair label="Battery health & cycles" value={item.battery_health} />
            </Block>
            <Block title="3. Purchase & financial settlement">
              <Pair label="Seller name" value={`${item.seller_name}${item.seller_phone ? ` (${item.seller_phone})` : ''}`} />
            </Block>
          </>
        )}
        {tab === 'inspection' && (
          <div className="space-y-2">
            {Object.entries(item.inspection || {}).map(([key, value]) => (
              <div key={key} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                <span className="capitalize text-slate-500">{key}</span><span className="font-semibold">{value}</span>
              </div>
            ))}
          </div>
        )}
        {tab === 'payment' && (
          <div className="space-y-2">
            {Object.entries(item.payment_info || {}).map(([key, value]) => (
              <Pair key={key} label={key} value={key === 'amount' ? inr(value) : value} />
            ))}
          </div>
        )}
        {tab === 'timeline' && (
          <div className="space-y-3">
            {(item.timeline || []).map((event, index) => (
              <div key={index} className="border-l-2 border-orange-200 pl-3">
                <p className="font-semibold">{event.label}</p>
                <p className="text-xs text-slate-400">{event.at}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}

function Block({ title, extra, children }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h4 className="font-semibold">{title}</h4>
        {extra && <span className="text-xs font-semibold text-emerald-600">{extra}</span>}
      </div>
      <div className="grid grid-cols-2 gap-2">{children}</div>
    </section>
  )
}

function Pair({ label, value }) {
  return <p className="text-slate-400">{label}<br /><span className="font-medium text-ink">{value || '—'}</span></p>
}

function Barcode({ value }) {
  const bars = Array.from(value).flatMap((char, index) => {
    const code = char.charCodeAt(0)
    return [code % 3 + 1, (code + index) % 2 === 0 ? 2 : 1]
  })
  return (
    <div className="flex h-16 items-end justify-center gap-px bg-white">
      {bars.map((width, index) => <span key={index} className="bg-slate-900" style={{ width, height: index % 4 === 0 ? '80%' : '100%' }} />)}
    </div>
  )
}

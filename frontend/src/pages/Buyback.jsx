import { useEffect, useState } from 'react'
import { ArrowRight, Calendar, Check, Download, Eye, Loader2, Plus, Search, UserRound, X } from 'lucide-react'
import api from '../api'
import { useRefresh } from '../auth'
import { Avatar, Field, Modal, PageButtons, Pill, PrimaryButton, SelectField, SoftBadge, TextField } from '../components/ui'
import { WORKFLOW_STATUS, errorText, formatDate, formatTime, inr } from '../format'

const TABS = [
  ['all', 'Overview'],
  ['admin_review', 'Admin Review'],
  ['employee_assigned', 'Employee Assigned'],
  ['verification', 'Verification'],
  ['price_revision', 'Price Revision'],
  ['acceptance', 'Acceptance'],
  ['completed', 'Completed'],
]

const SUBTITLES = {
  all: 'View and manage all laptop buyback requests.',
  admin_review: 'Review and approve buyback requests before assigning to employees.',
  employee_assigned: 'Buyback requests approved and assigned to employees.',
  verification: 'Review physical verification results from employees.',
  price_revision: 'Review quotes that need a revised offer.',
  acceptance: 'Track seller responses to the final price offer.',
  completed: 'Buyback requests that have been closed.',
}

const ASSIGN_STATUS = {
  scheduled: ['green', 'Scheduled'],
  in_progress: ['blue', 'In Progress'],
  pending: ['amber', 'Pending'],
  on_field: ['orange', 'On Field'],
}

const RESPONSE = {
  pending: ['amber', 'Pending'],
  accepted: ['green', 'Accepted'],
  rejected: ['red', 'Rejected'],
}

const PREFERRED = {
  admin_review: 'REQ-1002',
  employee_assigned: 'REQ-1004',
  verification: 'REQ-1004',
  acceptance: 'REQ-1008',
}

const emptyForm = { seller_name: '', seller_phone: '', laptop_model: '', specs: '', quoted_price: '', status: 'new' }
const STAGE_TABS = ['employee_assigned', 'verification', 'acceptance']
const SPEC_ORDER = ['Processor', 'RAM', 'Storage', 'Graphics', 'Display', 'Battery']

function specEntries(specs) {
  const data = specs || {}
  const keys = [
    ...SPEC_ORDER.filter((key) => Object.prototype.hasOwnProperty.call(data, key)),
    ...Object.keys(data).filter((key) => !SPEC_ORDER.includes(key)),
  ]
  return keys.map((key) => [key, data[key]])
}

function shownLead(row, tab) {
  if (tab === 'verification' && row.verification_lead_id) return row.verification_lead_id
  if (tab === 'acceptance' && row.acceptance_lead_id) return row.acceptance_lead_id
  return row.lead_id
}

function shownModel(row, tab) {
  if (tab === 'verification' && row.verification_model) return row.verification_model
  if (row.display_model) return row.display_model
  return row.laptop_model
}

function specsMatch(row) {
  const claimed = row.claimed_specs || {}
  const actual = row.verified_specs || {}
  const keys = Object.keys(claimed)
  return keys.length > 0 && keys.every((key) => claimed[key] === actual[key])
}

export default function Buyback() {
  const { tick, bump } = useRefresh()
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [payload, setPayload] = useState(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [panel, setPanel] = useState(true)
  const [employees, setEmployees] = useState([])
  const [assignOpen, setAssignOpen] = useState(false)
  const [assignError, setAssignError] = useState('')
  const [assignForm, setAssignForm] = useState({ employeeId: '', task_id: '', verification_location: '', scheduled_at: '', assignment_status: 'scheduled' })
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [priceOpen, setPriceOpen] = useState(false)
  const [price, setPrice] = useState('')
  const [detail, setDetail] = useState(null)
  const [busy, setBusy] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [draftSpecs, setDraftSpecs] = useState({})

  const load = () => {
    api.get('/api/buybacks/', { params: { tab, search, status, date_from: dateFrom, date_to: dateTo, page, page_size: pageSize } })
      .then(({ data }) => {
        setPayload(data)
        setError('')
        if (STAGE_TABS.includes(tab) || tab === 'admin_review') {
          setSelected((current) => {
            const still = data.results.find((row) => row.id === current?.id)
            if (still) return still
            return data.results.find((row) => row.request_id === PREFERRED[tab]) || data.results[0] || null
          })
          setPanel(true)
        }
      })
      .catch((err) => setError(errorText(err, 'Could not load buyback requests.')))
  }

  useEffect(() => { load() }, [tab, search, status, dateFrom, dateTo, page, pageSize, tick])
  useEffect(() => {
    if (tab !== 'admin_review') return undefined
    const timer = setInterval(load, 20000)
    return () => clearInterval(timer)
  }, [tab, search, status, dateFrom, dateTo, page, pageSize])
  const refreshEmployees = () => {
    api.get('/api/employees/', { params: { page_size: 100 } }).then(({ data }) => setEmployees(data.results)).catch(() => {})
  }

  useEffect(() => { refreshEmployees() }, [])

  const clearFilters = () => {
    setSearch(''); setStatus('all'); setDateFrom(''); setDateTo(''); setPage(1)
  }

  const act = async (id, body) => {
    setBusy(true)
    try {
      await api.patch(`/api/buybacks/${id}/`, body)
      bump()
      load()
    } finally {
      setBusy(false)
    }
  }

  const openAssign = (row) => {
    setSelected(row)
    setAssignForm({
      employeeId: row.assigned_employee || '',
      task_id: row.task_id || '',
      verification_location: row.verification_location || '',
      scheduled_at: row.scheduled_at ? row.scheduled_at.slice(0, 16) : '',
      assignment_status: row.assignment_status || 'scheduled',
    })
    setAssignError('')
    refreshEmployees()
    setAssignOpen(true)
  }

  const saveAssign = async () => {
    if (!assignForm.employeeId) {
      setAssignError('Select an available employee for this request.')
      return
    }
    const body = {
      task_id: assignForm.task_id,
      verification_location: assignForm.verification_location,
      assignment_status: assignForm.assignment_status,
      scheduled_at: assignForm.scheduled_at || null,
      show_assignment: true,
      assigned_employee: Number(assignForm.employeeId),
    }
    try {
      await act(selected.id, body)
      setAssignOpen(false)
      refreshEmployees()
    } catch (err) {
      setAssignError(errorText(err, 'Could not assign this employee.'))
    }
  }

  const downloadReport = (row) => {
    const claimed = row.claimed_specs || {}
    const actual = row.verified_specs || {}
    const lines = [
      'Vetri Buyback verification report',
      `${row.request_id}  |  Lead ${shownLead(row, 'verification')}`,
      `${row.laptop_brand} ${row.laptop_model}`,
      `Inspector: ${row.verified_by || row.assigned_name || '—'} (${row.verification_location || '—'})`,
      `Scheduled: ${formatDate(row.scheduled_at)} ${formatTime(row.scheduled_at)}`,
      '',
      'Item | Claimed | Verified',
      ...Object.keys(claimed).map((key) => `${key} | ${claimed[key]} | ${actual[key] || '—'}`),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${row.request_id}-verification.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  const start = payload ? (payload.page - 1) * payload.page_size + (payload.results.length ? 1 : 0) : 0
  const end = payload ? (payload.page - 1) * payload.page_size + payload.results.length : 0
  const stage = STAGE_TABS.includes(tab)

  return (
    <div className="space-y-4">
      <p className="-mt-2 text-sm text-slate-500">{SUBTITLES[tab]}</p>
      <div className="flex flex-wrap items-center gap-2">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" onClick={() => { setTab(key); setPage(1); setStatus('all') }} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === key ? 'bg-[#F25C19] text-white' : 'text-slate-500 hover:bg-white'}`}>
            {label}
            {key === 'admin_review' && payload ? <span className="ml-2 rounded-full bg-white/20 px-1.5 text-xs">{payload.admin_review_count}</span> : null}
          </button>
        ))}
      </div>

      {tab !== 'verification' && tab !== 'acceptance' && (
        <FilterBar search={search} setSearch={setSearch} status={status} setStatus={setStatus} dateFrom={dateFrom} dateTo={dateTo} setDateFrom={setDateFrom} setDateTo={setDateTo} setPage={setPage} onClear={clearFilters} tab={tab} onCreate={() => setCreateOpen(true)} />
      )}

      {error && <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-600">{error}</div>}
      {!payload && !error && <div className="grid h-40 place-items-center text-slate-400"><Loader2 className="animate-spin" /></div>}

      {payload && tab === 'admin_review' && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]">
          <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold">Requests for Admin Review <span className="ml-1 rounded-full bg-orange-50 px-2 py-0.5 text-xs text-[#F25C19]">{payload.admin_review_count}</span></h2>
              <span className="flex items-center gap-1 text-xs text-slate-400"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Real-time buyback feed</span>
            </div>
            <div className="space-y-2">
              {payload.results.map((row) => (
                <button key={row.id} type="button" onClick={() => { setSelected(row); setPanel(true) }} className={`grid w-full grid-cols-[88px_1fr_auto_auto] items-center gap-3 rounded-xl border px-3 py-3 text-left ${selected?.id === row.id ? 'border-orange-200 bg-orange-50/70' : 'border-transparent hover:bg-slate-50'}`}>
                  <span>
                    <span className="block text-sm font-bold text-ink">{row.request_id}</span>
                    <span className="text-[11px] text-slate-400">{row.lead_id}</span>
                  </span>
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar initials={row.seller_initials} color={row.seller_color} size={34} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{row.seller_name}</span>
                      <span className="block truncate text-xs text-slate-500">{row.laptop_brand} {row.laptop_model}</span>
                      <span className="block truncate text-[11px] text-slate-400">{row.spec_chips}</span>
                    </span>
                  </span>
                  <span className="text-sm font-bold text-emerald-600">{inr(row.quoted_price)}</span>
                  <span className="flex items-center gap-2">
                    <SoftBadge tone={row.kyc_status === 'verified' ? 'green' : 'orange'}>{row.kyc_status === 'verified' ? 'Verified' : 'Pending'}</SoftBadge>
                    <Pill status="pending_review" map="workflow" />
                    <Eye size={16} className="text-slate-400" />
                  </span>
                </button>
              ))}
            </div>
          </section>
          {panel && selected && <ReviewPanel row={selected} busy={busy} onClose={() => setPanel(false)} onApprove={() => act(selected.id, { workflow_status: 'employee_assigned', status: 'verification_pending', show_assignment: true, assignment_status: 'scheduled' })} onReject={() => act(selected.id, { workflow_status: 'rejected' })} onAssign={() => openAssign(selected)} onPrice={() => { setPrice(selected.final_price || selected.quoted_price); setPriceOpen(true) }} />}
        </div>
      )}

      {payload && tab === 'employee_assigned' && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.45fr)_340px]">
          <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <h2 className="mb-3 font-bold">Requests Assigned to Employees ({payload.assignment_count})</h2>
            <StageTable
              rows={payload.results}
              selectedId={selected?.id}
              onSelect={(row) => { setSelected(row); setPanel(true) }}
              columns={['Request / Lead ID', 'Seller Name', 'Laptop Model', 'Task / Pickup ID', 'Assigned Employee', 'Verification Location', 'Assigned Status', 'Action']}
              render={(row) => (
                <>
                  <td className="px-2 py-3"><span className="block font-semibold">{row.request_id}</span><span className="text-xs text-slate-400">{shownLead(row, 'employee_assigned')}</span></td>
                  <td className="px-2 py-3">{row.seller_name}</td>
                  <td className="px-2 py-3">{shownModel(row, 'employee_assigned')}</td>
                  <td className="px-2 py-3 text-slate-500">{row.task_id || '—'}</td>
                  <td className="px-2 py-3">{row.assigned_name || '—'}</td>
                  <td className="px-2 py-3">{row.verification_location || '—'}</td>
                  <td className="px-2 py-3">{row.assignment_status ? <SoftBadge tone={ASSIGN_STATUS[row.assignment_status]?.[0] || 'slate'}>{ASSIGN_STATUS[row.assignment_status]?.[1] || row.assignment_status}</SoftBadge> : '—'}</td>
                </>
              )}
            />
            <Footer start={start} end={end} total={payload.count} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1) }} />
          </section>
          {panel && selected && (
            <aside className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <PanelHead title="Assignment Detail" meta={`${selected.request_id} | Lead ID ${selected.lead_id}`} onClose={() => setPanel(false)} />
              <DetailBlock title="Seller reference">
                <Pair label="Name" value={selected.seller_name} />
                <Pair label="Phone" value={selected.seller_phone || '—'} />
              </DetailBlock>
              <DetailBlock title="Laptop information">
                <Pair label="Model" value={selected.laptop_model} />
                <Pair label="RAM / Storage" value={selected.ram_storage || selected.specs || '—'} />
              </DetailBlock>
              <DetailBlock title="Assigned employee">
                <Pair label="Assigned employee" value={selected.assigned_name || '—'} />
                <Pair label="Task ID" value={selected.task_id || '—'} />
                <Pair label="Verification location" value={selected.verification_location || '—'} />
                <Pair label="Scheduled date / time" value={selected.scheduled_at ? `${formatDate(selected.scheduled_at)}, ${formatTime(selected.scheduled_at)}` : '—'} />
                <div className="flex items-center justify-between gap-3 py-1">
                  <span className="text-slate-400">Assignment status</span>
                  <select value={selected.assignment_status || ''} onChange={(event) => act(selected.id, { assignment_status: event.target.value })} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs">
                    {Object.entries(ASSIGN_STATUS).map(([key, item]) => <option key={key} value={key}>{item[1]}</option>)}
                  </select>
                </div>
              </DetailBlock>
              <button type="button" onClick={() => openAssign(selected)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#F25C19] py-2.5 text-sm font-semibold text-white"><UserRound size={16} /> Assign Employee</button>
            </aside>
          )}
        </div>
      )}

      {payload && tab === 'verification' && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_360px]">
          <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <FilterBar compact search={search} setSearch={setSearch} dateFrom={dateFrom} dateTo={dateTo} setDateFrom={setDateFrom} setDateTo={setDateTo} setPage={setPage} onClear={clearFilters} tab={tab} />
            <StageTable
              rows={payload.results}
              selectedId={selected?.id}
              onSelect={(row) => { setSelected(row); setPanel(true) }}
              columns={['Request / Lead ID', 'Laptop Model', 'Assigned Employee', 'Verification Location', 'Scheduled Date / Time']}
              hideAction
              render={(row) => (
                <>
                  <td className="px-2 py-3"><span className="block font-semibold">{row.request_id}</span><span className="text-xs text-slate-400">{shownLead(row, 'verification')}</span></td>
                  <td className="px-2 py-3">{shownModel(row, 'verification')}</td>
                  <td className="px-2 py-3">{row.assigned_name || '—'}</td>
                  <td className="px-2 py-3">{row.verification_location || '—'}</td>
                  <td className="px-2 py-3 text-slate-500"><span className="block">{formatDate(row.scheduled_at)}</span><span className="text-xs">{formatTime(row.scheduled_at)}</span></td>
                </>
              )}
            />
            <Footer start={start} end={end} total={payload.count} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1) }} />
          </section>
          {panel && selected && (
            <aside className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-bold">Verification Detail</h2>
                  <p className="text-xs text-slate-400">Detailed inspection comparison & evidence</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-[#F25C19]">{selected.request_id}</p>
                  <p className="text-[11px] text-slate-400">Lead ID: {shownLead(selected, 'verification')}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2">
                <span className="text-sm font-semibold">{selected.laptop_brand} {selected.laptop_model}</span>
                <SoftBadge tone={specsMatch(selected) ? 'green' : 'amber'}>{specsMatch(selected) ? 'Verified' : 'Review'}</SoftBadge>
              </div>
              <p className="mt-1 text-xs text-slate-400">Inspector: {selected.verified_by || selected.assigned_name} ({selected.verification_location})</p>
              <div className="mt-4 flex items-center justify-between">
                <h3 className="text-sm font-bold">Inspection Checklist</h3>
                {specsMatch(selected) && <span className="text-xs font-semibold text-emerald-600">All Match</span>}
              </div>
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-100 text-xs">
                <div className="grid grid-cols-[1fr_70px_1fr] bg-slate-50 px-3 py-2 font-semibold uppercase tracking-wide text-slate-400">
                  <span>Laptop declared</span><span>Claimed specs</span><span>Actual verified</span>
                </div>
                {specEntries(selected.claimed_specs).map(([key, claimed]) => {
                  const actual = (selected.verified_specs || {})[key]
                  const ok = claimed === actual
                  return (
                    <div key={key} className="grid grid-cols-[1fr_70px_1fr] items-center border-t border-slate-100 px-3 py-2">
                      <span className="text-slate-500">{key}</span>
                      <span>{claimed}</span>
                      <span className={`font-semibold ${ok ? 'text-emerald-600' : 'text-rose-500'}`}>{actual || '—'} {ok ? '✓' : ''}</span>
                    </div>
                  )
                })}
              </div>
              <div className="mt-4 flex items-center justify-between text-sm font-semibold">
                <span>Photos / Evidence</span>
                <span className="text-xs font-medium text-slate-400">{(selected.photo_labels || []).length || selected.inspection_photo_count} uploaded photos</span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {(selected.photo_labels?.length ? selected.photo_labels : ['Front Display', 'Top Lid', 'Keyboard', 'Bottom Panel']).map((label) => (
                  <div key={label} className="grid h-14 place-items-center rounded-lg bg-slate-100 px-1 text-center text-[10px] text-slate-500">{label}</div>
                ))}
              </div>
              <button type="button" onClick={() => { setDraftSpecs({ ...(selected.verified_specs || {}) }); setReportOpen(true) }} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#F25C19] py-2.5 text-sm font-semibold text-white">View Full Report</button>
              <button type="button" onClick={() => downloadReport(selected)} className="mt-2 flex w-full items-center justify-center gap-2 py-2 text-sm text-slate-500"><Download size={14} /> Download Report</button>
            </aside>
          )}
        </div>
      )}

      {payload && tab === 'acceptance' && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_320px]">
          <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h2 className="font-bold">Requests Awaiting Acceptance <span className="ml-1 rounded-full bg-orange-50 px-2 text-xs text-[#F25C19]">{payload.acceptance_count}</span></h2>
              <label className="relative min-w-[180px] flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search by Request ID, Lead, or Seller" className="h-9 w-full rounded-lg border border-slate-200 pl-8 pr-3 text-sm outline-none focus:border-[#F25C19]" />
              </label>
              <label className="flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-2 text-xs text-slate-500">
                <Calendar size={13} />
                <input type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPage(1) }} />
                <input type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(1) }} />
              </label>
            </div>
            <StageTable
              rows={payload.results}
              selectedId={selected?.id}
              onSelect={(row) => { setSelected(row); setPanel(true) }}
              columns={['Request / Lead ID', 'Seller Name', 'Laptop Model', 'Final Price', 'Shared Date', 'Seller Response', 'Response Date', 'Action']}
              render={(row) => (
                <>
                  <td className="px-2 py-3"><span className="block font-semibold">{row.request_id}</span><span className="text-xs text-slate-400">{shownLead(row, 'acceptance')}</span></td>
                  <td className="px-2 py-3">{row.seller_name}</td>
                  <td className="px-2 py-3">{shownModel(row, 'acceptance')}</td>
                  <td className="px-2 py-3 font-semibold">{inr(row.offer_price || row.final_price || row.quoted_price)}</td>
                  <td className="px-2 py-3 text-slate-500"><span className="block">{formatDate(row.shared_at)}</span><span className="text-xs">{formatTime(row.shared_at)}</span></td>
                  <td className="px-2 py-3">{row.seller_response ? <SoftBadge tone={RESPONSE[row.seller_response]?.[0] || 'slate'}>{RESPONSE[row.seller_response]?.[1]}</SoftBadge> : '—'}</td>
                  <td className="px-2 py-3 text-slate-500">{row.responded_at ? <><span className="block">{formatDate(row.responded_at)}</span><span className="text-xs">{formatTime(row.responded_at)}</span></> : '—'}</td>
                </>
              )}
              action={(row) => selected?.id === row.id ? <ArrowRight size={16} className="text-[#F25C19]" /> : <Eye size={15} className="text-slate-400" />}
            />
            <Footer start={start} end={end} total={payload.count} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1) }} />
          </section>
          {panel && selected && (
            <aside className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="font-bold">Acceptance Detail</h2>
                  {selected.seller_response && <SoftBadge tone={RESPONSE[selected.seller_response]?.[0] || 'slate'}>{RESPONSE[selected.seller_response]?.[1]}</SoftBadge>}
                </div>
                <button type="button" onClick={() => setPanel(false)} className="text-slate-400" aria-label="Close"><X size={16} /></button>
              </div>
              <p className="text-xs text-slate-400">{selected.request_id} • Lead ID: {shownLead(selected, 'acceptance')}</p>
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex items-center justify-between"><span className="text-slate-500">Estimated value</span><span className="font-semibold">{inr(selected.estimated_value || selected.quoted_price)}</span></div>
                <div className="flex items-center justify-between"><span className="text-slate-500">Final purchase offer</span><span className="font-bold text-emerald-600">{inr(selected.offer_price || selected.final_price || selected.quoted_price)}</span></div>
              </div>
              <h3 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-slate-400">Inspection information</h3>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <Pair label="Condition" value={selected.grade || 'Good'} />
                <Pair label="Battery health" value={selected.battery_health || '—'} />
                <Pair label="Defect notes" value={selected.defect_notes || selected.condition_summary || '—'} />
                <Pair label="Verified by" value={selected.verified_by || selected.assigned_name || '—'} />
              </div>
              <div className="mt-4 rounded-xl bg-emerald-50 p-3">
                <div className="flex items-center justify-between text-sm font-semibold text-emerald-700">
                  <span>Seller response</span>
                  {selected.seller_response === 'accepted' && <Check size={16} />}
                </div>
                <select value={selected.seller_response || 'pending'} onChange={(event) => act(selected.id, { seller_response: event.target.value })} className="mt-2 h-9 w-full rounded-lg border border-emerald-100 bg-white px-2 text-sm">
                  <option value="pending">Pending</option>
                  <option value="accepted">Accepted</option>
                  <option value="rejected">Rejected</option>
                </select>
                <p className="mt-2 text-xs text-emerald-700">{selected.responded_at ? `${formatDate(selected.responded_at)}, ${formatTime(selected.responded_at)}` : 'Waiting for the seller'}</p>
              </div>
              {selected.handover_scheduled && <p className="mt-3 text-sm font-medium text-emerald-600">Handover / pickup is scheduled.</p>}
              <button type="button" disabled={busy || selected.handover_scheduled} onClick={() => act(selected.id, { handover_scheduled: true })} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#F25C19] py-2.5 text-sm font-semibold text-white disabled:opacity-60"><Calendar size={16} /> Schedule Handover / Pickup</button>
            </aside>
          )}
        </div>
      )}

      {payload && !stage && tab !== 'admin_review' && (
        <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-slate-400">
                <tr>{['Request / Lead ID', 'Seller Name', 'Laptop Model', 'Estimated Value', 'Assigned Employee', 'Current Status', 'Created Date', 'Action'].map((heading) => <th key={heading} className="px-2 pb-3 font-medium">{heading}</th>)}</tr>
              </thead>
              <tbody>
                {payload.results.map((row) => (
                  <tr key={row.id} className="border-t border-slate-100">
                    <td className="px-2 py-3"><span className="block font-semibold">{row.request_id}</span><span className="text-xs text-slate-400">{row.lead_id}</span></td>
                    <td className="px-2 py-3">{row.seller_name}</td>
                    <td className="px-2 py-3"><span className="block font-medium">{row.laptop_model}</span><span className="text-xs text-slate-400">{row.specs}</span></td>
                    <td className="px-2 py-3 font-semibold">{inr(row.quoted_price)}</td>
                    <td className="px-2 py-3 text-slate-600">{row.assigned_name || '—'}</td>
                    <td className="px-2 py-3"><Pill status={row.workflow_status} map="workflow" /></td>
                    <td className="px-2 py-3 text-slate-500"><span className="block">{formatDate(row.created_at)}</span><span className="text-xs">{formatTime(row.created_at)}</span></td>
                    <td className="px-2 py-3">
                      <button type="button" onClick={() => setDetail(row)} className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500" aria-label="View"><Eye size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!payload.results.length && <p className="py-8 text-center text-sm text-slate-400">No requests match these filters.</p>}
          </div>
        </section>
      )}

      {payload && !stage && (
        <Footer start={start} end={end} total={tab === 'admin_review' ? payload.admin_review_count : payload.count} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1) }} />
      )}

      {assignOpen && selected && (
        <Modal title={`Assign ${selected.request_id}`} onClose={() => setAssignOpen(false)}>
          <div className="space-y-3">
            <Field label="Available employee">
              <SelectField value={assignForm.employeeId} onChange={(event) => { setAssignError(''); setAssignForm({ ...assignForm, employeeId: event.target.value }) }}>
                <option value="">Select an available employee</option>
                {employees.filter((employee) => employee.availability === 'available' || String(employee.id) === String(assignForm.employeeId)).map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name}{employee.availability === 'available' ? '' : ' (currently assigned)'}
                  </option>
                ))}
              </SelectField>
            </Field>
            {assignError && <p className="text-sm text-rose-600">{assignError}</p>}
            {!employees.some((employee) => employee.availability === 'available') && <p className="text-sm text-slate-500">No employees are available right now.</p>}
            <Field label="Task / pickup ID"><TextField value={assignForm.task_id} onChange={(event) => setAssignForm({ ...assignForm, task_id: event.target.value })} /></Field>
            <Field label="Verification location"><TextField value={assignForm.verification_location} onChange={(event) => setAssignForm({ ...assignForm, verification_location: event.target.value })} /></Field>
            <Field label="Scheduled date and time"><TextField type="datetime-local" value={assignForm.scheduled_at} onChange={(event) => setAssignForm({ ...assignForm, scheduled_at: event.target.value })} /></Field>
            <Field label="Assignment status">
              <SelectField value={assignForm.assignment_status} onChange={(event) => setAssignForm({ ...assignForm, assignment_status: event.target.value })}>
                {Object.entries(ASSIGN_STATUS).map(([key, item]) => <option key={key} value={key}>{item[1]}</option>)}
              </SelectField>
            </Field>
            <PrimaryButton className="w-full" disabled={busy || !assignForm.employeeId} onClick={saveAssign}>Assign available employee</PrimaryButton>
          </div>
        </Modal>
      )}
      {priceOpen && selected && (
        <Modal title="Revise price" onClose={() => setPriceOpen(false)}>
          <Field label="Final price (₹)"><TextField value={price} onChange={(event) => setPrice(event.target.value)} /></Field>
          <PrimaryButton className="mt-4 w-full" disabled={busy} onClick={async () => { await act(selected.id, { final_price: Number(price), offer_price: Number(price) }); setPriceOpen(false) }}>Save price</PrimaryButton>
        </Modal>
      )}
      {reportOpen && selected && (
        <Modal title={`${selected.request_id} verification report`} onClose={() => setReportOpen(false)} wide>
          <p className="mb-3 text-sm text-slate-500">Update the verified specification. Saving writes it back to MySQL.</p>
          <div className="space-y-2">
            {specEntries(selected.claimed_specs).map(([key, claimed]) => (
              <label key={key} className="grid grid-cols-[140px_1fr_1fr] items-center gap-2 text-sm">
                <span>{key}<span className="block text-xs text-slate-400">Claimed {claimed}</span></span>
                <input value={draftSpecs[key] || ''} onChange={(event) => setDraftSpecs({ ...draftSpecs, [key]: event.target.value })} className="h-10 rounded-lg border border-slate-200 px-3" />
                <span className={draftSpecs[key] === claimed ? 'text-emerald-600' : 'text-rose-500'}>{draftSpecs[key] === claimed ? 'Match' : 'Differs'}</span>
              </label>
            ))}
          </div>
          <PrimaryButton className="mt-4" disabled={busy} onClick={async () => { await act(selected.id, { verified_specs: draftSpecs }); setReportOpen(false) }}>Save verified specs</PrimaryButton>
        </Modal>
      )}
      {createOpen && (
        <Modal title="New buyback request" onClose={() => setCreateOpen(false)}>
          <div className="space-y-3">
            <Field label="Seller name"><TextField value={form.seller_name} onChange={(event) => setForm({ ...form, seller_name: event.target.value })} /></Field>
            <Field label="Phone"><TextField value={form.seller_phone} onChange={(event) => setForm({ ...form, seller_phone: event.target.value })} /></Field>
            <Field label="Laptop model"><TextField value={form.laptop_model} onChange={(event) => setForm({ ...form, laptop_model: event.target.value })} /></Field>
            <Field label="Specs"><TextField value={form.specs} onChange={(event) => setForm({ ...form, specs: event.target.value })} /></Field>
            <Field label="Estimated value"><TextField value={form.quoted_price} onChange={(event) => setForm({ ...form, quoted_price: event.target.value })} /></Field>
            <PrimaryButton className="w-full" onClick={async () => {
              await api.post('/api/buybacks/', { ...form, quoted_price: Number(form.quoted_price || 0), workflow_status: form.status })
              setCreateOpen(false); setForm(emptyForm); bump(); load()
            }}>Create request</PrimaryButton>
          </div>
        </Modal>
      )}
      {detail && (
        <Modal title={detail.request_id} onClose={() => setDetail(null)} wide>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <p><span className="text-slate-400">Seller</span><br />{detail.seller_name} · {detail.seller_phone}</p>
            <p><span className="text-slate-400">Laptop</span><br />{detail.laptop_brand} {detail.laptop_model}</p>
            <p><span className="text-slate-400">Value</span><br />{inr(detail.quoted_price)}</p>
            <p><span className="text-slate-400">Employee</span><br />{detail.assigned_name || 'Unassigned'}</p>
          </div>
        </Modal>
      )}
    </div>
  )
}

function FilterBar({ search, setSearch, status, setStatus, dateFrom, dateTo, setDateFrom, setDateTo, setPage, onClear, tab, onCreate, compact }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${compact ? 'mb-3' : ''}`}>
      <label className="relative min-w-[220px] flex-1">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search by Request ID, Lead ID or Seller Name" className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-[#F25C19]" />
      </label>
      <label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-500">
        <Calendar size={14} />
        <input type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPage(1) }} />
        <span>to</span>
        <input type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(1) }} />
      </label>
      {tab === 'employee_assigned' && (
        <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <option value="all">Select Status</option>
          {Object.entries(ASSIGN_STATUS).map(([key, item]) => <option key={key} value={key}>{item[1]}</option>)}
        </select>
      )}
      {tab !== 'employee_assigned' && tab !== 'verification' && setStatus && (
        <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <option value="all">All Status</option>
          {Object.entries(WORKFLOW_STATUS).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
        </select>
      )}
      {onCreate && tab === 'all' && <button type="button" onClick={onCreate} className="inline-flex h-11 items-center gap-1 rounded-xl border border-[#F25C19] px-3 text-sm font-semibold text-[#F25C19]"><Plus size={16} /> New Request</button>}
      <button type="button" onClick={onClear} className="inline-flex items-center gap-1 text-sm font-semibold text-rose-500"><X size={14} /> Clear Filters</button>
    </div>
  )
}

function StageTable({ rows, selectedId, onSelect, columns, render, action, hideAction = false }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-[11px] uppercase tracking-wide text-slate-400">
          <tr>{columns.map((heading) => <th key={heading} className="px-2 pb-3 font-medium">{heading}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} onClick={() => onSelect(row)} className={`cursor-pointer border-t border-slate-100 ${selectedId === row.id ? 'bg-orange-50/80' : 'hover:bg-slate-50'}`}>
              {render(row)}
              {!hideAction && (
                <td className="px-2 py-3">
                  <button type="button" onClick={(event) => { event.stopPropagation(); onSelect(row) }} className="grid h-8 w-8 place-items-center rounded-full text-slate-400" aria-label="Open">
                    {action ? action(row) : <Eye size={15} />}
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="py-8 text-center text-sm text-slate-400">No requests match these filters.</p>}
    </div>
  )
}

function Footer({ start, end, total, page, pageSize, onPage, onPageSize }) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
      <span>Showing {start}-{end} of {total} requests</span>
      <div className="flex items-center gap-3">
        <select value={pageSize} onChange={(event) => onPageSize(Number(event.target.value))} className="h-9 rounded-lg border border-slate-200 bg-white px-2">
          {[5, 10, 20].map((size) => <option key={size} value={size}>{size} per page</option>)}
        </select>
        <PageButtons page={page} count={total} pageSize={pageSize} onPage={onPage} />
      </div>
    </div>
  )
}

function PanelHead({ title, meta, onClose }) {
  return (
    <div className="mb-3 flex items-start justify-between">
      <div>
        <h2 className="font-bold">{title}</h2>
        <p className="text-xs text-slate-400">{meta}</p>
      </div>
      <button type="button" onClick={onClose} className="text-slate-400" aria-label="Close"><X size={16} /></button>
    </div>
  )
}

function DetailBlock({ title, children }) {
  return (
    <section className="mt-3 border-t border-slate-100 pt-3">
      <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">{title}</h3>
      <div className="space-y-1 text-sm">{children}</div>
    </section>
  )
}

function Pair({ label, value }) {
  return <div className="flex items-start justify-between gap-3 py-0.5"><span className="text-slate-400">{label}</span><span className="text-right font-medium text-ink">{value}</span></div>
}

function ReviewPanel({ row, onClose, onApprove, onReject, onAssign, onPrice, busy }) {
  const photos = ['Body', 'Screen', 'Keyboard']
  return (
    <aside className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
      <PanelHead title="Request Review" meta={`${row.request_id} · Lead ID ${row.lead_id}`} onClose={onClose} />
      <section className="rounded-xl border border-slate-100 p-3">
        <div className="mb-2 flex items-center justify-between text-sm font-semibold"><span>Seller Details</span><SoftBadge>{row.customer_status || 'Active Customer'}</SoftBadge></div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <p className="text-slate-400">Full Name<br /><span className="text-ink">{row.seller_name}</span></p>
          <p className="text-slate-400">Phone Number<br /><span className="text-ink">{row.seller_phone}</span></p>
          <p className="text-slate-400">Email Address<br /><span className="text-ink">{row.seller_email}</span></p>
          <p className="text-slate-400">Location / City<br /><span className="text-ink">{row.seller_address}</span></p>
        </div>
      </section>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button type="button" disabled={busy} onClick={onApprove} className="rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white">Approve</button>
        <button type="button" disabled={busy} onClick={onReject} className="rounded-xl bg-rose-500 py-2.5 text-sm font-semibold text-white">Reject</button>
        <button type="button" disabled={busy} onClick={onAssign} className="rounded-xl bg-[#F25C19] py-2.5 text-sm font-semibold text-white">Assign Employee</button>
      </div>
      <button type="button" onClick={onPrice} className="mt-3 text-sm font-semibold text-[#F25C19]">Revise price</button>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {photos.map((label) => <div key={label} className="grid h-14 place-items-center rounded-lg bg-slate-100 text-xs text-slate-500">{label}</div>)}
      </div>
    </aside>
  )
}

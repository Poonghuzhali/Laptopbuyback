import { useEffect, useState } from 'react'
import { Check, Loader2, Plus } from 'lucide-react'
import api from '../api'
import { useRefresh } from '../auth'
import { ActionMenu, Field, Modal, PageButtons, PrimaryButton, SelectField, SoftBadge, TextField } from '../components/ui'
import { errorText } from '../format'

const empty = { name: '', email: '', phone: '', role: 'Field Executive', availability: 'available', username: '', password: '' }

export default function Employees() {
  const { tick } = useRefresh()
  const [page, setPage] = useState(1)
  const [payload, setPayload] = useState(null)
  const [error, setError] = useState('')
  const [mode, setMode] = useState('')
  const [active, setActive] = useState(null)
  const [form, setForm] = useState(empty)

  const load = () => {
    api.get('/api/employees/', { params: { page, page_size: 8 } })
      .then(({ data }) => { setPayload(data); setError('') })
      .catch((err) => setError(errorText(err, 'Could not load employees.')))
  }
  useEffect(() => { load() }, [page, tick])

  const save = async () => {
    try {
      if (mode === 'create') await api.post('/api/employees/', form)
      if (mode === 'edit') await api.patch(`/api/employees/${active.id}/`, form)
      setMode('')
      setError('')
      load()
    } catch (err) {
      setError(errorText(err, 'Could not save the employee.'))
    }
  }

  const start = payload ? (page - 1) * 8 + (payload.results.length ? 1 : 0) : 0
  const end = payload ? (page - 1) * 8 + payload.results.length : 0

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold">Employee List</h2>
        <button type="button" onClick={() => { setForm(empty); setMode('create') }} className="inline-flex items-center gap-1 rounded-full border border-[#F25C19] px-4 py-2 text-sm font-semibold text-[#F25C19]">
          <Plus size={16} /> Add Employee
        </button>
      </div>
      {error && <p className="mb-3 text-sm text-rose-600">{error}</p>}
      {!payload && <div className="grid h-40 place-items-center text-slate-400"><Loader2 className="animate-spin" /></div>}
      {payload && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wide text-slate-400">
              <tr>{['Employee Name', 'Employee ID', 'Contact / Work Info', 'Assigned Tasks', 'Pending Tasks', 'Completed Tasks', 'Verification Status', 'Availability', 'Action'].map((heading) => <th key={heading} className="pb-3 pr-3 font-medium">{heading}</th>)}</tr>
            </thead>
            <tbody>
              {payload.results.map((row) => (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="py-3 pr-3 font-semibold">{row.name}</td>
                  <td className="py-3 pr-3 text-slate-500">{row.employee_code}</td>
                  <td className="py-3 pr-3"><span className="block">{row.phone}</span><span className="text-xs text-slate-400">{row.email}</span></td>
                  <td className="py-3 pr-3 font-semibold">{row.assigned_tasks}</td>
                  <td className="py-3 pr-3 font-semibold text-orange-500">{row.pending_tasks}</td>
                  <td className="py-3 pr-3 font-semibold text-emerald-600">{row.completed_tasks}</td>
                  <td className="py-3 pr-3"><span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-600"><Check size={14} /> {row.verification_status}</span></td>
                  <td className="py-3 pr-3"><SoftBadge tone={row.availability === 'available' ? 'green' : 'orange'}>{row.availability === 'available' ? 'Available' : 'Busy'}</SoftBadge></td>
                  <td className="py-3">
                    <ActionMenu items={[
                      { label: 'View profile', onClick: () => { setActive(row); setMode('view') } },
                      { label: 'Edit', onClick: () => { setActive(row); setForm({ name: row.name, email: row.email, phone: row.phone, role: row.role, availability: row.availability, username: row.username || '', password: '' }); setMode('edit') } },
                      { label: row.availability === 'available' ? 'Mark busy' : 'Mark available', onClick: async () => { await api.patch(`/api/employees/${row.id}/`, { availability: row.availability === 'available' ? 'busy' : 'available' }); load() } },
                      { label: 'Delete', danger: true, onClick: () => { setActive(row); setMode('delete') } },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {payload && (
        <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
          <span>Showing {start} to {end} of {payload.count} employees</span>
          <PageButtons page={page} count={payload.count} pageSize={8} onPage={setPage} />
        </div>
      )}

      {(mode === 'create' || mode === 'edit') && (
        <Modal title={mode === 'create' ? 'Add employee' : 'Edit employee'} onClose={() => setMode('')}>
          <div className="space-y-3">
            <Field label="Name"><TextField value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
            <Field label="Email"><TextField value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
            <Field label="Phone"><TextField value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
            <Field label="Role"><TextField value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} /></Field>
            <Field label="Availability">
              <SelectField value={form.availability} onChange={(event) => setForm({ ...form, availability: event.target.value })}>
                <option value="available">Available</option>
                <option value="busy">Busy</option>
              </SelectField>
            </Field>
            <Field label="Mobile username">
              <TextField value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} placeholder="Used by the field employee app" />
            </Field>
            <Field label={mode === 'create' ? 'Mobile password' : 'New mobile password'}>
              <TextField type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder={mode === 'create' ? 'At least 6 characters' : 'Leave blank to keep the current password'} />
            </Field>
            <PrimaryButton className="w-full" onClick={save}>Save</PrimaryButton>
          </div>
        </Modal>
      )}
      {mode === 'view' && active && (
        <Modal title={active.name} onClose={() => setMode('')}>
          <div className="space-y-2 text-sm">
            <p>{active.employee_code} · {active.role}</p>
            <p>{active.phone}</p>
            <p>{active.email}</p>
            <p>Mobile username: {active.username || 'Not set'}</p>
            <p>Assigned {active.assigned_tasks} · Pending {active.pending_tasks} · Completed {active.completed_tasks}</p>
          </div>
        </Modal>
      )}
      {mode === 'delete' && active && (
        <Modal title="Delete employee" onClose={() => setMode('')}>
          <p className="text-sm text-slate-600">Remove {active.name} from the field team?</p>
          <button type="button" className="mt-4 w-full rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white" onClick={async () => { await api.delete(`/api/employees/${active.id}/`); setMode(''); load() }}>Delete</button>
        </Modal>
      )}
    </section>
  )
}

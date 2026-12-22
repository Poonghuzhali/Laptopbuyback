import { useEffect, useState } from 'react'
import { Mail, MapPin, Phone, Save } from 'lucide-react'
import api from '../api'
import { Modal, PrimaryButton } from '../components/ui'
import { SettingsMark } from '../components/Logo'
import { errorText } from '../format'

export default function Settings() {
  const [profile, setProfile] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [terms, setTerms] = useState(false)

  useEffect(() => {
    api.get('/api/settings/company/').then(({ data }) => setProfile(data)).catch((err) => setError(errorText(err, 'Could not load settings.')))
  }, [])

  const save = async () => {
    setMessage('')
    const { data } = await api.patch('/api/settings/company/', {
      company_name: profile.company_name,
      company_email: profile.company_email,
      company_phone: profile.company_phone,
      company_address: profile.company_address,
    })
    setProfile(data)
    setMessage('Company profile saved.')
  }

  const upload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    const body = new FormData()
    body.append('logo', file)
    const { data } = await api.post('/api/settings/logo/', body)
    setProfile(data)
    setMessage('Logo updated.')
  }

  if (!profile) return <p className="text-sm text-slate-500">{error || 'Loading settings...'}</p>

  const set = (key) => (event) => setProfile({ ...profile, [key]: event.target.value })

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-orange-50 text-[#F25C19]">●</span>
          <div>
            <h2 className="font-bold">Company Profile</h2>
            <p className="text-xs text-slate-400">Update your company details and logo.</p>
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <div>
            <div className="grid h-44 place-items-center rounded-2xl border border-orange-100 bg-orange-50/40">
              {profile.logo_url ? <img src={profile.logo_url} alt="Company logo" className="max-h-32 max-w-[200px] object-contain" /> : <SettingsMark />}
            </div>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
              Change Logo
              <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={upload} />
            </label>
            <p className="mt-2 text-xs text-slate-400">Recommended size: 400 × 400 px<br />Supports: JPG, PNG (Max 2MB)</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Labeled label="Company Name *"><input value={profile.company_name} onChange={set('company_name')} className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" /></Labeled>
            <Labeled label="Company Email *"><span className="relative block"><Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-500" /><input value={profile.company_email} onChange={set('company_email')} className="h-11 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm" /></span></Labeled>
            <Labeled label="Company Phone Number *"><span className="relative block"><Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-500" /><input value={profile.company_phone} onChange={set('company_phone')} className="h-11 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm" /></span></Labeled>
            <div className="sm:col-span-2">
              <Labeled label="Company Address *">
                <span className="relative block">
                  <MapPin size={14} className="absolute left-3 top-3 text-emerald-500" />
                  <textarea value={profile.company_address} onChange={set('company_address')} rows={4} className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm" />
                </span>
              </Labeled>
            </div>
            <div>
              <PrimaryButton onClick={save}><Save size={16} /> Save Changes</PrimaryButton>
              {message && <p className="mt-2 text-sm text-emerald-600">{message}</p>}
              {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-orange-50 text-[#F25C19]">●</span>
          <div>
            <h2 className="font-bold">App Information</h2>
            <p className="text-xs text-slate-400">Key details about the Vetri Buyback application.</p>
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <div className="grid h-44 place-items-center rounded-2xl border border-orange-100 bg-orange-50/40"><SettingsMark /></div>
          <dl className="divide-y divide-slate-100 text-sm">
            <Row label="App Name" value={profile.app_name} />
            <Row label="App Description" value={profile.app_description} />
            <Row label="App Version" value={profile.app_version} />
            <Row label="Support Email" value={<span className="inline-flex items-center gap-1"><Mail size={14} className="text-emerald-500" />{profile.support_email}</span>} />
            <Row label="Terms & Privacy" value={<button type="button" onClick={() => setTerms(true)} className="font-semibold text-[#F25C19]">View Terms & Privacy</button>} />
            <div className="grid gap-2 py-3 sm:grid-cols-[180px_1fr]">
              <dt className="text-slate-500">About Vetri Buyback</dt>
              <dd>{profile.about}</dd>
            </div>
          </dl>
        </div>
      </section>
      {terms && (
        <Modal title="Terms & Privacy" onClose={() => setTerms(false)}>
          <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">{profile.terms}</p>
        </Modal>
      )}
    </div>
  )
}

function Labeled({ label, children }) {
  return <label className="block text-sm font-medium text-slate-600">{label}<span className="mt-1 block font-normal">{children}</span></label>
}

function Row({ label, value }) {
  return (
    <div className="grid gap-2 py-3 sm:grid-cols-[180px_1fr]">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  )
}

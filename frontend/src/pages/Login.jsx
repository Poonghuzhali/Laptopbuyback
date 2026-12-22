import { useState } from 'react'
import { Eye, EyeOff, Loader2, Lock, User } from 'lucide-react'
import { useAuth } from '../auth'
import { LappifyLogo } from '../components/Logo'
import { CheckRow, Field, Modal, PrimaryButton, TextField } from '../components/ui'
import api from '../api'
import { errorText } from '../format'

export default function Login() {
  const { login } = useAuth()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('admin123')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [forgot, setForgot] = useState(false)
  const [resetUser, setResetUser] = useState('admin')
  const [resetToken, setResetToken] = useState('')
  const [nextPassword, setNextPassword] = useState('')
  const [resetMessage, setResetMessage] = useState('')
  const [resetError, setResetError] = useState('')

  const onSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(username.trim(), password, remember)
    } catch (err) {
      setError(errorText(err, 'Unable to reach the Vetri Buyback gateway. Check that the API is running.'))
    } finally {
      setLoading(false)
    }
  }

  const requestReset = async () => {
    setResetError('')
    setResetMessage('')
    try {
      const { data } = await api.post('/api/auth/forgot-password/', { username: resetUser.trim() })
      setResetToken(data.reset_token)
      setResetMessage('Account confirmed. Choose a new password.')
    } catch (err) {
      setResetError(errorText(err, 'Could not start the reset.'))
    }
  }

  const finishReset = async () => {
    setResetError('')
    try {
      const { data } = await api.post('/api/auth/reset-password/', {
        username: resetUser.trim(),
        reset_token: resetToken,
        new_password: nextPassword,
      })
      setResetMessage(data.detail)
      setPassword(nextPassword)
      setUsername(resetUser.trim())
      setTimeout(() => setForgot(false), 900)
    } catch (err) {
      setResetError(errorText(err, 'Could not reset the password.'))
    }
  }

  return (
    <div className="flex min-h-screen">
      <section className="relative hidden w-[40%] overflow-hidden bg-[#F25C19] lg:block">
        <img src="/login-hero.jpg" alt="Laptop on a repair desk with tools and a plant" className="h-full w-full object-cover" />
        <div className="pointer-events-none absolute left-8 top-8 grid grid-cols-5 gap-1.5 opacity-70">
          {Array.from({ length: 15 }).map((_, index) => <span key={index} className="h-1 w-1 rounded-full bg-white" />)}
        </div>
        <div className="pointer-events-none absolute bottom-10 right-8 grid grid-cols-4 gap-1.5 opacity-60">
          {Array.from({ length: 12 }).map((_, index) => <span key={index} className="h-1 w-1 rounded-full bg-white" />)}
        </div>
      </section>

      <section className="relative flex flex-1 items-center justify-center bg-gradient-to-br from-[#FFF8F4] via-[#F7F5F2] to-[#EEF3F8] px-6 py-10">
        <div className="pointer-events-none absolute right-0 top-0 h-64 w-64 rounded-full bg-orange-100/50 blur-3xl" />
        <form onSubmit={onSubmit} className="relative w-full max-w-[440px] rounded-2xl bg-white px-8 py-9 shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
          <LappifyLogo className="mb-6" />
          <h1 className="text-center text-[28px] font-bold text-ink">Admin Login</h1>
          <p className="mb-6 mt-1 text-center text-sm text-slate-500">Welcome back! Please login to your admin account.</p>

          <label className="relative mb-3 block">
            <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={username} onChange={(event) => setUsername(event.target.value)} className="h-12 w-full rounded-xl border border-slate-200 pl-10 pr-3 text-sm outline-none focus:border-[#F25C19]" placeholder="admin" />
          </label>
          <label className="relative mb-4 block">
            <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={password} onChange={(event) => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} className="h-12 w-full rounded-xl border border-slate-200 pl-10 pr-11 text-sm outline-none focus:border-[#F25C19]" placeholder="Password" />
            <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </label>

          <div className="mb-5 flex items-center justify-between">
            <CheckRow checked={remember} onChange={setRemember} label="Remember me" />
            <button type="button" onClick={() => { setForgot(true); setResetError(''); setResetMessage(''); setResetToken('') }} className="text-sm font-medium text-[#F25C19]">
              Forgot password?
            </button>
          </div>

          {error && <div className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</div>}

          <button type="submit" disabled={loading} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F25C19] text-sm font-semibold text-white hover:bg-[#ea520f] disabled:opacity-70">
            {loading ? <Loader2 size={18} className="animate-spin" /> : <>Login <span aria-hidden="true">→</span></>}
          </button>

          <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <Lock size={12} /> Encrypted 256-bit Vetri Buyback Administrative Gateway
          </p>
        </form>
      </section>

      {forgot && (
        <Modal title="Reset admin password" onClose={() => setForgot(false)}>
          <div className="space-y-3">
            <Field label="Username">
              <TextField value={resetUser} onChange={(event) => setResetUser(event.target.value)} />
            </Field>
            {!resetToken ? (
              <PrimaryButton type="button" onClick={requestReset} className="w-full">Send reset token</PrimaryButton>
            ) : (
              <>
                <Field label="New password">
                  <TextField type="password" value={nextPassword} onChange={(event) => setNextPassword(event.target.value)} placeholder="At least 6 characters" />
                </Field>
                <PrimaryButton type="button" onClick={finishReset} className="w-full">Update password</PrimaryButton>
              </>
            )}
            {resetMessage && <p className="text-sm text-emerald-600">{resetMessage}</p>}
            {resetError && <p className="text-sm text-rose-600">{resetError}</p>}
          </div>
        </Modal>
      )}
    </div>
  )
}

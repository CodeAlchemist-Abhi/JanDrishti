import { useState, useEffect } from 'react'
import { X, ShieldCheck, LoaderCircle } from 'lucide-react'
import { apiRequest, setStoredToken } from '../lib/api'
import { SimulatedBadge } from '../components/SuitePrimitives'

export function AuthModal({ open, onClose, onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [demoAccounts, setDemoAccounts] = useState([])

  useEffect(() => {
    if (!open) return
    let active = true
    apiRequest('/api/auth/demo-accounts')
      .then((res) => {
        if (active) setDemoAccounts(res.accounts || [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [open])

  if (!open) return null

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register'
      const body =
        mode === 'login'
          ? { email, password }
          : { email, password, full_name: fullName }
      const res = await apiRequest(endpoint, { method: 'POST', body })
      setStoredToken(res.access_token)
      onAuthenticated(res.user)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const quickLogin = async (acct) => {
    setError('')
    setLoading(true)
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: acct.email, password: acct.password },
      })
      setStoredToken(res.access_token)
      onAuthenticated(res.user)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-cyan-400/30 bg-[#0B1427] shadow-[0_20px_90px_rgba(0,0,0,0.8)]">
        <div className="flex items-center justify-between border-b border-white/[0.07] bg-gradient-to-r from-[#102847] to-[#10172D] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={20} className="text-cyan-300" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                {mode === 'login' ? 'Sign in to JanDrishti' : 'Create Citizen Account'}
              </h3>
              <p className="text-[11px] text-cyan-300/70">Role-based access control</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 text-slate-300 hover:bg-white/10"
            aria-label="Close sign in"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5">
          <div className="mb-4 flex gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-1">
            {['login', 'register'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab)
                  setError('')
                }}
                className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition ${
                  mode === tab
                    ? 'bg-cyan-400/15 text-cyan-200 border border-cyan-400/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab === 'login' ? 'Sign In' : 'Register'}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-3">
            {mode === 'register' && (
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                required
                className="w-full rounded-xl border border-white/10 bg-[#111E33] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400/40"
              />
            )}
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              required
              className="w-full rounded-xl border border-white/10 bg-[#111E33] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400/40"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Password (8+ characters)' : 'Password'}
              required
              minLength={mode === 'register' ? 8 : 1}
              className="w-full rounded-xl border border-white/10 bg-[#111E33] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400/40"
            />

            {error && (
              <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {loading && <LoaderCircle size={16} className="animate-spin" />}
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          {demoAccounts.length > 0 && (
            <div className="mt-5 border-t border-white/[0.08] pt-4">
              <div className="mb-2.5 flex items-center justify-between">
                <p className="text-[11px] font-semibold tracking-wider text-slate-400">
                  HACKATHON DEMO ACCOUNTS
                </p>
                <SimulatedBadge label="DEMO ONLY" />
              </div>
              <div className="space-y-2">
                {demoAccounts.map((acct) => (
                  <button
                    key={acct.email}
                    type="button"
                    disabled={loading}
                    onClick={() => quickLogin(acct)}
                    className="w-full rounded-xl border border-white/10 bg-white/[0.025] px-3.5 py-2 text-left transition hover:border-cyan-400/30 hover:bg-cyan-400/[0.06] disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-200">
                        {acct.full_name}
                      </span>
                      <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-cyan-300">
                        {acct.role}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">{acct.description}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * Auth page — customer login / register and admin sign-in.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'

type Tab = 'signin' | 'signup' | 'admin'

export default function Auth() {
  const [tab, setTab] = useState<Tab>('signin')
  const [mode, setMode] = useState<'customer' | 'admin'>('customer')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { login, register, adminLogin, isAuthenticated } = useAuth()
  const navigate = useNavigate()

  if (isAuthenticated) navigate('/account', { replace: true })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (mode === 'admin') {
        await adminLogin(email, password)
        navigate('/admin', { replace: true })
      } else if (tab === 'signin') {
        await login(email, password, false)
        navigate('/account', { replace: true })
      } else {
        await register({ email, password, full_name: fullName || undefined, phone: phone || undefined })
        navigate('/account', { replace: true })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[#080808] px-4">
      <div className="max-w-[420px] w-full">
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 bg-[#C6A66B] text-black flex items-center justify-center font-bold text-sm">FL</div>
            <span className="bebas text-xl tracking-[0.15em]">FIRST LOOK</span>
          </div>
          {mode === 'admin' ? (
            <>
              <h1 className="bebas text-[28px] leading-none mb-2">ADMIN SIGN IN</h1>
              <p className="text-[#A1A1A1] text-sm">Manage inventory, orders, and store analytics.</p>
            </>
          ) : tab === 'signin' ? (
            <>
              <h1 className="bebas text-[28px] leading-none mb-2">WELCOME BACK</h1>
              <p className="text-[#A1A1A1] text-sm">Sign in to your First Look account.</p>
            </>
          ) : (
            <>
              <h1 className="bebas text-[28px] leading-none mb-2">CREATE ACCOUNT</h1>
              <p className="text-[#A1A1A1] text-sm">Join the First Look community.</p>
            </>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'admin' || tab === 'signin' ? (
            <>
              <div>
                <label className="text-[11px] tracking-[0.15em] text-[#A1A1A1] uppercase block mb-1">Email</label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  className="w-full mt-1 bg-[#141414] border border-[#292929] px-4 py-3 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="text-[11px] tracking-[0.15em] text-[#A1A1A1] uppercase block mb-1">Full Name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full mt-1 bg-[#141414] border border-[#292929] px-4 py-3 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div>
                <label className="text-[11px] tracking-[0.15em] text-[#A1A1A1] uppercase block mb-1">Mobile / WhatsApp</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full mt-1 bg-[#141414] border border-[#292929] px-4 py-3 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>
            </>
          )}
          <div>
            <label className="text-[11px] tracking-[0.15em] text-[#A1A1A1] uppercase block mb-1">Password</label>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              className="w-full mt-1 bg-[#141414] border border-[#292929] px-4 py-3 text-sm outline-none focus:border-[#C6A66B]"
            />
          </div>
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2 rounded">{error}</div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#C6A66B] text-black py-3.5 text-sm font-semibold tracking-wide hover:bg-[#E4C284] disabled:opacity-50"
          >
            {loading ? (mode === 'admin' ? 'Signing In...' : tab === 'signin' ? 'Signing In...' : 'Creating Account...') : mode === 'admin' ? 'Sign In to Dashboard' : tab === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 border-t border-white/[0.06] pt-6">
          {mode === 'admin' ? (
            <>
              <p className="text-[11px] text-[#A1A1A1] text-center mb-4">
                Sign in with the admin email and password configured on the server
                <span className="text-[#C6A66B] text-xs"> (ADMIN_EMAIL / ADMIN_PASSWORD).</span>
              </p>
              <button
                onClick={() => { setMode('customer'); setTab('signin') }}
                className="w-full border border-[#292929] py-2.5 text-xs text-[#A1A1A1] hover:text-white transition-colors"
              >
                ← Back to Store
              </button>
            </>
          ) : tab === 'signin' ? (
            <>
              <p className="text-[11px] text-[#A1A1A1] text-center mb-4">
                Don't have an account?{' '}
                <button onClick={() => setTab('signup')} className="text-[#C6A66B] hover:text-[#E4C284]">Create one</button>
              </p>
              <p className="text-[11px] text-[#A1A1A1] text-center mb-6">
                Store admin?{' '}
                <button onClick={() => { setMode('admin'); setTab('signin') }} className="text-[#C6A66B] hover:text-[#E4C284]">Admin sign in</button>
              </p>
            </>
          ) : (
            <>
              <p className="text-[11px] text-[#A1A1A1] text-center mb-4">
                Already have an account?{' '}
                <button onClick={() => setTab('signin')} className="text-[#C6A66B] hover:text-[#E4C284]">Sign in</button>
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

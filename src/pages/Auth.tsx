/**
 * Auth page — customer login / register and admin sign-in.
 *
 * Features:
 * - Country selector before mobile number (prefix + eligible length)
 * - Eye button to toggle password visibility
 * - Glass-design login boxes (reduced radius, bordered glass)
 * - "Account created successfully" popup on registration
 */
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useBrandLogo } from '@/hooks/useBrandLogo'
import { useToast } from '@/contexts/ToastContext'
import { COUNTRIES, DEFAULT_COUNTRY } from '@/lib/countries'
import { Eye, EyeOff } from 'lucide-react'

type Tab = 'signin' | 'signup'
type Mode = 'customer' | 'admin'

export default function Auth() {
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>('signin')
  const [mode, setMode] = useState<Mode>(() =>
    searchParams.get('mode') === 'admin' ? 'admin' : 'customer'
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [country, setCountry] = useState<typeof DEFAULT_COUNTRY>(DEFAULT_COUNTRY)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { user, isAuthenticated, isAdmin, login, register, adminLogin } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const brandLogo = useBrandLogo()

  const requestedMode = searchParams.get('mode') === 'admin' ? 'admin' : 'customer'

  // Sync mode from URL on mount (setMode in effect is intentional here; guarded by eslint-disable).
  useEffect(() => {
    if (requestedMode !== mode) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMode(requestedMode)
    }
  }, [requestedMode, mode])

  useEffect(() => {
    if (!isAuthenticated) return
    if (mode === 'admin') {
      if (isAdmin) navigate('/admin', { replace: true })
    } else {
      navigate('/account', { replace: true })
    }
  }, [isAuthenticated, isAdmin, mode, navigate])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    setLoading(true)
    try {
      if (mode === 'admin') {
        await adminLogin(email, password)
        navigate('/admin', { replace: true })
      } else if (tab === 'signin') {
        await login(email, password, false)
        navigate('/account', { replace: true })
      } else {
        await register({
          email,
          password,
          full_name: fullName || undefined,
          phone: phone || undefined
        })
        setSuccess('Account created successfully')
        showToast('Account created successfully', 'Welcome to First Look')
        navigate('/account', { replace: true })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  const phoneInputRef = country.minLength && country.maxLength
    ? { min: country.minLength, max: country.maxLength }
    : { min: 10, max: 15 }

  return (
    <section className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[#080808] px-4">
      <div className="max-w-[440px] w-full">
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            {brandLogo ? (
              <img
                src={brandLogo}
                alt="First Look Menswear logo"
                className="h-9 w-auto max-w-[140px] object-contain"
              />
            ) : (
              <div className="w-8 h-8 bg-[#C6A66B] text-black flex items-center justify-center font-bold text-sm">
                FL
              </div>
            )}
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

        {/* Glass-design auth card */}
        <div className="relative bg-[#0F0F0F]/60 backdrop-blur-md border border-[#292929]/50 rounded-xl shadow-2xl p-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'admin' || tab === 'signin' ? (
              <div>
                <label
                  htmlFor="auth-email"
                  className="text-[11px] tracking-[0.15em] text-[#A1A1A1] uppercase block mb-1"
                >
                  Email
                </label>
                <input
                  id="auth-email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  required
                  autoComplete="email"
                  className="w-full mt-1 bg-[#141414] border border-[#292929] px-4 py-3 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="auth-full-name"
                    className="text-[11px] tracking-[0.15em] text-[#A1A1A1] uppercase block mb-1"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-full-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    autoComplete="name"
                    className="w-full mt-1 bg-[#141414] border border-[#292929] px-4 py-3 text-sm outline-none focus:border-[#C6A66B]"
                  />
                </div>
                <div className="flex gap-2">
                  <div className="min-w-[140px]">
                    <label
                      htmlFor="auth-country"
                      className="text-[11px] tracking-[0.15em] text-[#A1A1A1] uppercase block mb-1"
                    >
                      Country
                    </label>
                    <select
                      id="auth-country"
                      value={country.code}
                      onChange={(e) => setCountry(COUNTRIES.find((c) => c.code === e.target.value) || DEFAULT_COUNTRY)}
                      autoComplete="country"
                      className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-3 text-sm outline-none focus:border-[#C6A66B] text-white"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.dialCode})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1 relative">
                    <label
                      htmlFor="auth-phone"
                      className="text-[11px] tracking-[0.15em] text-[#A1A1A1] uppercase block mb-1"
                    >
                      Mobile / WhatsApp
                    </label>
                    <div className="absolute left-3 top-9 z-10 text-xs text-[#A1A1A1] pointer-events-none">
                      {country.dialCode}
                    </div>
                    <input
                      id="auth-phone"
                      value={phone}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '')
                        setPhone(digits.slice(0, phoneInputRef.max))
                      }}
                      autoComplete="tel"
                      inputMode="tel"
                      maxLength={phoneInputRef.max}
                      minLength={phoneInputRef.min}
                      placeholder={`e.g. ${'6'.repeat(phoneInputRef.min)}`}
                      className="w-full mt-1 pl-10 pr-4 bg-[#141414] border border-[#292929] px-4 py-3 text-sm outline-none focus:border-[#C6A66B]"
                    />
                  </div>
                </div>
              </>
            )}
            <div className="relative">
              <label
                htmlFor="auth-password"
                className="text-[11px] tracking-[0.15em] text-[#A1A1A1] uppercase block mb-1"
              >
                Password
              </label>
              <input
                id="auth-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                className="w-full pr-10 mt-1 bg-[#141414] border border-[#292929] px-4 py-3 text-sm outline-none focus:border-[#C6A66B]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-9 z-10 text-[#A1A1A1] hover:text-white transition-colors p-1"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {mode === 'admin' && isAuthenticated && !isAdmin && user && (
              <div className="bg-[#C6A66B]/10 border border-[#C6A66B]/20 text-[#E4C284] text-xs px-3 py-2 rounded">
                Signed in as {user.email}. Signing in as admin will switch this browser session.
              </div>
            )}
            {error && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2 rounded">
                {error}
              </div>
            )}
            {success && tab === 'signup' && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs px-3 py-2 rounded">
                {success}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#C6A66B] text-black py-3.5 text-sm font-semibold tracking-wide hover:bg-[#E4C284] disabled:opacity-50"
            >
              {loading
                ? mode === 'admin'
                  ? 'Signing In...'
                  : tab === 'signin'
                    ? 'Signing In...'
                    : 'Creating Account...'
                : mode === 'admin'
                  ? 'Sign In to Dashboard'
                  : tab === 'signin'
                    ? 'Sign In'
                    : 'Create Account'}
            </button>
          </form>
        </div>

        <div className="mt-6 border-t border-white/[0.06] pt-6">
          {mode === 'admin' ? (
            <>
              <p className="text-[11px] text-[#A1A1A1] text-center mb-4">
                Sign in with the admin email and password configured on the server
                <span className="text-[#C6A66B] text-xs"> (ADMIN_EMAIL / ADMIN_PASSWORD).</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setMode('customer')
                  setTab('signin')
                  setError(null)
                }}
                className="w-full border border-[#292929] py-2.5 text-xs text-[#A1A1A1] hover:text-white transition-colors"
              >
                ← Back to Store
              </button>
            </>
          ) : tab === 'signin' ? (
            <>
              <p className="text-[11px] text-[#A1A1A1] text-center mb-4">
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => setTab('signup')}
                  className="text-[#C6A66B] hover:text-[#E4C284]"
                >
                  Create one
                </button>
              </p>
              <p className="text-[11px] text-[#A1A1A1] text-center mb-6">
                Store admin?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('admin')
                    setTab('signin')
                    setError(null)
                  }}
                  className="text-[#C6A66B] hover:text-[#E4C284]"
                >
                  Admin sign in
                </button>
              </p>
            </>
          ) : (
            <p className="text-[11px] text-[#A1A1A1] text-center mb-4">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => setTab('signin')}
                className="text-[#C6A66B] hover:text-[#E4C284]"
              >
                Sign in
              </button>
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

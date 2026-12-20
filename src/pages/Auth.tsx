/**
 * Auth page — customer login / register, password reset via email or mobile OTP,
 * and the hidden admin sign-in used only when arriving from /admin.
 *
 * The storefront never links to admin sign-in; admins reach it via /admin.
 */
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useBrandLogo } from '@/hooks/useBrandLogo'
import { useToast } from '@/contexts/ToastContext'
import { COUNTRIES, DEFAULT_COUNTRY } from '@/lib/countries'
import { requestPasswordResetOtp, resetPasswordWithOtp } from '@/lib/api'
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Smartphone, ArrowLeft } from 'lucide-react'

type Tab = 'signin' | 'signup'
type Mode = 'customer' | 'admin'

export default function Auth() {
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>('signin')
  const [mode] = useState<Mode>(() =>
    searchParams.get('mode') === 'admin' ? 'admin' : 'customer'
  )
  const [forgot, setForgot] = useState(() => searchParams.get('mode') === 'forgot')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [country, setCountry] = useState<typeof DEFAULT_COUNTRY>(DEFAULT_COUNTRY)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // Password-reset (OTP) state
  const [resetStep, setResetStep] = useState<'request' | 'reset'>('request')
  const [resetIdentifier, setResetIdentifier] = useState('')
  const [resetOtp, setResetOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [resetInfo, setResetInfo] = useState<string | null>(null)
  const [devOtp, setDevOtp] = useState<string | null>(null)
  const [resetLoading, setResetLoading] = useState(false)

  const { user, isAuthenticated, isAdmin, login, register, adminLogin } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const brandLogo = useBrandLogo()

  useEffect(() => {
    if (!isAuthenticated) return
    if (mode === 'admin') {
      if (isAdmin) navigate('/admin', { replace: true })
    } else if (!forgot) {
      navigate('/account', { replace: true })
    }
  }, [isAuthenticated, isAdmin, mode, forgot, navigate])

  const phoneLimits = country.minLength && country.maxLength
    ? { min: country.minLength, max: country.maxLength }
    : { min: 10, max: 15 }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    const cleanEmail = email.trim()
    if (!cleanEmail) {
      setError('Enter your email address')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Enter a valid email address')
      return
    }

    const phoneDigits = phone.replace(/\D/g, '')
    if (
      mode === 'customer' &&
      tab === 'signup' &&
      phoneDigits &&
      (phoneDigits.length < phoneLimits.min || phoneDigits.length > phoneLimits.max)
    ) {
      setError(
        phoneLimits.min === phoneLimits.max
          ? `Enter a ${phoneLimits.min}-digit mobile number for ${country.name}`
          : `Enter a ${phoneLimits.min}–${phoneLimits.max} digit mobile number for ${country.name}`
      )
      return
    }

    if (!password) {
      setError('Enter your password')
      return
    }
    if (mode === 'customer' && tab === 'signup' && password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }

    setLoading(true)
    try {
      if (mode === 'admin') {
        await adminLogin(cleanEmail, password)
        navigate('/admin', { replace: true })
      } else if (tab === 'signin') {
        await login(cleanEmail, password, false)
        navigate('/account', { replace: true })
      } else {
        await register({
          email: cleanEmail.toLowerCase(),
          password,
          full_name: fullName.trim() || undefined,
          phone: phoneDigits ? `${country.dialCode} ${phoneDigits}` : undefined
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

  const openForgot = () => {
    setForgot(true)
    setResetStep('request')
    setResetInfo(null)
    setDevOtp(null)
    setError(null)
    setSuccess(null)
    setResetIdentifier(email || '')
  }

  const closeForgot = () => {
    setForgot(false)
    setResetStep('request')
    setError(null)
    setResetInfo(null)
    setDevOtp(null)
    setResetOtp('')
    setNewPassword('')
    setConfirmPassword('')
  }

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setResetInfo(null)
    setDevOtp(null)
    const id = resetIdentifier.trim()
    if (!id) {
      setError('Enter your registered email address or mobile number')
      return
    }
    setResetLoading(true)
    try {
      const data = await requestPasswordResetOtp(id)
      setResetStep('reset')
      setResetInfo(data.message || 'OTP sent. It is valid for 10 minutes.')
      if (data.devOtp) {
        setDevOtp(data.devOtp)
        setResetOtp(data.devOtp)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP. Please try again.')
    } finally {
      setResetLoading(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setResetInfo(null)
    if (!/^\d{6}$/.test(resetOtp.trim())) {
      setError('Enter the 6-digit OTP sent to you')
      return
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match')
      return
    }
    setResetLoading(true)
    try {
      const result = await resetPasswordWithOtp({
        identifier: resetIdentifier.trim(),
        otp: resetOtp.trim(),
        newPassword
      })
      showToast(result.message || 'Password updated successfully', 'You can sign in now')
      if (resetIdentifier.includes('@')) setEmail(resetIdentifier.trim())
      closeForgot()
      setTab('signin')
      setPassword('')
      setSuccess('Password updated successfully. Sign in with your new password.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password. Please try again.')
    } finally {
      setResetLoading(false)
    }
  }

  const inputBase =
    'w-full mt-1.5 bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10'

  return (
    <section className="min-h-[calc(100vh-110px)] bg-gradient-to-b from-rose-50 via-[#F4F5F7] to-white dark:from-[#1a1018] dark:via-[#0b0e14] dark:to-[#0b0e14] px-4 py-10 sm:py-14 flex items-center justify-center">
      <div className="max-w-[460px] w-full">
        <div className="mb-6 text-center">
          <Link to="/" className="inline-flex items-center justify-center gap-2.5 mb-4" aria-label="First Look Menswear home">
            {brandLogo ? (
              <img
                src={brandLogo}
                alt="First Look Menswear logo"
                className="h-10 w-auto max-w-[150px] object-contain"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-extrabold text-sm">
                FL
              </div>
            )}
            <span className="font-extrabold text-lg tracking-tight text-slate-900">FIRST LOOK</span>
          </Link>
          {forgot ? (
            <>
              <h1 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-slate-900">
                {resetStep === 'request' ? 'Forgot your password?' : 'Enter OTP & new password'}
              </h1>
              <p className="text-slate-500 text-sm mt-1.5">
                {resetStep === 'request'
                  ? 'Reset it securely with a 6-digit OTP sent to your email or mobile.'
                  : `If an account matches ${resetIdentifier.trim()}, a 6-digit code has been sent. It expires in 10 minutes.`}
              </p>
            </>
          ) : mode === 'admin' ? (
            <>
              <h1 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-slate-900">Admin sign in</h1>
              <p className="text-slate-500 text-sm mt-1.5">Manage inventory, orders, and store analytics.</p>
            </>
          ) : tab === 'signin' ? (
            <>
              <h1 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-slate-900">Welcome back</h1>
              <p className="text-slate-500 text-sm mt-1.5">Sign in to your First Look account.</p>
            </>
          ) : (
            <>
              <h1 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-slate-900">Create your account</h1>
              <p className="text-slate-500 text-sm mt-1.5">Join First Look for faster checkout and order tracking.</p>
            </>
          )}
        </div>

        <div className="bg-white border border-slate-200/80 rounded-3xl shadow-[0_18px_50px_rgba(15,23,42,0.08)] p-6 sm:p-8">
          {forgot ? (
            resetStep === 'request' ? (
              <form onSubmit={handleRequestOtp} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="reset-identifier" className="text-[12px] font-semibold text-slate-600 block">
                    Registered email or mobile number
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 mt-[3px] text-slate-400 pointer-events-none">
                      <Mail className="w-4 h-4" />
                    </span>
                    <input
                      id="reset-identifier"
                      value={resetIdentifier}
                      onChange={(e) => setResetIdentifier(e.target.value)}
                      placeholder="you@example.com or 98765 43210"
                      autoComplete="username"
                      className={`${inputBase} pl-10`}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Use the email or mobile number saved on your First Look account.
                  </p>
                </div>
                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 rounded-xl">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="w-full bg-rose-600 text-white py-3.5 rounded-xl text-sm font-bold hover:bg-rose-700 disabled:opacity-50 transition-colors"
                >
                  {resetLoading ? 'Sending OTP…' : 'Send OTP'}
                </button>
                <button
                  type="button"
                  onClick={closeForgot}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 py-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to sign in
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4" noValidate>
                {resetInfo && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-3.5 py-2.5 rounded-xl flex items-start gap-2">
                    <Smartphone className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{resetInfo}</span>
                  </div>
                )}
                {devOtp && (
                  <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs px-3.5 py-2.5 rounded-xl">
                    <strong>Development mode:</strong> no email/SMS provider is configured, so your OTP is{' '}
                    <span className="font-mono font-bold tracking-[0.2em]">{devOtp}</span> (already filled in below).
                  </div>
                )}
                <div>
                  <label htmlFor="reset-otp" className="text-[12px] font-semibold text-slate-600 block">
                    6-digit OTP
                  </label>
                  <input
                    id="reset-otp"
                    value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="••••••"
                    className={`${inputBase} text-center font-mono text-lg tracking-[0.45em] py-3`}
                  />
                </div>
                <div>
                  <label htmlFor="reset-new-password" className="text-[12px] font-semibold text-slate-600 block">
                    New password
                  </label>
                  <div className="relative">
                    <input
                      id="reset-new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      type={showNewPassword ? 'text' : 'password'}
                      minLength={8}
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      className={`${inputBase} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 mt-[3px] p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="reset-confirm-password" className="text-[12px] font-semibold text-slate-600 block">
                    Confirm new password
                  </label>
                  <input
                    id="reset-confirm-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    type={showNewPassword ? 'text' : 'password'}
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    className={inputBase}
                  />
                </div>
                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 rounded-xl">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="w-full inline-flex items-center justify-center gap-2 bg-rose-600 text-white py-3.5 rounded-xl text-sm font-bold hover:bg-rose-700 disabled:opacity-50 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {resetLoading ? 'Updating password…' : 'Verify OTP & Reset Password'}
                </button>
                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep('request')
                      setResetOtp('')
                      setError(null)
                      setResetInfo(null)
                      setDevOtp(null)
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Change email / mobile
                  </button>
                  <button
                    type="button"
                    onClick={closeForgot}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-700"
                  >
                    Back to sign in
                  </button>
                </div>
              </form>
            )
          ) : (
            <>
              {mode !== 'admin' && (
                <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl mb-5" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'signin'}
                    onClick={() => {
                      setTab('signin')
                      setError(null)
                      setSuccess(null)
                    }}
                    className={`py-2.5 rounded-lg text-[13px] font-semibold transition-colors ${
                      tab === 'signin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'signup'}
                    onClick={() => {
                      setTab('signup')
                      setError(null)
                      setSuccess(null)
                    }}
                    className={`py-2.5 rounded-lg text-[13px] font-semibold transition-colors ${
                      tab === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="auth-email" className="text-[12px] font-semibold text-slate-600 block">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    required
                    autoComplete="email"
                    placeholder={mode === 'admin' ? 'admin@firstlook.in' : 'you@example.com'}
                    className={inputBase}
                  />
                  {mode !== 'admin' && tab === 'signup' && (
                    <p className="text-[11px] text-slate-400 mt-1.5">
                      You will use this email to sign in and receive order updates.
                    </p>
                  )}
                </div>

                {mode !== 'admin' && tab === 'signup' && (
                  <>
                    <div>
                      <label htmlFor="auth-full-name" className="text-[12px] font-semibold text-slate-600 block">
                        Full name
                      </label>
                      <input
                        id="auth-full-name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        autoComplete="name"
                        placeholder="Your name"
                        className={inputBase}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)] gap-3">
                      <div>
                        <label htmlFor="auth-country" className="text-[12px] font-semibold text-slate-600 block">
                          Country
                        </label>
                        <select
                          id="auth-country"
                          value={country.code}
                          onChange={(e) => {
                            setCountry(COUNTRIES.find((c) => c.code === e.target.value) || DEFAULT_COUNTRY)
                            setPhone('')
                          }}
                          autoComplete="country"
                          className={`${inputBase} px-3 appearance-none`}
                        >
                          {COUNTRIES.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.name} ({c.dialCode})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="auth-phone" className="text-[12px] font-semibold text-slate-600 block">
                          Mobile / WhatsApp
                        </label>
                        <div className="mt-1.5 flex items-stretch bg-white border border-slate-200 rounded-xl overflow-hidden focus-within:border-rose-400 focus-within:ring-4 focus-within:ring-rose-500/10 transition-colors">
                          <span className="flex items-center px-3 bg-slate-50 border-r border-slate-200 text-[13px] font-semibold text-slate-500 select-none shrink-0">
                            {country.dialCode}
                          </span>
                          <input
                            id="auth-phone"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, phoneLimits.max))}
                            autoComplete="tel-national"
                            inputMode="tel"
                            maxLength={phoneLimits.max}
                            placeholder={`${phoneLimits.min} digits`}
                            className="flex-1 min-w-0 w-full px-3 py-3 text-sm text-slate-900 outline-none border-0 bg-transparent placeholder:text-slate-400"
                          />
                        </div>
                        <span className="text-[10px] text-slate-400 mt-1 block">
                          {phoneLimits.min === phoneLimits.max
                            ? `${phoneLimits.min} digits for ${country.name}`
                            : `${phoneLimits.min}–${phoneLimits.max} digits for ${country.name}`}
                        </span>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className="text-[12px] font-semibold text-slate-600 block">
                      Password
                    </label>
                    {mode !== 'admin' && tab === 'signin' && (
                      <button
                        type="button"
                        onClick={openForgot}
                        className="text-[12px] font-semibold text-rose-600 hover:text-rose-700"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                      placeholder={tab === 'signup' ? 'At least 8 characters' : 'Your password'}
                      className={`${inputBase} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 mt-[3px] p-1 text-slate-400 hover:text-slate-700 transition-colors"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'admin' && isAuthenticated && !isAdmin && user && (
                  <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs px-3.5 py-2.5 rounded-xl">
                    Signed in as {user.email}. Signing in as admin will switch this browser session.
                  </div>
                )}
                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 rounded-xl">
                    {error}
                  </div>
                )}
                {success && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs px-3.5 py-2.5 rounded-xl">
                    {success}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-rose-600 text-white py-3.5 rounded-xl text-sm font-bold hover:bg-rose-700 disabled:opacity-50 transition-colors shadow-lg shadow-rose-600/20"
                >
                  {loading
                    ? mode === 'admin'
                      ? 'Signing In…'
                      : tab === 'signin'
                        ? 'Signing In…'
                        : 'Creating Account…'
                    : mode === 'admin'
                      ? 'Sign In to Dashboard'
                      : tab === 'signin'
                        ? 'Sign In'
                        : 'Create Account'}
                </button>
              </form>
            </>
          )}
        </div>

        {!forgot && (
          <div className="mt-6 text-center">
            {mode === 'admin' ? (
              <>
                <p className="text-[12px] text-slate-500 mb-3 flex items-center justify-center gap-1.5">
                  <LockKeyhole className="w-3.5 h-3.5" />
                  Use the admin email and password configured on the server.
                </p>
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to store
                </Link>
              </>
            ) : tab === 'signin' ? (
              <p className="text-[13px] text-slate-500">
                New to First Look?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setTab('signup')
                    setError(null)
                    setSuccess(null)
                  }}
                  className="font-semibold text-rose-600 hover:text-rose-700"
                >
                  Create an account
                </button>
              </p>
            ) : (
              <p className="text-[13px] text-slate-500">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setTab('signin')
                    setError(null)
                    setSuccess(null)
                  }}
                  className="font-semibold text-rose-600 hover:text-rose-700"
                >
                  Sign in
                </button>
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

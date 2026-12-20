/**
 * Navbar — modern marketplace header: announcement strip, search, navigation,
 * account/cart actions and a responsive mobile menu. Admin is intentionally
 * not linked anywhere in the storefront (accessible only via /admin URL).
 */
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ShoppingBag, User, Menu, X, LogOut, Search } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useCart } from '@/contexts/CartContext'
import { useBrandLogo } from '@/hooks/useBrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth()
  const { cartCount } = useCart()
  const [mobileMenu, setMobileMenu] = useState(false)
  const [query, setQuery] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  const brandLogo = useBrandLogo()

  const isActive = (path: string) => location.pathname === path
  const accountPath = isAuthenticated ? '/account' : '/auth'

  const navLinks = [
    { l: 'Home', v: '/' },
    { l: 'Collections', v: '/collections' },
    { l: 'Shop All', v: '/shop' },
    { l: 'Track Order', v: '/track' },
    { l: 'Contact', v: '/contact' }
  ]

  const submitSearch = (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop')
    setMobileMenu(false)
  }

  return (
    <header className="sticky top-0 z-50">
      <div className="bg-gradient-to-r from-rose-600 via-pink-600 to-fuchsia-600 text-white text-[11px] sm:text-xs tracking-wide text-center px-3 py-2 font-medium">
        Delivery across Tamil Nadu by weight &amp; district · 7-day easy returns · COD available
      </div>
      <div className="bg-white/95 backdrop-blur-xl border-b border-slate-200 shadow-[0_1px_12px_rgba(15,23,42,0.05)]">
        <div className="max-w-[1440px] mx-auto px-4 md:px-8 h-[68px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-8 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 cursor-pointer group shrink-0" aria-label="First Look Menswear home">
              {brandLogo ? (
                <img
                  src={brandLogo}
                  alt="First Look Menswear logo"
                  className="h-[38px] w-auto max-w-[130px] object-contain"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-extrabold text-[13px] tracking-[0.08em] group-hover:bg-rose-600 transition-colors">
                  FL
                </div>
              )}
              <div className="hidden sm:block leading-none">
                <div className="font-extrabold text-[18px] tracking-tight text-slate-900">FIRST LOOK</div>
                <div className="text-[10px] tracking-[0.18em] text-rose-600 font-semibold mt-0.5">MENSWEAR</div>
              </div>
            </Link>
            <nav className="hidden lg:flex items-center gap-5 xl:gap-7 text-[13.5px] xl:text-[14px] font-medium" aria-label="Primary">
              {navLinks.map((it) => (
                <Link
                  key={it.v}
                  to={it.v}
                  aria-current={isActive(it.v) ? 'page' : undefined}
                  className={`relative py-1.5 transition-colors ${
                    isActive(it.v) ? 'text-rose-600' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {it.l}
                  {isActive(it.v) && (
                    <span className="absolute -bottom-[10px] left-0 right-0 h-[2px] rounded-full bg-rose-600" />
                  )}
                </Link>
              ))}
            </nav>
          </div>

          <form onSubmit={submitSearch} className="hidden md:flex flex-1 max-w-[200px] lg:max-w-[220px] xl:max-w-[340px] 2xl:max-w-[420px] relative" role="search">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search shirts, trousers, jackets…"
              aria-label="Search products"
              className="w-full bg-slate-100 border border-transparent focus:bg-white focus:border-rose-300 rounded-full pl-10 pr-4 py-2.5 text-[13.5px] text-slate-800 outline-none placeholder:text-slate-400 transition-colors"
            />
          </form>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <ThemeToggle />
            <Link
              to={accountPath}
              className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-full text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label={isAuthenticated ? 'My account' : 'Sign in'}
            >
              <User className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="text-[13px] font-medium hidden md:inline">
                {isAuthenticated ? (user?.email?.split('@')[0] || 'Account') : 'Sign In'}
              </span>
            </Link>
            <Link
              to="/cart"
              aria-label={`Shopping bag, ${cartCount} item${cartCount === 1 ? '' : 's'}`}
              className="relative flex items-center gap-2 px-3 py-2 rounded-full text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <ShoppingBag className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="text-[13px] font-medium hidden md:inline">Bag</span>
              {cartCount > 0 && (
                <span className="absolute -top-1 right-0 bg-rose-600 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-bold leading-none">
                  {cartCount}
                </span>
              )}
            </Link>
            {isAuthenticated && (
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
                className="hidden lg:flex w-9 h-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="lg:hidden w-10 h-10 flex items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700"
              onClick={() => setMobileMenu((open) => !open)}
              aria-expanded={mobileMenu}
              aria-controls="mobile-nav"
              aria-label={mobileMenu ? 'Close menu' : 'Open menu'}
            >
              {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenu && (
          <nav id="mobile-nav" aria-label="Mobile" className="lg:hidden bg-white border-t border-slate-100 px-4 pb-4 pt-3 space-y-1 shadow-lg">
            <form onSubmit={submitSearch} className="relative mb-3" role="search">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search products…"
                aria-label="Search products"
                className="w-full bg-slate-100 rounded-full pl-10 pr-4 py-2.5 text-sm outline-none focus:border focus:border-rose-300"
              />
            </form>
            {navLinks.map((it) => (
              <Link
                key={it.v}
                to={it.v}
                onClick={() => setMobileMenu(false)}
                aria-current={isActive(it.v) ? 'page' : undefined}
                className={`block py-3 text-[14px] font-medium border-b border-slate-100 ${
                  isActive(it.v) ? 'text-rose-600' : 'text-slate-700'
                }`}
              >
                {it.l}
              </Link>
            ))}
            <Link
              to={accountPath}
              onClick={() => setMobileMenu(false)}
              className="block py-3 text-[14px] font-medium text-slate-700 border-b border-slate-100"
            >
              {isAuthenticated ? `My Account${user?.email ? ` (${user.email})` : ''}` : 'Sign In / Create Account'}
            </Link>
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  logout()
                  setMobileMenu(false)
                }}
                className="flex items-center gap-2 w-full text-left py-3 text-[14px] font-medium text-slate-500"
              >
                <LogOut className="w-4 h-4" /> Sign out
              </button>
            )}
          </nav>
        )}
      </div>
    </header>
  )
}

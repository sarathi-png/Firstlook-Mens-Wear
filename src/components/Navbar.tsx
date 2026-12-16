/**
 * Navbar — sticky header with cart count, auth, admin entry, and mobile menu.
 */
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ShoppingBag, User, Menu, X, LogOut, Shield } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useCart } from '@/contexts/CartContext'
import { useBrandLogo } from '@/hooks/useBrandLogo'

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth()
  const { cartCount } = useCart()
  const [mobileMenu, setMobileMenu] = useState(false)
  const location = useLocation()
  const brandLogo = useBrandLogo()

  const isActive = (path: string) => location.pathname === path
  const accountPath = isAuthenticated ? '/account' : '/auth'

  const navLinks = [
    { l: 'Home', v: '/' },
    { l: 'Collections', v: '/collections' },
    { l: 'Shop All', v: '/shop' },
    { l: 'Contact', v: '/contact' }
  ]

  return (
    <header className="sticky top-0 z-40 bg-[#080808]/80 backdrop-blur-xl border-b border-white/[0.06]">
      <div className="max-w-[1440px] mx-auto px-4 md:px-8 h-[64px] flex items-center justify-between">
        <div className="flex items-center gap-10">
          <Link to="/" className="flex items-center gap-3 cursor-pointer group" aria-label="First Look Menswear home">
            {brandLogo ? (
              <img
                src={brandLogo}
                alt="First Look Menswear logo"
                className="h-[36px] w-auto max-w-[130px] object-contain"
              />
            ) : (
              <div className="w-[36px] h-[36px] bg-white text-black flex items-center justify-center font-bold text-[11px] tracking-[0.14em] group-hover:bg-[#C6A66B] transition-colors">
                FL
              </div>
            )}
            <div className="hidden sm:block leading-none">
              <div className="bebas text-[22px] tracking-[0.16em] leading-none">FIRST LOOK</div>
              <div className="text-[9px] tracking-[0.22em] text-[#A1A1A1] -mt-1">MENSWEAR · SENDURAI</div>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-[12.5px] tracking-[0.04em]" aria-label="Primary">
            {navLinks.map((it) => (
              <Link
                key={it.v}
                to={it.v}
                aria-current={isActive(it.v) ? 'page' : undefined}
                className={`relative py-1 transition-colors ${isActive(it.v) ? 'text-white' : 'text-[#A1A1A1] hover:text-white'}`}
              >
                {it.l}
                {isActive(it.v) && (
                  <div className="absolute -bottom-1 left-0 right-0 h-[1px] bg-white" />
                )}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to={accountPath}
            aria-label={isAuthenticated ? 'My account' : 'Sign in'}
            className="w-9 h-9 bg-white/[0.06] border border-white/[0.08] flex items-center justify-center hover:bg-white hover:text-black hover:border-white transition-all group"
          >
            <User className="w-[15px] h-[15px] text-[#A1A1A1] group-hover:text-black" />
          </Link>
          <Link
            to="/cart"
            aria-label={`Shopping bag, ${cartCount} item${cartCount === 1 ? '' : 's'}`}
            className="relative w-9 h-9 bg-white/[0.06] border border-white/[0.08] flex items-center justify-center hover:bg-white hover:text-black hover:border-white transition-all group"
          >
            <ShoppingBag className="w-[15px] h-[15px] text-[#A1A1A1] group-hover:text-black" />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-[#C6A66B] text-black text-[10px] min-w-[18px] h-[18px] px-1 flex items-center justify-center font-bold leading-none">
                {cartCount}
              </span>
            )}
          </Link>
          {isAuthenticated && isAdmin && (
            <>
              <Link
                to="/admin"
                className="hidden sm:inline-flex bg-white text-black px-3.5 py-2 text-[11px] tracking-[0.08em] font-medium hover:bg-[#E4C284] transition-colors"
              >
                ADMIN
              </Link>
              <button
                type="button"
                onClick={logout}
                className="hidden md:flex items-center gap-1.5 bg-[#C6A66B]/10 border border-[#C6A66B]/20 text-[#C6A66B] px-3 py-2 text-[11px] hover:bg-[#C6A66B] hover:text-black transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign out
              </button>
            </>
          )}
          <button
            type="button"
            className="md:hidden w-9 h-9 flex items-center justify-center border border-white/[0.08] bg-white/[0.06]"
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
        <nav id="mobile-nav" aria-label="Mobile" className="md:hidden bg-[#0F0F0F] border-t border-white/[0.06] overflow-hidden">
          <div className="px-4 py-3 space-y-1">
            {navLinks.map((it) => (
              <Link
                key={it.v}
                to={it.v}
                onClick={() => setMobileMenu(false)}
                aria-current={isActive(it.v) ? 'page' : undefined}
                className={`block py-3 text-[13px] border-b border-white/[0.06] transition-colors hover:text-white ${
                  isActive(it.v) ? 'text-white' : 'text-[#A1A1A1]'
                }`}
              >
                {it.l}
              </Link>
            ))}
            <Link
              to={accountPath}
              onClick={() => setMobileMenu(false)}
              className="block py-3 text-[13px] text-[#A1A1A1] hover:text-white border-b border-white/[0.06]"
            >
              {isAuthenticated ? `My Account${user?.email ? ` (${user.email})` : ''}` : 'Sign In'}
            </Link>
            {isAuthenticated && isAdmin ? (
              <>
                <Link
                  to="/admin"
                  onClick={() => setMobileMenu(false)}
                  className="flex items-center gap-2 py-3 text-[13px] text-[#C6A66B] border-b border-white/[0.06]"
                >
                  <Shield className="w-4 h-4" /> Admin Dashboard
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout()
                    setMobileMenu(false)
                  }}
                  className="flex items-center gap-2 w-full text-left py-3 text-[13px] text-[#A1A1A1] hover:text-white"
                >
                  <LogOut className="w-4 h-4" /> Sign out
                </button>
              </>
            ) : (
              <Link
                to="/auth?mode=admin"
                onClick={() => setMobileMenu(false)}
                className="flex items-center gap-2 py-3 text-[13px] text-[#A1A1A1] hover:text-white"
              >
                <Shield className="w-4 h-4" /> Admin Sign In
              </Link>
            )}
          </div>
        </nav>
      )}
    </header>
  )
}

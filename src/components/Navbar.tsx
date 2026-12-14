/**
 * Navbar — sticky header with cart count, auth, and admin entry.
 */
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ShoppingBag,
  User,
  Menu,
  X,
  Search,
  LogOut,
  Eye
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useCart } from '@/contexts/CartContext'

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth()
  const { cartCount } = useCart()
  const [mobileMenu, setMobileMenu] = useState(false)
  const location = useLocation()

  const isActive = (path: string) => location.pathname === path

  return (
    <header className="sticky top-0 z-40 bg-[#080808]/80 backdrop-blur-xl border-b border-white/[0.06]">
      <div className="max-w-[1440px] mx-auto px-4 md:px-8 h-[64px] flex items-center justify-between">
        <div className="flex items-center gap-10">
          <Link
            to="/"
            className="flex items-center gap-3 cursor-pointer group"
          >
            <div className="w-[36px] h-[36px] bg-white text-black flex items-center justify-center font-bold text-[11px] tracking-[0.14em] group-hover:bg-[#C6A66B] transition-colors">
              FL
            </div>
            <div className="hidden sm:block leading-none">
              <div className="bebas text-[22px] tracking-[0.16em] leading-none">FIRST LOOK</div>
              <div className="text-[9px] tracking-[0.22em] text-[#A1A1A1] -mt-1">MENSWEAR · SENDURAI</div>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-[12.5px] tracking-[0.04em]">
            {[
              { l: 'Home', v: '/' },
              { l: 'Collections', v: '/collections' },
              { l: 'Shop All', v: '/shop' },
              { l: 'Contact', v: '/contact' }
            ].map((it) => (
              <Link
                key={it.v}
                to={it.v}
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
          <Link to="/auth" className="w-9 h-9 bg-white/[0.06] border border-white/[0.08] flex items-center justify-center hover:bg-white hover:text-black hover:border-white transition-all group">
            <User className="w-[15px] h-[15px] text-[#A1A1A1] group-hover:text-black" />
          </Link>
          <Link to="/cart" className="relative w-9 h-9 bg-white/[0.06] border border-white/[0.08] flex items-center justify-center hover:bg-white hover:text-black hover:border-white transition-all group">
            <ShoppingBag className="w-[15px] h-[15px] text-[#A1A1A1] group-hover:text-black" />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-[#C6A66B] text-black text-[10px] min-w-[18px] h-[18px] px-1 flex items-center justify-center font-bold leading-none">
                {cartCount}
              </span>
            )}
          </Link>
          {isAuthenticated && isAdmin ? (
            <>
              <Link to="/admin" className="bg-white text-black px-3.5 py-2 text-[11px] tracking-[0.08em] font-medium hover:bg-[#E4C284] transition-colors">
                ADMIN
              </Link>
              <button
                onClick={logout}
                className="hidden md:flex items-center gap-1.5 bg-[#C6A66B]/10 border border-[#C6A66B]/20 text-[#C6A66B] px-3 py-2 text-[11px] hover:bg-[#C6A66B] hover:text-black transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign out
              </button>
            </>
          ) : (
            <button className="md:hidden w-9 h-9 flex items-center justify-center" onClick={() => setMobileMenu(!mobileMenu)}>
              {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}
        </div>
      </div>
      {mobileMenu && (
        <div className="md:hidden bg-[#0F0F0F] border-t border-white/[0.06] overflow-hidden">
          <div className="px-4 py-5 space-y-1">
            {[
              { l: 'Home', v: '/' },
              { l: 'Collections', v: '/collections' },
              { l: 'Shop All', v: '/shop' },
              { l: 'Contact', v: '/contact' },
              { l: 'My Account', v: '/account' },
              { l: 'Admin Dashboard', v: '/admin/login' }
            ].map((it) => (
              <button
                key={it.l}
                onClick={() => {
                  setMobileMenu(false)
                }}
                className="flex justify-between items-center w-full text-left py-3 text-[13px] text-[#A1A1A1] hover:text-white border-b border-white/[0.06] last:border-0"
              >
                {it.l}
                <Eye className="w-4 h-4 opacity-40" />
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  )
}

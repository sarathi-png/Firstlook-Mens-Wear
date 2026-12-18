/**
 * Home — First Look Menswear 3D showroom landing page.
 *
 * Implements the supplied `stitch_3d_textile_shop_landing_page` design:
 * a single-screen dark-luxury studio (#080808 / #C6A66B) with a floating
 * glass-pill header, Bebas Neue editorial headline, two pill CTAs and an
 * interactive mannequin layer. The header is wired to the real cart/auth
 * state; the global Navbar/Footer are hidden for this route in App.tsx so
 * the landing page stays a single immersive screen as designed.
 */
import { Suspense, lazy, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, ShoppingBag, User, X } from 'lucide-react'
const ShowroomStage = lazy(() =>
  import('@/components/ThreeShowroom').then((m) => ({ default: m.ShowroomStage }))
)
import { SeaWavesEffect } from '@/components/SeaWavesEffect'
import { useAuth } from '@/contexts/AuthContext'
import { useCart } from '@/contexts/CartContext'
import { useBrandLogo } from '@/hooks/useBrandLogo'

const NAV_ITEMS = [
  { label: 'Home', href: '/' },
  { label: 'Collections', href: '/collections' },
  { label: 'Shop', href: '/shop' },
  { label: 'Contact', href: '/contact' },
] as const

export default function Home() {
  const { cartCount } = useCart()
  const { isAuthenticated } = useAuth()
  const { pathname } = useLocation()
  const brandLogo = useBrandLogo()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const accountHref = isAuthenticated ? '/account' : '/auth'

  return (
    <div className="min-h-[100svh] overflow-x-hidden bg-[#080808] text-white selection:bg-[#C6A66B]/25 selection:text-white">
      {/* Floating glass-pill navigation */}
      <header className="animate-nav-enter pointer-events-none fixed inset-x-0 top-0 z-50 px-4 pt-4 md:px-12 md:pt-6">
        <div className="hud-glass pointer-events-auto relative mx-auto flex max-w-[1400px] items-center justify-between gap-4 rounded-[9999px] border border-[#2A2A2E] px-4 py-2 md:gap-12 md:px-12 md:py-4">
          <Link
            to="/"
            aria-label="First Look Menswear — home"
            className="group flex items-center gap-3 rounded-[9999px] focus-visible:outline-2 focus-visible:outline-[#C6A66B]"
          >
            {brandLogo ? (
              <img
                src={brandLogo}
                alt="First Look Menswear logo"
                className="h-9 w-auto max-w-[120px] object-contain"
              />
            ) : (
              <span className="font-display flex h-9 w-9 items-center justify-center rounded-[9999px] border border-[#C6A66B]/70 bg-[#121214]/80 text-[17px] text-[#C6A66B] transition-colors duration-200 group-hover:bg-[#C6A66B] group-hover:text-[#080808]">
                FL
              </span>
            )}
            <span className="flex flex-col leading-none">
              <span className="font-display text-[17px] tracking-[0.04em] text-white">FIRST LOOK.</span>
              <span className="font-label text-label-micro uppercase text-[#A1A1A1]">MENSWEAR</span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-6 md:flex lg:gap-8 xl:gap-12">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`text-[14px] font-medium transition-colors duration-200 hover:text-[#C6A66B] focus-visible:outline-2 focus-visible:outline-[#C6A66B] ${active ? 'text-white' : 'text-[#A1A1A1]'}`}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>

          <div className="flex items-center gap-2 md:gap-4">
            <Link
              to={accountHref}
              aria-label={isAuthenticated ? 'Account' : 'Sign in'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[9999px] border border-[#2A2A2E] bg-[#121214]/70 text-white transition-colors duration-200 hover:border-[#C6A66B] hover:text-[#C6A66B] focus-visible:outline-2 focus-visible:outline-[#C6A66B]"
            >
              <User className="h-5 w-5" aria-hidden="true" />
            </Link>
            <Link
              to="/cart"
              aria-label={`Shopping bag, ${cartCount} item${cartCount === 1 ? '' : 's'}`}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-[9999px] border border-[#2A2A2E] bg-[#121214]/70 text-white transition-colors duration-200 hover:border-[#C6A66B] hover:text-[#C6A66B] focus-visible:outline-2 focus-visible:outline-[#C6A66B]"
            >
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              <span className="font-label text-label-micro absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-[9999px] bg-[#C6A66B] px-1 tabular-nums text-[#080808]">
                {cartCount}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[9999px] border border-[#2A2A2E] bg-[#121214]/70 text-white transition-colors duration-200 hover:border-[#C6A66B] hover:text-[#C6A66B] focus-visible:outline-2 focus-visible:outline-[#C6A66B] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>

          {mobileMenuOpen && (
            <nav
              aria-label="Mobile"
              className="hud-glass absolute inset-x-0 top-full mt-3 rounded-[20px] border border-[#2A2A2E] p-2 md:hidden"
            >
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={pathname === item.href ? 'page' : undefined}
                  className={`block rounded-[12px] px-4 py-3 text-[14px] font-medium transition-colors hover:bg-white/5 hover:text-[#C6A66B] focus-visible:outline-2 focus-visible:outline-[#C6A66B] ${pathname === item.href ? 'text-white' : 'text-[#A1A1A1]'}`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </header>

      {/* Single-screen 3D showroom stage */}
      <section
        id="firstlook-3d-stage"
        aria-label="First Look 3D menswear showroom"
        className="relative flex min-h-[100svh] w-full items-center overflow-hidden bg-[#080808]"
      >
        <Suspense fallback={<div className="absolute inset-0 bg-[#080808]" aria-hidden="true" />}>
          <ShowroomStage />
        </Suspense>

        {/* Sea waves mouse-tracking ripple effect */}
        <SeaWavesEffect />

        <div className="pointer-events-none relative z-30 mx-auto w-full max-w-[1400px] px-4 pb-24 pt-32 md:px-12 md:pb-28">
          <div className="animate-hero-enter pointer-events-auto flex max-w-[600px] flex-col items-start gap-4 md:gap-6">
            <p className="font-label text-label-hud uppercase text-[#C6A66B]">
              First Look / Contemporary Menswear
            </p>

            <h1 className="font-display text-balance text-[32px] uppercase leading-[34px] tracking-[0.02em] text-white sm:text-[44px] sm:leading-[48px] lg:text-[88px] lg:leading-[84px]">
              <span className="block">Own your</span>
              <span className="block text-[#C6A66B]">first impression.</span>
            </h1>

            <p className="font-body max-w-[420px] text-pretty text-[15px] leading-6 text-[#A1A1A1] md:text-[17px] md:leading-[27px] lg:max-w-md">
              Contemporary menswear. Distinctive style. A sharper expression of who you are.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2 md:gap-4">
              <Link
                to="/shop"
                className="font-label text-label-hud inline-flex items-center justify-center rounded-[9999px] bg-[#C6A66B] px-7 py-3.5 uppercase text-[#080808] transition-all duration-200 hover:scale-[1.02] hover:bg-[#E4C284] focus-visible:outline-2 focus-visible:outline-[#C6A66B] focus-visible:outline-offset-2 active:scale-[0.98]"
              >
                Shop now
              </Link>
              <Link
                to="/collections"
                className="font-label text-label-hud inline-flex items-center justify-center rounded-[9999px] border-2 border-[#C6A66B]/50 bg-[#121214]/60 px-8 py-3.5 uppercase text-white backdrop-blur-md shadow-[0_0_20px_rgba(198,166,107,0.15)] transition-all duration-200 hover:border-[#C6A66B] hover:bg-[#121214]/80 hover:text-[#C6A66B] hover:shadow-[0_0_30px_rgba(198,166,107,0.35)] focus-visible:outline-2 focus-visible:outline-[#C6A66B] focus-visible:outline-offset-2 active:scale-[0.98]"
              >
                Explore collection
              </Link>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center md:bottom-6" aria-hidden="true">
          <div className="hud-glass flex items-center gap-2 rounded-[9999px] border border-[#2A2A2E] px-6 py-2 md:px-12">
            <span className="font-display text-[16px] leading-none text-[#C6A66B]">360</span>
            <span className="font-label text-label-micro uppercase text-[#A1A1A1]">Drag to rotate garment</span>
          </div>
        </div>
      </section>
    </div>
  )
}

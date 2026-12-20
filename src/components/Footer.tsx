/**
 * Footer — clean marketplace footer with working store links and store info.
 * Admin portal is intentionally not linked here (access via /admin only).
 */
import { Link } from 'react-router-dom'
import { Truck, RefreshCw, ShieldCheck, Award, MapPin, Phone, Mail } from 'lucide-react'
import { useBrandLogo } from '@/hooks/useBrandLogo'
import { useStoreContact } from '@/hooks/useStoreContact'

export function Footer() {
  const brandLogo = useBrandLogo()
  const { contact } = useStoreContact()

  return (
    <footer className="bg-white border-t border-slate-200 mt-16">
      <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-12">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-10">
          <div>
            <div className="flex items-center gap-3">
              {brandLogo ? (
                <img
                  src={brandLogo}
                  alt="First Look Menswear logo"
                  className="h-9 w-auto max-w-[120px] object-contain"
                />
              ) : (
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-extrabold text-[11px] tracking-[0.08em]">
                  FL
                </div>
              )}
              <div>
                <div className="font-extrabold text-[17px] tracking-tight text-slate-900 leading-none">FIRST LOOK</div>
                <div className="text-[10px] tracking-[0.18em] text-rose-600 font-semibold mt-0.5">MENSWEAR</div>
              </div>
            </div>
            <p className="text-[13px] text-slate-500 mt-4 leading-relaxed max-w-[320px]">
              Contemporary menswear made for everyday confidence — sharp fits, honest fabrics and
              styles that keep up with you.
            </p>
            <div className="text-[11px] tracking-[0.08em] text-slate-400 mt-3 font-medium">SENDURAI · TAMIL NADU · INDIA</div>
            <div className="flex gap-4 mt-4 text-slate-400">
              <Truck className="w-4 h-4" aria-label="Fast dispatch" />
              <RefreshCw className="w-4 h-4" aria-label="7-day returns" />
              <ShieldCheck className="w-4 h-4" aria-label="Secure checkout" />
              <Award className="w-4 h-4" aria-label="Quality assured" />
            </div>
          </div>
          <div>
            <div className="text-[12px] tracking-[0.12em] text-slate-900 mb-4 font-bold">SHOP</div>
            <div className="space-y-2.5 text-[13px] text-slate-500">
              <Link to="/collections" className="block hover:text-rose-600 transition-colors">Collections</Link>
              <Link to="/shop" className="block hover:text-rose-600 transition-colors">Shop All</Link>
              <Link to="/shop?flag=New%20Arrival" className="block hover:text-rose-600 transition-colors">New Arrivals</Link>
              <Link to="/shop?flag=Trending" className="block hover:text-rose-600 transition-colors">Trending Now</Link>
              <Link to="/shop?category=Leather%20Jackets" className="block hover:text-rose-600 transition-colors">Leather Jackets</Link>
            </div>
          </div>
          <div>
            <div className="text-[12px] tracking-[0.12em] text-slate-900 mb-4 font-bold">SUPPORT</div>
            <div className="space-y-2.5 text-[13px] text-slate-500">
              <Link to="/contact" className="block hover:text-rose-600 transition-colors">Contact &amp; Store</Link>
              <Link to="/track" className="block hover:text-rose-600 transition-colors">Track Order</Link>
              <Link to="/account" className="block hover:text-rose-600 transition-colors">My Account &amp; Orders</Link>
              <Link to="/cart" className="block hover:text-rose-600 transition-colors">Shopping Bag</Link>
              <Link to="/auth?mode=forgot" className="block hover:text-rose-600 transition-colors">Reset Password</Link>
            </div>
          </div>
          <div>
            <div className="text-[12px] tracking-[0.12em] text-slate-900 mb-4 font-bold">VISIT US</div>
            <div className="text-[13px] text-slate-500 leading-relaxed">
              <span className="flex items-start gap-2">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
                <span>
                  First Look Menswear
                  <br />
                  Main Bazaar Road, Sendurai
                  <br />
                  Ariyalur District, TN 621714
                </span>
              </span>
            </div>
            {(contact.mobile || contact.email) && (
              <div className="text-[13px] text-slate-500 mt-3 space-y-1.5">
                {contact.mobile && (
                  <a
                    href={`tel:${contact.mobile.replace(/[^+0-9]/g, '')}`}
                    className="flex items-center gap-2 hover:text-rose-600 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                    <span>{contact.mobile}</span>
                  </a>
                )}
                {contact.email && (
                  <a
                    href={`mailto:${contact.email}`}
                    className="flex items-center gap-2 hover:text-rose-600 transition-colors break-all"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                    <span>{contact.email}</span>
                  </a>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2 mt-4">
              <Link
                to="/contact"
                className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-full text-xs font-medium text-slate-700 transition-colors"
              >
                <MapPin className="w-3 h-3" /> Store &amp; Inquiries
              </Link>
              <Link
                to="/track"
                className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-full text-xs font-medium text-slate-700 transition-colors"
              >
                <Truck className="w-3 h-3" /> Track Order
              </Link>
              <Link
                to="/account"
                className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-full text-xs font-medium text-slate-700 transition-colors"
              >
                My Orders
              </Link>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-100 mt-10 pt-5 flex flex-wrap justify-between gap-3 text-[11px] tracking-[0.04em] text-slate-400">
          <span>© {new Date().getFullYear()} FIRST LOOK MENSWEAR — SENDURAI, TAMIL NADU</span>
          <span className="flex gap-5">
            <Link to="/collections" className="hover:text-rose-600">Collections</Link>
            <Link to="/shop" className="hover:text-rose-600">Shop</Link>
            <Link to="/track" className="hover:text-rose-600">Track Order</Link>
            <Link to="/contact" className="hover:text-rose-600">Contact</Link>
          </span>
        </div>
      </div>
    </footer>
  )
}

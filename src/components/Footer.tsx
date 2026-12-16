/**
 * Footer — editorial, with working store links and store info.
 */
import { Link } from 'react-router-dom'
import { Truck, RefreshCw, ShieldCheck, Award, MapPin } from 'lucide-react'
import { useBrandLogo } from '@/hooks/useBrandLogo'

export function Footer() {
  const brandLogo = useBrandLogo()

  return (
    <footer className="bg-[#0A0A0A] border-t border-white/[0.06] mt-12">
      <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-10">
        <div className="grid md:grid-cols-4 gap-10">
          <div>
            <div className="flex items-center gap-3">
              {brandLogo ? (
                <img
                  src={brandLogo}
                  alt="First Look Menswear logo"
                  className="h-8 w-auto max-w-[120px] object-contain"
                />
              ) : (
                <div className="w-8 h-8 bg-white text-black flex items-center justify-center font-bold text-[11px] tracking-[0.12em]">
                  FL
                </div>
              )}
              <span className="bebas text-[18px] tracking-[0.12em]">FIRST LOOK</span>
              <span className="text-[10px] tracking-[0.16em] text-white/40 border-l border-white/10 pl-3 ml-1">
                MENSWEAR
              </span>
            </div>
            <p className="text-[12.5px] text-[#A1A1A1] mt-4 leading-relaxed max-w-[320px]">
              Confident, sharp and understated. Dark luxury editorial fashion with modern streetwear restraint.
            </p>
            <div className="text-[11px] tracking-[0.08em] text-white/40 mt-3">SENDURAI · TAMIL NADU · INDIA</div>
            <div className="flex gap-4 mt-4 text-white/40">
              <Truck className="w-4 h-4" aria-label="Fast dispatch" />
              <RefreshCw className="w-4 h-4" aria-label="7-day returns" />
              <ShieldCheck className="w-4 h-4" aria-label="Secure checkout" />
              <Award className="w-4 h-4" aria-label="Quality assured" />
            </div>
          </div>
          <div>
            <div className="text-[11px] tracking-[0.14em] text-white mb-4">SHOP</div>
            <div className="space-y-2.5 text-[12.5px] text-[#A1A1A1]">
              <Link to="/collections" className="block hover:text-white cursor-pointer transition-colors">
                Collections
              </Link>
              <Link to="/shop" className="block hover:text-white cursor-pointer transition-colors">
                Shop All
              </Link>
              <Link
                to="/shop?flag=New%20Arrival"
                className="block hover:text-white cursor-pointer transition-colors"
              >
                New Arrivals
              </Link>
              <Link to="/shop?flag=Trending" className="block hover:text-white cursor-pointer transition-colors">
                Trending
              </Link>
            </div>
          </div>
          <div>
            <div className="text-[11px] tracking-[0.14em] text-white mb-4">SUPPORT</div>
            <div className="space-y-2.5 text-[12.5px] text-[#A1A1A1]">
              <Link to="/contact" className="block hover:text-white cursor-pointer transition-colors">
                Contact & Store
              </Link>
              <Link to="/account" className="block hover:text-white cursor-pointer transition-colors">
                My Account & Orders
              </Link>
              <Link to="/cart" className="block hover:text-white cursor-pointer transition-colors">
                Shopping Bag
              </Link>
              <Link to="/auth?mode=admin" className="block hover:text-white cursor-pointer transition-colors">
                Admin Portal
              </Link>
            </div>
          </div>
          <div>
            <div className="text-[11px] tracking-[0.14em] text-white mb-4">VISIT</div>
            <div className="text-[12.5px] text-[#A1A1A1] leading-relaxed">
              <span className="flex items-start gap-2">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-[#C6A66B]" />
                <span>
                  First Look Menswear
                  <br />
                  Main Bazaar Road, Sendurai
                  <br />
                  Ariyalur District, TN 621714
                </span>
              </span>
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <Link
                to="/contact"
                className="flex items-center gap-1.5 bg-[#1C1C1C] border border-[#292929] px-3 py-1.5 text-xs hover:border-white/30 transition-colors"
              >
                <MapPin className="w-3 h-3" /> Store & Inquiries
              </Link>
              <Link
                to="/account"
                className="flex items-center gap-1.5 bg-[#1C1C1C] border border-[#292929] px-3 py-1.5 text-xs hover:border-white/30 transition-colors"
              >
                My Orders
              </Link>
            </div>
          </div>
        </div>
        <div className="border-t border-white/[0.06] mt-10 pt-5 flex flex-wrap justify-between gap-3 text-[11px] tracking-[0.06em] text-white/40">
          <span>© {new Date().getFullYear()} FIRST LOOK MENSWEAR — SENDURAI, TAMIL NADU</span>
          <span className="flex gap-5">
            <Link to="/collections" className="hover:text-white">
              Collections
            </Link>
            <Link to="/shop" className="hover:text-white">
              Shop
            </Link>
            <Link to="/contact" className="hover:text-white">
              Contact
            </Link>
          </span>
        </div>
      </div>
    </footer>
  )
}

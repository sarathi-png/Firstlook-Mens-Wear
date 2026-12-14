/**
 * Footer — editorial, with legal links and store info.
 */
import { Link } from 'react-router-dom'
import { Truck, RefreshCw, ShieldCheck, Award, Phone, Instagram, MapPin } from 'lucide-react'

export function Footer() {
  return (
    <footer className="bg-[#0A0A0A] border-t border-white/[0.06] mt-12">
      <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-10">
        <div className="grid md:grid-cols-4 gap-10">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-white text-black flex items-center justify-center font-bold text-[11px] tracking-[0.12em]">FL</div>
              <span className="bebas text-[18px] tracking-[0.12em]">FIRST LOOK</span>
              <span className="text-[10px] tracking-[0.16em] text-white/40 border-l border-white/10 pl-3 ml-1">MENSWEAR</span>
            </div>
            <p className="text-[12.5px] text-[#A1A1A1] mt-4 leading-relaxed max-w-[320px]">
              Confident, sharp and understated. Dark luxury editorial fashion with modern streetwear restraint.
            </p>
            <div className="text-[11px] tracking-[0.08em] text-white/40 mt-3">SENDURAI · TAMIL NADU · INDIA</div>
          </div>
          <div>
            <div className="text-[11px] tracking-[0.14em] text-white mb-4">SHOP</div>
            <div className="space-y-2.5 text-[12.5px] text-[#A1A1A1]">
              <Link to="/collections" className="hover:text-white cursor-pointer transition-colors">Collections</Link>
              <Link to="/shop" className="hover:text-white cursor-pointer transition-colors">Shop All</Link>
              <div className="hover:text-white cursor-pointer transition-colors">New Arrivals</div>
              <div className="hover:text-white cursor-pointer transition-colors">Trending</div>
            </div>
          </div>
          <div>
            <div className="text-[11px] tracking-[0.14em] text-white mb-4">SUPPORT</div>
            <div className="space-y-2.5 text-[12.5px] text-[#A1A1A1]">
              <Link to="/contact" className="hover:text-white cursor-pointer transition-colors">Contact & Store</Link>
              <a href="/shipping" className="hover:text-white cursor-pointer transition-colors">Shipping & Returns</a>
              <a href="/size-guide" className="hover:text-white cursor-pointer transition-colors">Size Guide</a>
              <a href="/faqs" className="hover:text-white cursor-pointer transition-colors">FAQs</a>
            </div>
          </div>
          <div>
            <div className="text-[11px] tracking-[0.14em] text-white mb-4">VISIT</div>
            <div className="text-[12.5px] text-[#A1A1A1] leading-relaxed">
              First Look Menswear<br />
              Main Bazaar Road, Sendurai<br />
              Ariyalur District, TN 621714<br />
              <span className="text-white/60">+91 XXXXX XXXXX</span>
            </div>
            <div className="flex gap-2 mt-4">
              <a href="https://wa.me/91XXXXXXXXXX" className="flex items-center gap-1.5 bg-[#25D366] text-white px-3 py-1.5 text-xs">
                <Phone className="w-3 h-3" /> WhatsApp Store
              </a>
              <a href="https://instagram.com/firstlookmenswear" className="flex items-center gap-1.5 bg-[#1C1C1C] border border-[#292929] px-3 py-1.5 text-xs">
                <Instagram className="w-3 h-3" /> Instagram
              </a>
            </div>
          </div>
        </div>
        <div className="border-t border-white/[0.06] mt-10 pt-5 flex flex-wrap justify-between gap-3 text-[11px] tracking-[0.06em] text-white/40">
          <span>© {new Date().getFullYear()} FIRST LOOK MENSWEAR — SENDURAI, TAMIL NADU</span>
          <span className="flex gap-5">
            <a href="/privacy" className="hover:text-white cursor-pointer">Privacy</a>
            <a href="/terms" className="hover:text-white cursor-pointer">Terms</a>
            <a href="/shipping" className="hover:text-white cursor-pointer">Shipping</a>
          </span>
        </div>
      </div>
    </footer>
  )
}

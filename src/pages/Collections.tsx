/**
 * Collections page — curated capsules with working links into the shop.
 */
import { Link } from 'react-router-dom'
import { ArrowRight, Layers } from 'lucide-react'
import { useProducts } from '@/hooks/useProducts'
import { normalizeCategory } from '@/lib/catalog'

const CAPSULES = [
  {
    id: 'casual',
    category: 'Casual Wear',
    label: 'CASUAL WEAR',
    accent: 'CAPSULE 01',
    image: 'https://images.unsplash.com/photo-1488161628813-04466f872be2?w=900&auto=format&fit=crop&q=80',
    desc: 'Textured overshirts, relaxed layers, and effortless weekend silhouettes.'
  },
  {
    id: 'shirts',
    category: 'Shirts',
    label: 'SHIRTS',
    accent: 'CAPSULE 02',
    image: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=900&auto=format&fit=crop&q=80',
    desc: 'Crisp poplin, breathable linen, and mandarin-collar tailored shirts.'
  },
  {
    id: 'tshirts',
    category: 'T-Shirts',
    label: 'T-SHIRTS',
    accent: 'CAPSULE 03',
    image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=900&auto=format&fit=crop&q=80',
    desc: 'Heavyweight combed cotton crewnecks and boxy streetwear staples.'
  },
  {
    id: 'jeans',
    category: 'Jeans & Trousers',
    label: 'JEANS & TROUSERS',
    accent: 'CAPSULE 04',
    image: 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=900&auto=format&fit=crop&q=80',
    desc: 'Tailored pleated trousers, straight-fit denim, and structured chinos.'
  },
  {
    id: 'jackets',
    category: 'Leather Jackets',
    label: 'LEATHER JACKETS',
    accent: 'CAPSULE 05',
    image: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=900&auto=format&fit=crop&q=80',
    desc: 'Statement outerwear with clean lines and premium finishes.'
  }
] as const

export default function Collections() {
  const { products, loading } = useProducts()

  const countFor = (category: string) => {
    if (!products) return null
    return products.filter(
      (p) => normalizeCategory(p.category) === normalizeCategory(category)
    ).length
  }

  return (
    <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-8 md:py-10">
      <div className="bg-gradient-to-br from-[#0b0f1a] via-[#151b2b] to-[#3b0d1a] text-white rounded-3xl p-6 sm:p-10 relative overflow-hidden">
        <div className="absolute inset-0 opacity-25 bg-[radial-gradient(circle_at_85%_20%,#fb7185,transparent_55%)]" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 bg-white/10 border border-white/15 px-3 py-1.5 rounded-full text-[11px] font-semibold tracking-wide uppercase">
            <Layers className="w-3.5 h-3.5 text-amber-300" /> Curated Capsules · 2026
          </span>
          <h1 className="text-[30px] sm:text-[40px] font-extrabold tracking-tight leading-tight mt-4">
            Explore Collections
          </h1>
          <p className="text-slate-300 text-sm mt-2 max-w-[600px] leading-relaxed">
            Signature menswear pillars built for structured silhouettes, clean lines, and everyday presence.
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4 md:gap-6 mt-6">
        {CAPSULES.map((c) => {
          const count = countFor(c.category)
          const href = `/shop?category=${encodeURIComponent(c.category)}`
          return (
            <Link
              key={c.id}
              to={href}
              className="group relative block rounded-3xl overflow-hidden border border-slate-200/80 bg-[#0b0f1a] focus-visible:outline-2 focus-visible:outline-rose-500"
            >
              <div className="aspect-[16/10] overflow-hidden">
                <img
                  src={c.image}
                  alt={c.label}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#020617] via-[#020617]/35 to-transparent" />
              </div>
              <div className="absolute bottom-0 p-5 sm:p-7 w-full">
                <div className="text-[11px] tracking-[0.14em] text-rose-300 font-semibold">
                  {c.accent}
                  {count !== null ? ` · ${count} ${count === 1 ? 'PIECE' : 'PIECES'}` : ''}
                  {loading ? ' · LOADING…' : ''}
                </div>
                <div className="text-[24px] sm:text-[30px] font-extrabold leading-tight mt-1 text-white group-hover:text-rose-200 transition-colors">
                  {c.label}
                </div>
                <div className="text-[13px] text-slate-300 mt-1.5 max-w-[420px]">{c.desc}</div>
                <span className="mt-4 inline-flex items-center gap-2 bg-white text-slate-900 px-4 py-2 rounded-full text-xs font-bold group-hover:bg-rose-500 group-hover:text-white transition-colors">
                  Explore Capsule <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

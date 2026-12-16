/**
 * Collections page — curated capsules with working links into the shop.
 */
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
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
    <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-12">
      <div className="text-[11px] tracking-[0.2em] text-[#C6A66B] mb-2">CURATED CAPSULES · 2026 COLLECTIONS</div>
      <h1 className="bebas text-[42px] md:text-[56px] leading-none tracking-wide mt-0 mb-3">COLLECTIONS</h1>
      <p className="text-[#A1A1A1] text-sm max-w-[640px] mb-10">
        Four signature menswear pillars engineered for structured silhouettes, clean lines, and everyday presence.
      </p>
      <div className="grid md:grid-cols-2 gap-6">
        {CAPSULES.map((c) => {
          const count = countFor(c.category)
          const href = `/shop?category=${encodeURIComponent(c.category)}`
          return (
            <div key={c.id} className="group relative bg-[#141414] border border-[#1C1C1C] overflow-hidden rounded-lg">
              <Link to={href} className="block focus-visible:outline-2 focus-visible:outline-[#C6A66B]">
                <div className="aspect-[16/10] overflow-hidden">
                  <img
                    src={c.image}
                    alt={c.label}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
                </div>
                <div className="absolute bottom-0 p-6 md:p-8 w-full">
                  <div className="text-[11px] tracking-[0.15em] text-[#C6A66B]">
                    {c.accent}
                    {count !== null ? ` · ${count} ${count === 1 ? 'PIECE' : 'PIECES'}` : ''}
                    {loading ? ' · LOADING…' : ''}
                  </div>
                  <div className="bebas text-[32px] leading-none mt-1 text-white group-hover:text-[#C6A66B] transition-colors">
                    {c.label}
                  </div>
                  <div className="text-sm text-[#D1D1D1] mt-2 max-w-[420px]">{c.desc}</div>
                  <span className="mt-4 inline-flex items-center gap-2 bg-white text-black px-4 py-2 text-xs font-semibold group-hover:bg-[#C6A66B] transition-colors">
                    Explore Capsule <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            </div>
          )
        })}
      </div>
    </section>
  )
}

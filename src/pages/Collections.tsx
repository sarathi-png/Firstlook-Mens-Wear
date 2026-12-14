/**
 * Collections page — curated capsules with links into the shop.
 */
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

export default function Collections() {
  const capsules = [
    {
      id: 'casual',
      title: 'CASUAL WEAR',
      pieces: 14,
      accent: 'CAPSULE 01',
      image: 'https://images.unsplash.com/photo-1488161628813-04466f872be2?w=900&auto=format&fit=crop&q=80',
      desc: 'Textured overshirts, relaxed layers, and effortless weekend silhouettes.'
    },
    {
      id: 'shirts',
      title: 'SHIRTS',
      pieces: 18,
      accent: 'CAPSULE 02',
      image: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=900&auto=format&fit=crop&q=80',
      desc: 'Crisp poplin, breathable linen, and mandarin-collar tailored shirts.'
    },
    {
      id: 'tshirts',
      title: 'T-SHIRTS',
      pieces: 12,
      accent: 'CAPSULE 03',
      image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=900&auto=format&fit=crop&q=80',
      desc: 'Heavyweight 280 GSM combed cotton crewnecks and boxy streetwear drops.'
    },
    {
      id: 'jeans',
      title: 'JEANS & TROUSERS',
      pieces: 16,
      accent: 'CAPSULE 04',
      image: 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=900&auto=format&fit=crop&q=80',
      desc: 'Tailored pleated trousers, straight-fit denim, and structured chinos.'
    }
  ]

  return (
    <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-12">
      <div className="text-[11px] tracking-[0.2em] text-[#C6A66B] mb-2">CURATED CAPSULES · 2026 COLLECTIONS</div>
      <h1 className="bebas text-[42px] md:text-[56px] leading-none tracking-wide mt-0 mb-3">COLLECTIONS</h1>
      <p className="text-[#A1A1A1] text-sm max-w-[640px] mb-10">Four signature menswear pillars engineered for 3D depth, structured silhouettes, and everyday presence.</p>
      <div className="grid md:grid-cols-2 gap-6">
        {capsules.map((c) => (
          <div key={c.id} className="group relative bg-[#141414] border border-[#1C1C1C] overflow-hidden rounded-lg">
            <div className="aspect-[16/10] overflow-hidden">
              <img src={c.image} alt={c.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" loading="lazy" />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
            </div>
            <div className="absolute bottom-0 p-6 md:p-8 w-full">
              <div className="text-[11px] tracking-[0.15em] text-[#C6A66B]">{c.accent} · {c.pieces} PIECES</div>
              <Link to={`/shop?category=${c.title}`} className="block">
                <div className="bebas text-[32px] leading-none mt-1 text-white hover:text-[#C6A66B] transition-colors">{c.title}</div>
              </Link>
              <div className="text-sm text-[#D1D1D1] mt-2 max-w-[420px]">{c.desc}</div>
              <div className="mt-4 inline-flex items-center gap-2 bg-white text-black px-4 py-2 text-xs font-semibold">
                Explore Capsule <ArrowRight />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

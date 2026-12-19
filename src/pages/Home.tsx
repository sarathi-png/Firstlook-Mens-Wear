/**
 * Home — modern marketplace-style storefront landing page.
 *
 * Inspired by current Indian marketplace patterns (Meesho / Flipkart / Amazon):
 * a bold promo hero, circular category shortcuts, trust/USP strip, trending
 * product grid with inline size selection and add-to-bag, plus deal banners.
 */
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
  TrendingUp
} from 'lucide-react'
import { useProducts } from '@/hooks/useProducts'
import { useCart } from '@/contexts/CartContext'
import { useToast } from '@/contexts/ToastContext'
import { ProductCard } from '@/components/ProductCard'
import type { Product } from '@/lib/api'

const CATEGORY_CARDS = [
  {
    name: 'Shirts',
    image: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=400&auto=format&fit=crop&q=70'
  },
  {
    name: 'T-Shirts',
    image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=400&auto=format&fit=crop&q=70'
  },
  {
    name: 'Jeans & Trousers',
    image: 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=400&auto=format&fit=crop&q=70'
  },
  {
    name: 'Casual Wear',
    image: 'https://images.unsplash.com/photo-1488161628813-04466f872be2?w=400&auto=format&fit=crop&q=70'
  },
  {
    name: 'Leather Jackets',
    image: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=400&auto=format&fit=crop&q=70'
  }
]

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1617137968427-85924c800a22?w=1200&auto=format&fit=crop&q=80'

const TRUST_ITEMS = [
  { icon: Truck, title: 'Fast Dispatch', desc: 'Quick delivery across India' },
  { icon: Banknote, title: 'Cash on Delivery', desc: 'Pay when your order arrives' },
  { icon: RefreshCw, title: '7-Day Easy Returns', desc: 'Simple, no-stress returns' },
  { icon: ShieldCheck, title: 'Quality Assured', desc: 'Handpicked fabrics & fits' }
]

export default function Home() {
  const { products, loading } = useProducts()
  const { add } = useCart()
  const { showToast } = useToast()

  const list = useMemo(() => products ?? [], [products])

  const featured = useMemo(() => {
    const flagged = list.filter(
      (p) => p.isFeatured || (p.flags ?? []).some((f) => /featured|trending|new/i.test(f))
    )
    const source = flagged.length ? flagged : list
    return source.slice(0, 8)
  }, [list])

  const deals = useMemo(
    () => list.filter((p) => p.price <= 1499 && p.stock > 0).slice(0, 4),
    [list]
  )

  const newArrivals = useMemo(
    () => list.filter((p) => (p.flags ?? []).includes('New Arrival')).slice(0, 4),
    [list]
  )

  const handleAdd = (product: Product, size: string) => {
    if (product.stock <= 0) return
    add(product, size, 1)
    showToast(`Added to bag (size ${size})`, product.name)
  }

  return (
    <div className="bg-[#F4F5F7]">
      {/* Hero */}
      <section className="max-w-[1440px] mx-auto px-4 md:px-8 pt-5 md:pt-7">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-rose-900 text-white">
          <div className="absolute inset-0 opacity-25 bg-[radial-gradient(circle_at_80%_20%,#fb7185,transparent_55%)]" />
          <div className="relative grid lg:grid-cols-[1.05fr_0.95fr] gap-8 items-center p-6 sm:p-10 lg:p-14">
            <div>
              <span className="inline-flex items-center gap-1.5 bg-white/10 border border-white/15 backdrop-blur px-3 py-1.5 rounded-full text-[11px] font-semibold tracking-wide uppercase">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" /> New Season · 2026 Collection
              </span>
              <h1 className="mt-5 text-[34px] sm:text-[48px] lg:text-[58px] font-extrabold leading-[1.05] tracking-tight">
                Men&apos;s fashion,
                <br />
                <span className="text-rose-300">made for every day.</span>
              </h1>
              <p className="mt-4 text-slate-300 text-sm sm:text-base leading-relaxed max-w-[480px]">
                Shirts, tees, trousers and leather jackets — sharp fits at honest prices, delivered
                to your doorstep with easy returns and COD.
              </p>
              <div className="flex flex-wrap gap-3 mt-7">
                <Link
                  to="/shop"
                  className="inline-flex items-center gap-2 bg-rose-500 hover:bg-rose-400 text-white px-6 py-3.5 rounded-full text-sm font-bold transition-colors shadow-lg shadow-rose-900/30"
                >
                  Shop Now <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/collections"
                  className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white px-6 py-3.5 rounded-full text-sm font-semibold backdrop-blur transition-colors"
                >
                  Explore Collections
                </Link>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 mt-7 text-[12px] text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4 text-emerald-400" /> Flat ₹99 delivery
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4 text-emerald-400" /> 7-day returns
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4 text-emerald-400" /> Cash on Delivery
                </span>
              </div>
            </div>
            <div className="relative hidden sm:block">
              <div className="relative rounded-2xl overflow-hidden border border-white/15 shadow-2xl aspect-[4/3] max-w-[520px] ml-auto">
                <img
                  src={list.find((p) => p.image)?.image || HERO_IMAGE}
                  alt="First Look Menswear featured style"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                <div className="absolute left-4 bottom-4 bg-white/95 text-slate-900 rounded-xl px-4 py-3 shadow-lg">
                  <div className="text-[10px] tracking-[0.12em] text-rose-600 font-bold uppercase">Starting at</div>
                  <div className="text-xl font-extrabold">₹{list.length ? Math.min(...list.map((p) => p.price)).toLocaleString('en-IN') : '999'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category shortcuts */}
      <section className="max-w-[1440px] mx-auto px-4 md:px-8 pt-10">
        <div className="flex items-end justify-between mb-5">
          <div>
            <div className="text-[11px] tracking-[0.16em] text-rose-600 font-bold uppercase">Shop by category</div>
            <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-slate-900 mt-1">
              Find your fit
            </h2>
          </div>
          <Link to="/shop" className="text-[13px] font-semibold text-slate-600 hover:text-rose-600 inline-flex items-center gap-1">
            View all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-5">
          {CATEGORY_CARDS.map((cat) => (
            <Link
              key={cat.name}
              to={`/shop?category=${encodeURIComponent(cat.name)}`}
              className="group flex flex-col items-center text-center"
            >
              <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-full p-[3px] bg-gradient-to-tr from-rose-500 via-pink-400 to-amber-300 group-hover:scale-105 transition-transform">
                <div className="w-full h-full rounded-full overflow-hidden border-2 border-white bg-slate-100">
                  <img src={cat.image} alt={cat.name} className="w-full h-full object-cover" loading="lazy" />
                </div>
              </div>
              <span className="mt-2.5 text-[12px] sm:text-[13px] font-semibold text-slate-700 group-hover:text-rose-600 leading-tight">
                {cat.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Trust strip */}
      <section className="max-w-[1440px] mx-auto px-4 md:px-8 pt-10">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {TRUST_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <div key={item.title} className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[13px] font-bold text-slate-900">{item.title}</div>
                  <div className="text-[11px] text-slate-500">{item.desc}</div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Featured products */}
      <section className="max-w-[1440px] mx-auto px-4 md:px-8 pt-12">
        <div className="flex items-end justify-between mb-5">
          <div>
            <div className="text-[11px] tracking-[0.16em] text-rose-600 font-bold uppercase">Handpicked for you</div>
            <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-slate-900 mt-1">
              Trending right now
            </h2>
          </div>
          <Link to="/shop" className="text-[13px] font-semibold text-slate-600 hover:text-rose-600 inline-flex items-center gap-1">
            Shop all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden animate-pulse">
                <div className="aspect-[4/5] bg-slate-200" />
                <div className="p-4 space-y-2">
                  <div className="h-3 w-1/3 bg-slate-200 rounded" />
                  <div className="h-4 w-3/4 bg-slate-200 rounded" />
                  <div className="h-5 w-1/2 bg-slate-200 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
            New styles are dropping soon. Check back shortly!
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} onAdd={handleAdd} />
            ))}
          </div>
        )}
      </section>

      {/* Promo banners */}
      <section className="max-w-[1440px] mx-auto px-4 md:px-8 pt-12">
        <div className="grid md:grid-cols-3 gap-4">
          <Link
            to="/shop?flag=New%20Arrival"
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-700 text-white p-6 min-h-[170px] flex flex-col justify-between group"
          >
            <Sparkles className="w-6 h-6 text-indigo-200" />
            <div>
              <div className="text-[11px] tracking-[0.15em] font-bold uppercase text-indigo-200">Fresh drops</div>
              <div className="text-xl font-extrabold mt-1">New Arrivals</div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold mt-2 group-hover:gap-2 transition-all">
                Explore <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </Link>
          <Link
            to="/shop?flag=Trending"
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white p-6 min-h-[170px] flex flex-col justify-between group"
          >
            <TrendingUp className="w-6 h-6 text-amber-100" />
            <div>
              <div className="text-[11px] tracking-[0.15em] font-bold uppercase text-amber-100">Most loved</div>
              <div className="text-xl font-extrabold mt-1">Trending Styles</div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold mt-2 group-hover:gap-2 transition-all">
                Shop now <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </Link>
          <Link
            to="/shop?category=Leather%20Jackets"
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-800 to-slate-950 text-white p-6 min-h-[170px] flex flex-col justify-between group"
          >
            <BadgeCheck className="w-6 h-6 text-rose-300" />
            <div>
              <div className="text-[11px] tracking-[0.15em] font-bold uppercase text-rose-300">Statement layer</div>
              <div className="text-xl font-extrabold mt-1">Leather Jackets</div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold mt-2 group-hover:gap-2 transition-all">
                Discover <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </Link>
        </div>
      </section>

      {/* Budget picks */}
      {deals.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 md:px-8 pt-12">
          <div className="flex items-end justify-between mb-5">
            <div>
              <div className="text-[11px] tracking-[0.16em] text-rose-600 font-bold uppercase">Great value</div>
              <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-slate-900 mt-1">
                Under ₹1,499
              </h2>
            </div>
            <Link to="/shop" className="text-[13px] font-semibold text-slate-600 hover:text-rose-600 inline-flex items-center gap-1">
              See more <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
            {deals.map((p) => (
              <ProductCard key={p.id} product={p} onAdd={handleAdd} />
            ))}
          </div>
        </section>
      )}

      {/* New arrivals */}
      {newArrivals.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 md:px-8 pt-12">
          <div className="flex items-end justify-between mb-5">
            <div>
              <div className="text-[11px] tracking-[0.16em] text-rose-600 font-bold uppercase">Just landed</div>
              <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-slate-900 mt-1">
                New arrivals
              </h2>
            </div>
            <Link to="/shop?flag=New%20Arrival" className="text-[13px] font-semibold text-slate-600 hover:text-rose-600 inline-flex items-center gap-1">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
            {newArrivals.map((p) => (
              <ProductCard key={p.id} product={p} onAdd={handleAdd} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

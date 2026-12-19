/**
 * HeroCardStack — live product cards in a stacked "recent apps" deck.
 *
 * The front card is fully visible, while the next cards peek out behind it
 * with a depth offset. Cards auto-advance, can be swiped or dragged, and any
 * peeking card can be tapped to bring it to the front. Clicking the front card
 * opens that product, so the hero always reflects the live catalogue instead
 * of a stale stock photo.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import type { Product } from '@/lib/api'

interface HeroCardStackProps {
  products: Product[]
  loading?: boolean
}

const MAX_VISIBLE = 4
const AUTOPLAY_MS = 4200

function productImage(product: Product): string {
  return product.image || product.images?.[0] || ''
}

function discountPercent(product: Product): number {
  if (!product.originalPrice || product.originalPrice <= product.price) return 0
  return Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
}

export function HeroCardStack({ products, loading = false }: HeroCardStackProps) {
  const items = useMemo(
    () => products.filter((p) => Boolean(p.image || p.images?.length)).slice(0, 6),
    [products]
  )
  const count = items.length
  const [rawIndex, setRawIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(false)

  const active = count > 0 ? rawIndex % count : 0
  const activeProduct = count > 0 ? items[active] : null

  const go = (delta: number) => {
    if (count < 2) return
    setRawIndex((i) => (((i + delta) % count) + count) % count)
  }

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  useEffect(() => {
    if (count < 2 || paused) return
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return
    const timer = window.setInterval(() => {
      if (pausedRef.current) return
      if (typeof document !== 'undefined' && document.hidden) return
      setRawIndex((i) => (i + 1) % count)
    }, AUTOPLAY_MS)
    return () => window.clearInterval(timer)
  }, [count, paused])

  const onDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setPaused(false)
    if (info.offset.x < -45) go(1)
    else if (info.offset.x > 45) go(-1)
  }

  if (count === 0) {
    return (
      <div className="relative isolate z-0 flex h-[360px] w-full items-center justify-center sm:h-[420px] lg:h-[470px]">
        {loading ? (
          <div className="relative flex h-full w-full items-center justify-center" aria-hidden="true">
            {[2, 1, 0].map((depth) => (
              <div
                key={depth}
                className="absolute aspect-[4/5] w-[64%] max-w-[300px] animate-pulse rounded-[28px] border border-white/10 bg-white/10"
                style={{
                  zIndex: 30 - depth * 10,
                  opacity: 1 - depth * 0.25,
                  transform: `translate(${depth * 20}px, ${-depth * 15}px) scale(${1 - depth * 0.055}) rotate(${depth * 2}deg)`
                }}
              />
            ))}
          </div>
        ) : (
          <div className="relative flex aspect-[4/5] w-[72%] max-w-[300px] flex-col justify-between overflow-hidden rounded-[28px] border border-white/15 bg-gradient-to-br from-white/15 to-white/5 p-6 text-white shadow-2xl backdrop-blur">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/20 bg-black/20 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] backdrop-blur">
              <Sparkles className="h-3 w-3 text-amber-300" /> First Look
            </span>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-rose-300">
                New season
              </div>
              <div className="mt-1 text-2xl font-extrabold leading-tight">
                Fresh styles dropping soon
              </div>
              <Link
                to="/shop"
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#ffffff] px-4 py-2 text-xs font-bold text-[#0f172a] transition-transform hover:scale-[1.03]"
              >
                Browse the shop <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      className="relative isolate z-0 flex h-[370px] w-full select-none items-center justify-center sm:h-[430px] lg:h-[490px]"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setPaused(true)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setPaused(false)
      }}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Featured products"
    >
      {items.map((product, i) => {
        const offset = (((i - active) % count) + count) % count
        if (offset > MAX_VISIBLE - 1) return null
        const isFront = offset === 0
        const image = productImage(product)
        const discount = discountPercent(product)
        return (
          <motion.div
            key={product.id}
            className="hero-stack-card absolute w-[62%] max-w-[270px] sm:w-[66%] sm:max-w-[300px]"
            style={{
              zIndex: 40 - offset * 10,
              pointerEvents: offset >= MAX_VISIBLE ? 'none' : 'auto'
            }}
            initial={false}
            animate={{
              x: offset * 22,
              y: -offset * 16,
              scale: 1 - offset * 0.055,
              rotate: offset * 2,
              opacity: 1
            }}
            transition={{ type: 'spring', stiffness: 280, damping: 30, mass: 0.85 }}
            drag={isFront && count > 1 ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.16}
            onDragStart={() => setPaused(true)}
            onDragEnd={onDragEnd}
            whileDrag={{ scale: 1.015, rotate: 0 }}
          >
            <Link
              to={`/product/${product.id}`}
              draggable={false}
              onClick={(e) => {
                if (!isFront) {
                  e.preventDefault()
                  setRawIndex(i)
                }
              }}
              aria-label={
                isFront
                  ? `View ${product.name}`
                  : `Bring ${product.name} to the front of the card stack`
              }
              aria-current={isFront ? 'true' : undefined}
              className={`group relative block aspect-[4/5] overflow-hidden rounded-[26px] border border-white/15 bg-slate-100 shadow-[0_22px_60px_rgba(2,6,23,0.55)] outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-400 ${
                isFront && count > 1 ? 'hero-stack-drag' : 'cursor-pointer'
              }`}
            >
              {image ? (
                <img
                  src={image}
                  alt={product.name}
                  draggable={false}
                  loading="eager"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.035]"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-[11px] tracking-[0.15em] text-slate-400">
                  NO IMAGE
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020617]/95 via-[#020617]/30 to-[#020617]/10" />

              {/* Badges */}
              <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
                {discount > 0 && (
                  <span className="rounded-lg bg-[#e11d48] px-2 py-1 text-[10px] font-bold tracking-wide text-white shadow-sm">
                    {discount}% OFF
                  </span>
                )}
                {product.stock === 0 ? (
                  <span className="rounded-lg bg-[#0f172a]/85 px-2 py-1 text-[10px] font-semibold tracking-[0.06em] text-white backdrop-blur">
                    OUT OF STOCK
                  </span>
                ) : null}
              </div>
              <div className="pointer-events-none absolute right-3 top-3 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[10px] font-semibold tracking-[0.08em] text-white/90 backdrop-blur">
                {String(offset === 0 ? active + 1 : i + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
              </div>

              {/* Card details */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 text-white sm:p-5">
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-rose-200">
                  {product.category || 'Menswear'}
                </div>
                <div className="mt-1 line-clamp-2 text-[16px] font-extrabold leading-snug tracking-tight sm:text-[19px]">
                  {product.name}
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-[19px] font-extrabold sm:text-[22px]">
                      ₹{product.price.toLocaleString('en-IN')}
                    </span>
                    {product.originalPrice && product.originalPrice > product.price ? (
                      <span className="text-[11px] text-white/60 line-through">
                        ₹{product.originalPrice.toLocaleString('en-IN')}
                      </span>
                    ) : null}
                  </div>
                  {isFront ? (
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ffffff] text-[#0f172a] shadow-lg transition-transform duration-300 group-hover:scale-110">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  ) : (
                    <span className="rounded-full border border-white/25 bg-black/30 px-2.5 py-1 text-[10px] font-semibold text-white/80 backdrop-blur">
                      Tap to view
                    </span>
                  )}
                </div>
              </div>
            </Link>
          </motion.div>
        )
      })}

      {/* Dots */}
      {count > 1 && (
        <div className="absolute bottom-1.5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5">
          {items.map((product, i) => (
            <button
              key={product.id}
              type="button"
              onClick={() => setRawIndex(i)}
              aria-label={`Show ${product.name}`}
              aria-current={i === active ? 'true' : undefined}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === active ? 'w-6 bg-[#ffffff]' : 'w-1.5 bg-white/35 hover:bg-white/65'
              }`}
            />
          ))}
        </div>
      )}

      {/* Screen-reader friendly live caption */}
      <span className="sr-only" aria-live="polite">
        {activeProduct
          ? `Card ${active + 1} of ${count}: ${activeProduct.name}, ₹${activeProduct.price.toLocaleString('en-IN')}`
          : ''}
      </span>

      <AnimatePresence>
        {paused && count > 1 ? (
          <motion.span
            key="paused-hint"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            className="pointer-events-none absolute right-2 top-2 z-50 rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white/75 backdrop-blur sm:right-4"
          >
            Swipe or tap a card
          </motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

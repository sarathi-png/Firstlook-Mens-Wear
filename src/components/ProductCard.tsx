/**
 * Product card — marketplace-style listing card with inline size picker so
 * shoppers can choose a size and add to bag directly from the product grid.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ShoppingBag } from 'lucide-react'
import type { Product } from '@/lib/api'

import { getProductTags } from '@/lib/catalog'

interface ProductCardProps {
  product: Product
  onAdd?: (product: Product, size: string) => void
}

export function ProductCard({ product, onAdd }: ProductCardProps) {
  const sizes = product.sizes ?? []
  const sizeStock = product.sizeStock ?? {}
  const hasSizeStock = Object.keys(sizeStock).length > 0
  const stockFor = (size: string) => (hasSizeStock && size in sizeStock ? sizeStock[size] : product.stock)
  const firstAvailable = sizes.find((s) => stockFor(s) > 0) || sizes[0] || 'Free Size'
  const [picked, setPicked] = useState<string | null>(null)
  const selectedSize = picked && sizes.includes(picked) ? picked : firstAvailable
  const selectedStock = sizes.length ? stockFor(selectedSize) : product.stock
  const isOut = product.stock === 0 || selectedStock <= 0

  const tags = getProductTags(product)
  const flagLabel = tags.includes('New Arrival')
    ? 'NEW'
    : tags.includes('Trending')
      ? 'TRENDING'
      : null
  const discount =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0

  return (
    <div className="group bg-white rounded-2xl border border-slate-200/80 hover:border-rose-200 hover:shadow-[0_10px_30px_rgba(15,23,42,0.08)] transition-all duration-300 flex flex-col overflow-hidden">
      <Link
        to={`/product/${product.id}`}
        className="block focus-visible:outline-2 focus-visible:outline-rose-500"
        aria-label={`View ${product.name}`}
      >
        <div className="aspect-[4/5] relative overflow-hidden bg-slate-100">
          {product.image ? (
            <img
              src={product.image}
              alt={product.name}
              className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-700"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[11px] tracking-[0.15em] text-slate-400">
              NO IMAGE
            </div>
          )}
          <div className="absolute top-3 left-3 flex flex-col gap-1.5 items-start">
            {discount > 0 && (
              <span className="bg-emerald-600 text-white text-[10px] tracking-wide px-2 py-1 rounded-md font-bold shadow-sm">
                {discount}% OFF
              </span>
            )}
            {flagLabel && (
              <span className="bg-slate-900/90 text-white text-[10px] tracking-[0.08em] px-2 py-1 rounded-md font-semibold">
                {flagLabel}
              </span>
            )}
          </div>
          {product.stock === 0 && (
            <span className="absolute top-3 right-3 bg-white/95 text-rose-600 border border-rose-200 text-[10px] tracking-[0.04em] px-2 py-1 rounded-md font-semibold">
              OUT OF STOCK
            </span>
          )}
        </div>
      </Link>

      <div className="p-3 sm:p-3.5 flex-1 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] sm:text-[11px] tracking-[0.08em] text-slate-400 uppercase font-semibold truncate">
            {product.category || 'Uncategorised'}
          </span>
          {product.color ? (
            <span className="text-[10px] sm:text-[11px] text-slate-500 truncate">{product.color}</span>
          ) : null}
        </div>
        <Link
          to={`/product/${product.id}`}
          className="text-[13px] sm:text-[14px] leading-snug font-semibold text-slate-800 line-clamp-2 hover:text-rose-600 transition-colors"
        >
          {product.name}
        </Link>
        <div className="flex items-baseline gap-2 mt-0.5">
          <span className="text-[15px] sm:text-[16px] font-extrabold text-slate-900">
            ₹{product.price.toLocaleString('en-IN')}
          </span>
          {product.originalPrice ? (
            <span className="text-[11px] sm:text-xs text-slate-400 line-through">
              ₹{product.originalPrice.toLocaleString('en-IN')}
            </span>
          ) : null}
        </div>

        {sizes.length > 0 && onAdd ? (
          <div className="mt-1">
            <div className="text-[10px] text-slate-400 font-medium mb-1">Select size</div>
            <div className="flex flex-wrap gap-1.5">
              {sizes.map((size) => {
                const sizeOut = stockFor(size) <= 0
                const active = selectedSize === size
                return (
                  <button
                    key={size}
                    type="button"
                    disabled={sizeOut}
                    onClick={() => setPicked(size)}
                    aria-pressed={active}
                    aria-label={`Select size ${size}${sizeOut ? ' (out of stock)' : ''}`}
                    title={sizeOut ? `${size} — out of stock` : `${size} — ${stockFor(size)} available`}
                    className={`min-w-[32px] h-7 px-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                    } ${sizeOut ? 'opacity-35 line-through cursor-not-allowed' : ''}`}
                  >
                    {size}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        {onAdd ? (
          <button
            type="button"
            onClick={() => {
              if (!isOut) onAdd(product, selectedSize)
            }}
            disabled={isOut}
            aria-label={`Add ${product.name} to bag${sizes.length ? ` (size ${selectedSize})` : ''}`}
            className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 bg-rose-600 text-white rounded-xl px-3 py-2.5 text-[12px] font-bold tracking-wide hover:bg-rose-700 active:scale-[0.98] transition-all disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            {isOut ? 'OUT OF STOCK' : 'ADD TO BAG'}
          </button>
        ) : null}
      </div>
    </div>
  )
}

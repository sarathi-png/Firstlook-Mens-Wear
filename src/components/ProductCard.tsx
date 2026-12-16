/**
 * Product card — used in shop listing, collections and related products.
 *
 * The card link and the quick-add button are siblings (never nested
 * interactive elements) so both mouse clicks and keyboard activation work.
 */
import { Link } from 'react-router-dom'
import type { Product } from '@/lib/api'

interface ProductCardProps {
  product: Product
  onAdd?: (product: Product) => void
}

export function ProductCard({ product, onAdd }: ProductCardProps) {
  const isOut = product.stock === 0
  const flags: string[] = product.flags ?? []
  const flagChip = flags.includes('New Arrival') ? (
    <span className="absolute top-3 left-3 bg-white text-black text-[10px] tracking-[0.06em] px-2.5 py-1 font-medium">NEW</span>
  ) : flags.includes('Trending') ? (
    <span className="absolute top-3 left-3 bg-white text-black text-[10px] tracking-[0.06em] px-2.5 py-1 font-medium">TRENDING</span>
  ) : null

  return (
    <div className="group relative bg-[#0F0F0F] border border-[#1C1C1C] hover:border-white/10 transition-colors flex flex-col">
      <Link
        to={`/product/${product.id}`}
        className="flex flex-col flex-1 focus-visible:outline-2 focus-visible:outline-[#C6A66B]"
        aria-label={`View ${product.name}`}
      >
        <div className="aspect-[4/5] relative overflow-hidden bg-[#141414]">
          {product.image ? (
            <img
              src={product.image}
              alt={product.name}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[11px] tracking-[0.15em] text-white/30">
              NO IMAGE
            </div>
          )}
          {flagChip}
          {isOut && (
            <span className="absolute top-3 left-3 bg-red-500/10 border border-red-500/20 text-red-400 text-[10px] tracking-[0.06em] px-2.5 py-1 font-medium">
              OUT OF STOCK
            </span>
          )}
        </div>
        <div className="p-3.5 pb-0 flex-1 flex flex-col">
          <div className="text-[13px] leading-tight font-medium line-clamp-1">{product.name}</div>
          <div className="text-[11px] tracking-[0.06em] text-[#A1A1A1] mt-1">
            {(product.category || 'UNCATEGORISED').toUpperCase()}
            {product.color ? ` — ${product.color}` : ''}
          </div>
        </div>
      </Link>
      <div className="p-3.5 pt-3 flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[13px] font-semibold">₹{product.price.toLocaleString()}</span>
          {product.originalPrice ? (
            <span className="text-[11px] text-[#A1A1A1] line-through">₹{product.originalPrice.toLocaleString()}</span>
          ) : null}
        </div>
        {onAdd ? (
          <button
            type="button"
            onClick={() => {
              if (!isOut) onAdd(product)
            }}
            disabled={isOut}
            aria-label={`Add ${product.name} to bag`}
            className="bg-white text-black px-2.5 py-1.5 text-[10px] tracking-[0.06em] font-semibold hover:bg-[#C6A66B] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            ADD
          </button>
        ) : null}
      </div>
    </div>
  )
}

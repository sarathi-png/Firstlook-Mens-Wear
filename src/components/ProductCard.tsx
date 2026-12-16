/**
 * Product card — used in shop listing & related products.
 */
import { Link } from 'react-router-dom'

interface ProductCardProps {
  product: {
    id: string
    name: string
    category: string
    color: string
    price: number
    originalPrice?: number
    image: string
    flags: string[]
    stock: number
  }
  onAdd?: (p: ProductCardProps['product']) => void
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
    <Link to={`/product/${product.id}`} className="group bg-[#0F0F0F] border border-[#1C1C1C] hover:border-white/10 transition-colors flex flex-col">
      <div className="aspect-[4/5] relative overflow-hidden cursor-pointer bg-[#141414]">
        <img
          src={product.image}
          alt={product.name}
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
          loading="lazy"
        />
        {flagChip}
        {isOut && (
          <span className="absolute top-3 left-3 bg-red-500/10 border border-red-500/20 text-red-400 text-[10px] tracking-[0.06em] px-2.5 py-1 font-medium">
            OUT OF STOCK
          </span>
        )}
        <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={(e) => {
              e.stopPropagation()
              onAdd?.(product)
            }}
            disabled={isOut}
            className="bg-white text-black px-2.5 py-1.5 text-[11px] tracking-[0.04em] flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-30 disabled:cursor-not-allowed"
          >
            ADD
          </button>
        </div>
      </div>
      <div className="p-3.5 flex-1 flex flex-col">
        <div className="text-[13px] leading-tight font-medium line-clamp-1">{product.name}</div>
        <div className="text-[11px] tracking-[0.06em] text-[#A1A1A1] mt-1">{product.category.toUpperCase()} — {product.color}</div>
        <div className="mt-auto flex items-center justify-between mt-3">
          <div className="text-[13px] font-semibold">₹{product.price.toLocaleString()}</div>
          {product.originalPrice && (
            <span className="text-[11px] text-[#A1A1A1] line-through ml-1.5 font-normal">₹{product.originalPrice.toLocaleString()}</span>
          )}
        </div>
      </div>
    </Link>
  )
}

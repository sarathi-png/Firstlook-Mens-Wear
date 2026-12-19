/**
 * Product detail page — product image, colour variants, size/qty selection, buy controls.
 * No 3D drag / tilt effect on the product image.
 */
import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useProducts } from '@/hooks/useProducts'
import { useCart } from '@/contexts/CartContext'
import { useToast } from '@/contexts/ToastContext'
import { ProductCard } from '@/components/ProductCard'
import { ShoppingBag, Minus, Plus, Truck, RefreshCw, ShieldCheck } from 'lucide-react'
import { trackEvent } from '@/lib/api'
import type { Product } from '@/lib/api'

export default function ProductDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { products, loading } = useProducts()
  const { add } = useCart()
  const { showToast } = useToast()
  const [selectedSize, setSelectedSize] = useState('M')
  const [qty, setQty] = useState(1)
  const [selectedColor, setSelectedColor] = useState<string | null>(null)

  const product = (products ?? []).find((p) => p.id === id)

  useEffect(() => {
    if (!product) return
    trackEvent({
      event: 'product_view',
      path: `/product/${id}`,
      metadata: { productId: product.id, name: product.name, category: product.category }
    })
  }, [id, product])

  if (loading) {
    return (
      <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-12">
        <div className="text-[#A1A1A1] text-center py-20">Loading product…</div>
      </section>
    )
  }

  if (!product) {
    return (
      <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-12">
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-12 text-center">
          <div className="text-[#A1A1A1] text-lg mb-4">Product not found</div>
          <button onClick={() => navigate('/shop')} className="bg-white text-black px-6 py-2 text-sm font-semibold">
            Back to Shop
          </button>
        </div>
      </section>
    )
  }

  const colourVariants = product.colorVariants?.length
    ? product.colorVariants
    : [{ id: product.id, name: product.name, color: product.color, image: product.image, stock: product.stock }]
  const activeVariant =
    colourVariants.find((v) => v.color === selectedColor) || colourVariants[0]
  const activeColor = activeVariant.color
  const activeImage = activeVariant.image || product.image
  const activeStock = activeVariant.stock ?? product.stock
  const sizes = product.sizes?.length ? product.sizes : ['S', 'M', 'L', 'XL']
  const activeSize = sizes.includes(selectedSize) ? selectedSize : sizes[0]
  // Per-size stock overrides the product-level stock when configured in Admin.
  const sizeStockMap = product.sizeStock ?? {}
  const hasSizeStock = Object.keys(sizeStockMap).length > 0
  const stockForSize = (size: string) =>
    hasSizeStock && size in sizeStockMap ? sizeStockMap[size] : activeStock
  const activeStockForSize = stockForSize(activeSize)
  const isOut = activeStockForSize <= 0

  const handleColorPick = (color: string) => {
    setSelectedColor(color)
    setQty(1)
  }

  const handleRelatedAdd = (p: Product) => {
    if (p.stock <= 0) return
    const size = p.sizes?.[0] || 'M'
    add(p, size, 1)
    showToast(`Added to bag (size ${size})`, p.name)
  }

  return (
    <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1A1] mb-4">
        <Link to="/shop" className="hover:text-white">Shop All</Link>
        <span className="text-[#C6A66B]">/</span>
        <Link to={`/shop?category=${encodeURIComponent(product.category)}`} className="hover:text-white">
          {product.category}
        </Link>
        <span className="text-[#C6A66B]">/</span>
        <span className="text-white">{product.name}</span>
      </nav>
      <div className="grid lg:grid-cols-2 gap-8">
        {/* Product image (plain — no 3D drag / tilt) */}
        <div className="flex flex-col">
          {activeImage ? (
            <div className="w-full aspect-[4/5] bg-[#0F0F0F] border border-[#1C1C1C] overflow-hidden rounded-lg relative">
              <img
                src={activeImage}
                alt={product.name}
                className="w-full h-full object-cover"
                loading="lazy"
                draggable={false}
              />
            </div>
          ) : (
            <div className="aspect-[4/5] bg-[#0F0F0F] border border-[#1C1C1C] flex items-center justify-center text-xs tracking-[0.15em] text-white/30 rounded-lg">
              NO IMAGE AVAILABLE
            </div>
          )}
          {colourVariants.length > 1 && (
            <div className="mt-4">
              <div className="text-xs tracking-[0.15em] text-[#A1A1A1] mb-2">Available Colours</div>
              <div className="flex gap-2 flex-wrap">
                {colourVariants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleColorPick(v.color)}
                    className={`w-10 h-10 rounded-full border-2 flex items-center justify-center ${activeColor === v.color ? 'ring-2 ring-[#C6A66B]' : ''}`}
                    aria-label={`Select ${v.color}`}
                    title={v.color}
                    style={{ backgroundColor: variantColorBg(v.color) }}
                  >
                    {activeColor === v.color ? (
                      <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : null}
                  </button>
                ))}
              </div>
              <div className="text-[10px] text-[#A1A1A1] mt-1">
                {colourVariants.length} colour variant{colourVariants.length === 1 ? '' : 's'} available
              </div>
            </div>
          )}
        </div>

        {/* Details */}
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-6">
          <div className="flex items-center gap-2 text-[11px] flex-wrap">
            <span className="bg-[#C6A66B] text-black px-2 py-1 font-bold">SKU {product.sku}</span>
            <span className={`px-2 py-1 border text-[11px] ${isOut ? 'bg-red-500/10 border-red-500/20 text-red-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'}`}>
              {isOut ? 'Out of Stock' : `In Stock (${activeStockForSize} Left)`}
            </span>
          </div>
          <h1 className="bebas text-[30px] leading-none tracking-wide mt-3">{product.name.toUpperCase()}</h1>
          <div className="flex items-baseline gap-3 mt-2">
            <span className="text-[22px] font-bold">₹{product.price.toLocaleString()}</span>
            {product.originalPrice ? (
              <span className="text-sm text-[#A1A1A1] line-through">₹{product.originalPrice.toLocaleString()}</span>
            ) : null}
          </div>
          {product.description ? (
            <p className="text-sm text-[#A1A1A1] leading-relaxed mt-3">{product.description}</p>
          ) : null}

          {colourVariants.length > 1 && (
            <div className="mt-5">
              <div className="text-xs tracking-[0.15em] text-[#A1A1A1]">Colour: <span className="text-white">{activeColor}</span></div>
            </div>
          )}

          <div className="mt-5">
            <div className="text-xs tracking-[0.15em] text-[#A1A1A1]">Select Size</div>
            <div className="flex gap-2 mt-2 flex-wrap">
              {sizes.map((s) => {
                const sizeOut = stockForSize(s) <= 0
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSelectedSize(s)
                      setQty(1)
                    }}
                    className={`min-w-12 h-10 px-3 border text-sm font-medium ${
                      activeSize === s ? 'bg-white text-black border-white' : 'bg-[#141414] border-[#292929] text-white hover:border-white/30'
                    } ${sizeOut ? 'opacity-40 line-through' : ''}`}
                    disabled={sizeOut}
                    aria-pressed={activeSize === s}
                    title={sizeOut ? `${s} — out of stock` : `${s} — ${stockForSize(s)} available`}
                  >
                    {s}
                  </button>
                )
              })}
            </div>
            {hasSizeStock && (
              <div className="text-[10px] text-[#A1A1A1] mt-2">
                {activeSize}: {activeStockForSize > 0 ? `${activeStockForSize} units available` : 'out of stock'}
              </div>
            )}
          </div>

          <div className="mt-5">
            <div className="text-xs tracking-[0.15em] text-[#A1A1A1] mb-2">Quantity</div>
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-[#292929] bg-[#141414]">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  disabled={isOut}
                  aria-label="Decrease quantity"
                  className="w-10 h-10 flex items-center justify-center hover:bg-[#1C1C1C] disabled:opacity-30"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(activeStockForSize || 10, q + 1))}
                  disabled={isOut}
                  aria-label="Increase quantity"
                  className="w-10 h-10 flex items-center justify-center hover:bg-[#1C1C1C] disabled:opacity-30"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <span className="text-xs text-[#A1A1A1]">{activeStockForSize} units available</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-6">
            <button
              type="button"
              onClick={() => {
                if (isOut) return
                add(product, activeSize, qty)
                showToast('Added to bag', product.name)
                navigate('/cart')
              }}
              disabled={isOut}
              className={`bg-white text-black py-3.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${isOut ? 'opacity-30 cursor-not-allowed' : 'hover:bg-[#EAEAEA]'}`}
            >
              <ShoppingBag className="w-4 h-4" /> Add to Cart
            </button>
            <button
              type="button"
              onClick={() => {
                if (isOut) return
                add(product, activeSize, qty)
                navigate('/checkout')
              }}
              disabled={isOut}
              className={`bg-[#C6A66B] text-black py-3.5 text-sm font-semibold hover:bg-[#E4C284] transition-colors ${isOut ? 'opacity-30 cursor-not-allowed' : ''}`}
            >
              Buy Now
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 mt-4 text-center">
            <div className="bg-[#141414] border border-[#1C1C1C] py-3">
              <Truck className="w-5 h-5 mx-auto text-[#C6A66B]" />
              <div className="text-[11px] mt-1">Fast Dispatch</div>
            </div>
            <div className="bg-[#141414] border border-[#1C1C1C] py-3">
              <RefreshCw className="w-5 h-5 mx-auto text-[#C6A66B]" />
              <div className="text-[11px] mt-1">7-Day Return</div>
            </div>
            <div className="bg-[#141414] border border-[#1C1C1C] py-3">
              <ShieldCheck className="w-5 h-5 mx-auto text-[#C6A66B]" />
              <div className="text-[11px] mt-1">Secure Pay</div>
            </div>
          </div>
        </div>
      </div>

      {/* Related */}
      <div className="mt-12">
        <h2 className="bebas text-[22px] tracking-wide mb-4">RELATED PRODUCTS</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {(products ?? [])
            .filter((p) => p.id !== product.id)
            .slice(0, 4)
            .map((p) => (
              <ProductCard key={p.id} product={p} onAdd={handleRelatedAdd} />
            ))}
        </div>
      </div>
    </section>
  )
}

/* Map colour names to simple hex swatches when no image swatch exists. */
function variantColorBg(color: string): string {
  const c = color.toLowerCase()
  const map: Record<string, string> = {
    blue: '#3b82f6',
    black: '#0f0f0f',
    white: '#ffffff',
    red: '#ef4444',
    green: '#22c55e',
    navy: '#1e3a8a',
    grey: '#6b7280',
    gray: '#6b7280',
    brown: '#a16207',
    beige: '#e7d5c2',
    pink: '#ec4899',
    purple: '#a855f7',
    orange: '#f97316',
    yellow: '#eab308'
  }
  return map[c] || '#292929'
}

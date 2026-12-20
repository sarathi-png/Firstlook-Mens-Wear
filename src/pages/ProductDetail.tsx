/**
 * Product detail page — product image, colour variants, size/qty selection, buy controls.
 */
import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useProducts } from '@/hooks/useProducts'
import { useCart } from '@/contexts/CartContext'
import { useToast } from '@/contexts/ToastContext'
import { ProductCard } from '@/components/ProductCard'
import { ShoppingBag, Minus, Plus, Truck, RefreshCw, ShieldCheck, ChevronRight, Zap } from 'lucide-react'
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
      <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-10">
        <div className="grid lg:grid-cols-2 gap-8 animate-pulse">
          <div className="aspect-[4/5] bg-slate-200 rounded-3xl" />
          <div className="space-y-4">
            <div className="h-5 w-32 bg-slate-200 rounded" />
            <div className="h-9 w-3/4 bg-slate-200 rounded" />
            <div className="h-7 w-40 bg-slate-200 rounded" />
            <div className="h-24 w-full bg-slate-200 rounded-2xl" />
          </div>
        </div>
      </section>
    )
  }

  if (!product) {
    return (
      <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center">
          <div className="text-slate-500 text-lg mb-4">Product not found</div>
          <button
            onClick={() => navigate('/shop')}
            className="bg-slate-900 text-white px-6 py-2.5 rounded-full text-sm font-semibold hover:bg-slate-800"
          >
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
  const discount =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0

  const handleColorPick = (color: string) => {
    setSelectedColor(color)
    setQty(1)
  }

  const handleRelatedAdd = (p: Product, size: string) => {
    if (p.stock <= 0) return
    add(p, size, 1)
    showToast(`Added to bag (size ${size})`, p.name)
  }

  return (
    <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-5 md:py-7">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12px] text-slate-500 mb-4">
        <Link to="/" className="hover:text-rose-600">Home</Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
        <Link to="/shop" className="hover:text-rose-600">Shop</Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
        <Link to={`/shop?category=${encodeURIComponent(product.category)}`} className="hover:text-rose-600">
          {product.category}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
        <span className="text-slate-800 font-medium truncate max-w-[220px]">{product.name}</span>
      </nav>

      <div className="grid lg:grid-cols-2 gap-6 lg:gap-8 items-start">
        {/* Product image */}
        <div className="lg:sticky lg:top-[120px]">
          {activeImage ? (
            <div className="w-full aspect-[4/5] bg-white border border-slate-200/80 overflow-hidden rounded-3xl relative">
              <img
                src={activeImage}
                alt={product.name}
                className="w-full h-full object-cover"
                draggable={false}
              />
              {discount > 0 && (
                <span className="absolute top-4 left-4 bg-emerald-600 text-white text-xs px-2.5 py-1.5 rounded-lg font-bold shadow-sm">
                  {discount}% OFF
                </span>
              )}
            </div>
          ) : (
            <div className="aspect-[4/5] bg-white border border-slate-200 flex items-center justify-center text-xs tracking-[0.15em] text-slate-400 rounded-3xl">
              NO IMAGE AVAILABLE
            </div>
          )}
          {colourVariants.length > 1 && (
            <div className="mt-4">
              <div className="text-[12px] font-semibold text-slate-600 mb-2">Available Colours</div>
              <div className="flex gap-2.5 flex-wrap">
                {colourVariants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleColorPick(v.color)}
                    className={`w-10 h-10 rounded-full border-2 border-white shadow flex items-center justify-center transition-transform hover:scale-105 ${
                      activeColor === v.color ? 'ring-2 ring-rose-500 ring-offset-2' : ''
                    }`}
                    aria-label={`Select ${v.color}`}
                    title={v.color}
                    style={{ backgroundColor: variantColorBg(v.color) }}
                  >
                    {activeColor === v.color ? (
                      <svg className="w-4 h-4 text-white drop-shadow" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Details */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-7">
          <div className="flex items-center gap-2 text-[11px] flex-wrap">
            <span className="bg-slate-100 text-slate-600 px-2.5 py-1 rounded-md font-semibold">{product.category}</span>
            <span className="bg-slate-100 text-slate-500 px-2.5 py-1 rounded-md font-mono">SKU {product.sku}</span>
            <span
              className={`px-2.5 py-1 rounded-md font-semibold border ${
                isOut
                  ? 'bg-red-50 border-red-200 text-red-600'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
            >
              {isOut ? 'Out of Stock' : `In Stock · ${activeStockForSize} left`}
            </span>
          </div>

          <h1 className="text-[24px] sm:text-[30px] font-extrabold tracking-tight text-slate-900 leading-tight mt-3">
            {product.name}
          </h1>

          <div className="flex flex-wrap items-baseline gap-2.5 mt-3">
            <span className="text-[28px] font-extrabold text-slate-900">
              ₹{product.price.toLocaleString('en-IN')}
            </span>
            {product.originalPrice ? (
              <span className="text-base text-slate-400 line-through">
                ₹{product.originalPrice.toLocaleString('en-IN')}
              </span>
            ) : null}
            {discount > 0 && (
              <span className="text-sm font-bold text-emerald-600">{discount}% off</span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Inclusive of all taxes · Delivery charges calculated by weight &amp; district</div>

          {product.description ? (
            <p className="text-sm text-slate-600 leading-relaxed mt-4">{product.description}</p>
          ) : null}

          <div className="mt-5 pt-5 border-t border-slate-100">
            <div className="text-[12px] font-semibold text-slate-700">
              Colour: <span className="text-slate-900">{activeColor || 'As shown'}</span>
            </div>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between">
              <div className="text-[12px] font-semibold text-slate-700">Select Size</div>
              {hasSizeStock && (
                <div className="text-[11px] text-slate-400">
                  {activeSize}: {activeStockForSize > 0 ? `${activeStockForSize} available` : 'out of stock'}
                </div>
              )}
            </div>
            <div className="flex gap-2 mt-2.5 flex-wrap">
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
                    className={`min-w-[52px] h-11 px-3 rounded-xl border text-sm font-bold transition-colors ${
                      activeSize === s
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                    } ${sizeOut ? 'opacity-35 line-through cursor-not-allowed' : ''}`}
                    disabled={sizeOut}
                    aria-pressed={activeSize === s}
                    title={sizeOut ? `${s} — out of stock` : `${s} — ${stockForSize(s)} available`}
                  >
                    {s}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-5">
            <div className="text-[12px] font-semibold text-slate-700 mb-2">Quantity</div>
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-slate-200 bg-white rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  disabled={isOut}
                  aria-label="Decrease quantity"
                  className="w-10 h-10 flex items-center justify-center hover:bg-slate-100 disabled:opacity-30"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm font-bold">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(activeStockForSize || 10, q + 1))}
                  disabled={isOut}
                  aria-label="Increase quantity"
                  className="w-10 h-10 flex items-center justify-center hover:bg-slate-100 disabled:opacity-30"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <span className="text-xs text-slate-500">{activeStockForSize} units available</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-6">
            <button
              type="button"
              onClick={() => {
                if (isOut) return
                add(product, activeSize, qty)
                showToast(`Added to bag (size ${activeSize})`, product.name)
              }}
              disabled={isOut}
              className={`bg-slate-900 text-white py-3.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                isOut ? 'opacity-30 cursor-not-allowed' : 'hover:bg-slate-800'
              }`}
            >
              <ShoppingBag className="w-4 h-4" /> Add to Bag
            </button>
            <button
              type="button"
              onClick={() => {
                if (isOut) return
                add(product, activeSize, qty)
                navigate('/checkout')
              }}
              disabled={isOut}
              className={`bg-rose-600 text-white py-3.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:bg-rose-700 transition-colors shadow-lg shadow-rose-600/20 ${
                isOut ? 'opacity-30 cursor-not-allowed' : ''
              }`}
            >
              <Zap className="w-4 h-4" /> Buy Now
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 mt-5">
            <div className="bg-slate-50 border border-slate-100 rounded-2xl py-3.5 text-center">
              <Truck className="w-5 h-5 mx-auto text-rose-600" />
              <div className="text-[11px] font-medium text-slate-600 mt-1.5">Fast Dispatch</div>
            </div>
            <div className="bg-slate-50 border border-slate-100 rounded-2xl py-3.5 text-center">
              <RefreshCw className="w-5 h-5 mx-auto text-rose-600" />
              <div className="text-[11px] font-medium text-slate-600 mt-1.5">7-Day Return</div>
            </div>
            <div className="bg-slate-50 border border-slate-100 rounded-2xl py-3.5 text-center">
              <ShieldCheck className="w-5 h-5 mx-auto text-rose-600" />
              <div className="text-[11px] font-medium text-slate-600 mt-1.5">Quality Checked</div>
            </div>
          </div>
        </div>
      </div>

      {/* Related */}
      <div className="mt-12">
        <div className="flex items-end justify-between mb-4">
          <div>
            <div className="text-[11px] tracking-[0.14em] text-rose-600 font-bold uppercase">You may also like</div>
            <h2 className="text-[22px] font-extrabold tracking-tight text-slate-900 mt-0.5">Similar styles</h2>
          </div>
          <Link to="/shop" className="text-[13px] font-semibold text-slate-600 hover:text-rose-600">
            View all
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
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
  const c = (color || '').toLowerCase()
  const map: Record<string, string> = {
    'ink blue': '#0d1b3e',
    navy: '#14224a',
    indigo: '#3730a3',
    'slate blue': '#475569',
    'sky blue': '#38bdf8',
    blue: '#2563eb',
    teal: '#0d9488',
    'teal blue': '#0f766e',
    black: '#111827',
    charcoal: '#374151',
    'dark grey': '#4b5563',
    grey: '#9ca3af',
    gray: '#9ca3af',
    'light grey': '#d1d5db',
    white: '#ffffff',
    cream: '#f5f0e1',
    beige: '#e7d5c2',
    tan: '#c19a6b',
    khaki: '#b5a642',
    brown: '#8b5e34',
    maroon: '#7f1d1d',
    red: '#dc2626',
    pink: '#ec4899',
    purple: '#9333ea',
    orange: '#ea580c',
    mustard: '#d4a017',
    olive: '#6b7f2a',
    green: '#16a34a',
    yellow: '#eab308'
  }
  return map[c] || '#64748b'
}

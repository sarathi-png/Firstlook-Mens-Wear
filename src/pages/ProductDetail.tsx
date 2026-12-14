/**
 * Product detail page — Blender-rendered 3D viewer + buy controls.
 */
import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useProducts } from '@/hooks/useProducts'
import { useCart } from '@/contexts/CartContext'
import { Fake360Viewer } from '@/components/Fake360Viewer'
import { ProductCard } from '@/components/ProductCard'
import { ShoppingBag, Eye, Truck, RefreshCw, ShieldCheck } from 'lucide-react'

export default function ProductDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { products, loading } = useProducts()
  const { add } = useCart()

  const product = (products ?? []).find((p) => p.id === id)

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
          <button onClick={() => navigate('/shop')} className="bg-white text-black px-6 py-2 text-sm font-semibold">Back to Shop</button>
        </div>
      </section>
    )
  }

  const [selectedSize, setSelectedSize] = useState(product.sizes[0] || 'M')
  const [qty, setQty] = useState(1)
  const isOut = product.stock === 0

  return (
    <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-6">
      <div className="flex items-center gap-2 text-xs text-[#A1A1A1] mb-4">
        <span>Shop All</span> <span className="text-[#C6A66B]">/</span>
        <span>{product.category}</span> <span className="text-[#C6A66B]">/</span>
        <span className="text-white">{product.name}</span>
      </div>
      <div className="grid lg:grid-cols-2 gap-8">
        {/* 3D Viewer (fake 360° tilt — works with single image, no Blender) */}
        <div className="flex flex-col">
          <Fake360Viewer src={product.imageUrl || product.image} alt={product.name} />
        </div>

        {/* Details */}
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-6">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="bg-[#C6A66B] text-black px-2 py-1 font-bold">SKU {product.sku}</span>
            <span className={`px-2 py-1 border text-[11px] ${isOut ? 'bg-red-500/10 border-red-500/20 text-red-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'}`}>
              {isOut ? 'Out of Stock' : `In Stock (${product.stock} Left)`}
            </span>
          </div>
          <h1 className="bebas text-[30px] leading-none tracking-wide mt-3">{product.name.toUpperCase()}</h1>
          <div className="flex items-baseline gap-3 mt-2">
            <span className="text-[22px] font-bold">₹{product.price.toLocaleString()}</span>
            {product.originalPrice && (
              <span className="text-sm text-[#A1A1A1] line-through">₹{product.originalPrice.toLocaleString()}</span>
            )}
          </div>
          <p className="text-sm text-[#A1A1A1] leading-relaxed mt-3">{product.description}</p>

          <div className="mt-5">
            <div className="text-xs tracking-[0.15em] text-[#A1A1A1]">Colour: <span className="text-white">{product.color}</span></div>
            <div className="flex gap-2 mt-2">
              <div className="w-8 h-8 rounded-full bg-[#2a2a2a] border-2 border-white" />
              <div className="w-8 h-8 rounded-full bg-[#8B7355] border border-[#292929]" />
              <div className="w-8 h-8 rounded-full bg-[#1a1a2e] border border-[#292929]" />
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs tracking-[0.15em] text-[#A1A1A1]">Select Size</span>
              <span className="text-xs text-[#C6A66B] cursor-pointer">Size Guide</span>
            </div>
            <div className="flex gap-2 mt-2">
              {product.sizes.map((s) => (
                <button
                  key={s}
                  onClick={() => setSelectedSize(s)}
                  className={`w-12 h-10 border text-sm font-medium ${selectedSize === s ? 'bg-white text-black border-white' : 'bg-[#141414] border-[#292929] text-white hover:border-white/30'}`}
                  disabled={isOut}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5">
            <div className="text-xs tracking-[0.15em] text-[#A1A1A1] mb-2">Quantity</div>
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-[#292929] bg-[#141414]">
                <button onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={isOut} className="w-10 h-10 flex items-center justify-center hover:bg-[#1C1C1C] disabled:opacity-30">
                  <Eye className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm">{qty}</span>
                <button onClick={() => setQty((q) => q + 1)} disabled={isOut} className="w-10 h-10 flex items-center justify-center hover:bg-[#1C1C1C] disabled:opacity-30">
                  <ShoppingBag className="w-4 h-4" />
                </button>
              </div>
              <span className="text-xs text-[#A1A1A1]">{product.stock} units available</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-6">
            <button
              onClick={() => {
                if (isOut) return
                add(product, selectedSize, qty)
                navigate('/cart')
              }}
              disabled={isOut}
              className={`bg-white text-black py-3.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${isOut ? 'opacity-30 cursor-not-allowed' : 'hover:bg-[#EAEAEA]'}`}
            >
              <ShoppingBag className="w-4 h-4" /> Add to Cart
            </button>
            <button
              onClick={() => {
                if (isOut) return
                add(product, selectedSize, qty)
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
              <div className="text-[11px] mt-1">Free Shipping</div>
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
        <h3 className="bebas text-[22px] tracking-wide mb-4">RELATED PRODUCTS</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {(products ?? [])
            .filter((p) => p.id !== product.id)
            .slice(0, 4)
            .map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
        </div>
      </div>
    </section>
  )
}

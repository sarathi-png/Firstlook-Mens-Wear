/**
 * Shopping cart page — light marketplace style.
 */
import { useNavigate, Link } from 'react-router-dom'
import { useCart } from '@/contexts/CartContext'
import { useDiscountZone } from '@/hooks/useDiscountZone'
import { useDelivery } from '@/hooks/useDelivery'
import { TN_DISTRICTS } from '@/lib/delivery'
import { DiscountZone } from '@/components/DiscountZone'
import { Trash2, Minus, Plus, ShoppingBag, ArrowRight, ShieldCheck, Truck, Tag, ChevronLeft } from 'lucide-react'

export default function Cart() {
  const navigate = useNavigate()
  const { cart, setQty, remove, cartCount } = useCart()
  const subtotal = cart.reduce((a, b) => a + b.product.price * b.qty, 0)
  const itemCount = cart.reduce((a, b) => a + b.qty, 0)
  const { district, setDistrict, quote, deliveryFee } = useDelivery(cart)
  const zone = useDiscountZone(subtotal, deliveryFee, itemCount)
  const {
    couponInput,
    setCouponInput,
    applyCoupon,
    applied,
    discount,
    total,
    message,
    checking
  } = zone

  if (cart.length === 0) {
    return (
      <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-12">
        <div className="bg-white border border-slate-200/80 rounded-3xl p-10 sm:p-14 text-center max-w-[560px] mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <div className="text-xl font-extrabold text-slate-900">Your bag is empty</div>
          <p className="text-sm text-slate-500 mt-1.5">Browse the latest menswear and add your favourites.</p>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 mt-6 bg-rose-600 text-white px-6 py-3 rounded-xl text-sm font-bold hover:bg-rose-700 transition-colors"
          >
            Shop Now <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-6 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <div className="text-[11px] tracking-[0.14em] text-rose-600 font-bold uppercase">Step 1 of 2</div>
          <h1 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-slate-900 mt-0.5">
            Shopping Bag <span className="text-slate-400 font-bold">({cartCount})</span>
          </h1>
        </div>
        <Link
          to="/shop"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-600 hover:text-rose-600 border border-slate-200 bg-white rounded-full px-4 py-2"
        >
          <ChevronLeft className="w-4 h-4" /> Continue Shopping
        </Link>
      </div>

      <div className="grid lg:grid-cols-[1fr_370px] gap-5 lg:gap-6 items-start">
        <div className="space-y-3">
          {cart.map((c, idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200/80 rounded-2xl p-3.5 sm:p-4 flex gap-4"
            >
              <Link to={`/product/${c.product.id}`} className="shrink-0">
                <img
                  src={c.product.image}
                  className="w-20 h-24 sm:w-24 sm:h-28 object-cover bg-slate-100 rounded-xl"
                  loading="lazy"
                  alt={c.product.name}
                />
              </Link>
              <div className="flex-1 min-w-0">
                <div className="text-[11px] text-rose-600 font-semibold">{c.product.category}</div>
                <Link
                  to={`/product/${c.product.id}`}
                  className="text-sm sm:text-[15px] font-bold text-slate-900 hover:text-rose-600 line-clamp-2"
                >
                  {c.product.name}
                </Link>
                <div className="text-xs text-slate-500 mt-1">
                  Size: <span className="font-semibold text-slate-700">{c.size}</span>
                  {c.color ? <> · Colour: <span className="font-semibold text-slate-700">{c.color}</span></> : null}
                </div>
                <div className="flex flex-wrap items-center gap-3 mt-3">
                  <div className="flex items-center border border-slate-200 bg-white rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setQty(idx, Math.max(1, c.qty - 1))}
                      aria-label="Decrease quantity"
                      className="w-8 h-8 flex items-center justify-center hover:bg-slate-100"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-bold">{c.qty}</span>
                    <button
                      type="button"
                      onClick={() => setQty(idx, c.qty + 1)}
                      aria-label="Increase quantity"
                      className="w-8 h-8 flex items-center justify-center hover:bg-slate-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(idx)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" /> Remove
                  </button>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-sm sm:text-base font-extrabold text-slate-900">
                  ₹{(c.product.price * c.qty).toLocaleString('en-IN')}
                </div>
                {c.product.originalPrice && c.product.originalPrice > c.product.price ? (
                  <div className="text-[11px] text-slate-400 line-through">
                    ₹{(c.product.originalPrice * c.qty).toLocaleString('en-IN')}
                  </div>
                ) : null}
              </div>
            </div>
          ))}

          <div className="bg-emerald-50/60 border border-emerald-200/70 rounded-2xl px-4 py-3 flex items-center gap-2.5 text-[12.5px] text-emerald-800">
            <Truck className="w-4 h-4 shrink-0" />
            Delivery across Tamil Nadu calculated from weight &amp; distance · 7-day easy returns · Cash on Delivery available
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Tag className="w-4 h-4 text-rose-600" /> Order Summary
          </h3>
          <div className="flex gap-2 mb-1.5">
            <input
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void applyCoupon()
                }
              }}
              placeholder="Coupon code"
              aria-label="Coupon code"
              autoComplete="off"
              className="flex-1 min-w-0 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-rose-400"
            />
            <button
              type="button"
              onClick={() => void applyCoupon()}
              disabled={checking}
              className="bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-slate-800 disabled:opacity-60"
            >
              {checking ? 'Checking…' : applied ? 'Reapply' : 'Apply'}
            </button>
          </div>
          {message && (
            <div
              role="status"
              className={`text-[11px] leading-relaxed ${
                message.kind === 'ok'
                  ? 'text-emerald-600'
                  : message.kind === 'info'
                    ? 'text-slate-500'
                    : 'text-red-600'
              }`}
            >
              {message.text}
            </div>
          )}

          <DiscountZone zone={zone} className="mt-3 mb-4" />

          <div className="mb-4">
            <label htmlFor="cart-delivery-district" className="text-[11px] font-semibold text-slate-600 block mb-1">
              Delivery district (Tamil Nadu)
            </label>
            <select
              id="cart-delivery-district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-800 outline-none focus:border-rose-400"
            >
              {TN_DISTRICTS.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                  {d.distanceKm > 0 ? ` · ${d.distanceKm} km` : ' · Store district'}
                </option>
              ))}
            </select>
            <div className="text-[10.5px] text-slate-400 mt-1">
              {quote.courierName} · {quote.weightKg} kg approx. · {quote.distanceKm} km from Sendurai
            </div>
          </div>

          <div className="space-y-2.5 text-sm mb-5">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-medium text-slate-800">₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            {applied && discount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Discount ({applied.code})</span>
                <span className="font-semibold">-₹{discount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Delivery charges</span>
              <span className="font-medium text-slate-800">₹{deliveryFee.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between font-extrabold text-slate-900 text-base border-t border-slate-100 pt-3 mt-3">
              <span>Total</span>
              <span>₹{total.toLocaleString('en-IN')}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/checkout')}
            className="w-full inline-flex items-center justify-center gap-2 bg-rose-600 text-white py-3.5 rounded-xl text-sm font-bold hover:bg-rose-700 transition-colors shadow-lg shadow-rose-600/20"
          >
            Proceed to Checkout <ArrowRight className="w-4 h-4" />
          </button>
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 mt-3">
            <ShieldCheck className="w-3.5 h-3.5" /> Safe &amp; secure ordering
          </div>
        </div>
      </div>
    </section>
  )
}

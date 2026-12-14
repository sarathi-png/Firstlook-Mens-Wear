/**
 * Shopping cart page.
 */
import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useCart } from '@/contexts/CartContext'
import { Trash2, Minus, Plus, ShoppingBag } from 'lucide-react'

export default function Cart() {
  const navigate = useNavigate()
  const { cart, setQty, remove, clear, placeOrder, orderSubmitting, orderError } = useCart()
  const subtotal = cart.reduce((a, b) => a + b.product.price * b.qty, 0)
  const [coupon, setCoupon] = useState('FIRST10')
  const [couponApplied, setCouponApplied] = useState(true)
  const discount = couponApplied ? Math.round(subtotal * 0.1) : 0
  const delivery = 99
  const total = subtotal - discount + delivery

  if (cart.length === 0) {
    return (
      <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-12">
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-12 text-center">
          <ShoppingBag className="w-12 h-12 mx-auto text-[#292929] mb-4" />
          <div className="text-[#A1A1A1] text-lg mb-4">Your bag is empty</div>
          <Link to="/shop" className="bg-white text-black px-6 py-2 text-sm font-semibold">Shop Now</Link>
        </div>
      </section>
    )
  }

  return (
    <section className="max-w-[1400px] mx-auto px-4 md:px-6 py-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="bebas text-[32px] tracking-wide">SHOPPING CART ({cart.length})</h1>
        <Link to="/shop" className="text-xs border border-[#292929] px-4 py-2 hover:bg-white hover:text-black">Continue Shopping</Link>
      </div>

      <div className="grid lg:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-3">
          <div className="text-[11px] tracking-[0.15em] text-[#A1A1A1]">YOUR BAG</div>
          {cart.map((c, idx) => (
            <div key={idx} className="bg-[#0F0F0F] border border-[#1C1C1C] p-4 flex gap-4">
              <img src={c.product.image} className="w-20 h-24 object-cover bg-[#141414]" loading="lazy" alt={c.product.name} />
              <div className="flex-1">
                <div className="text-xs text-[#C6A66B]">{c.product.category}</div>
                <div className="text-sm font-medium">{c.product.name}</div>
                <div className="text-xs text-[#A1A1A1]">Size: {c.size} · Colour: {c.color}</div>
                <div className="flex items-center gap-3 mt-3">
                  <div className="flex items-center border border-[#292929] bg-[#141414]">
                    <button onClick={() => setQty(idx, Math.max(1, c.qty - 1))} className="w-8 h-8 flex items-center justify-center hover:bg-[#1C1C1C]">
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-8 text-center text-xs">{c.qty}</span>
                    <button onClick={() => setQty(idx, c.qty + 1)} className="w-8 h-8 flex items-center justify-center hover:bg-[#1C1C1C]">
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <button onClick={() => remove(idx)} className="text-[#A1A1A1] hover:text-red-400">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="text-sm font-semibold">₹{(c.product.price * c.qty).toLocaleString()}</div>
            </div>
          ))}
        </div>
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 h-fit sticky top-[70px]">
          <h3 className="text-sm font-semibold tracking-wide mb-4">ORDER SUMMARY</h3>
          <div className="flex gap-2 mb-4">
            <input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="Coupon code" className="flex-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none" />
            <button onClick={() => setCouponApplied(true)} className="bg-white text-black px-4 py-2 text-xs font-semibold">Apply</button>
          </div>
          <div className="space-y-2 text-sm mb-6">
            <div className="flex justify-between text-[#A1A1A1]"><span>Subtotal</span><span>₹{subtotal.toLocaleString()}</span></div>
            {couponApplied && (
              <div className="flex justify-between text-emerald-400"><span>Discount (FIRST10)</span><span>-₹{discount.toLocaleString()}</span></div>
            )}
            <div className="flex justify-between text-[#A1A1A1]"><span>Delivery</span><span>₹{delivery.toLocaleString()}</span></div>
            <div className="flex justify-between font-bold border-t border-[#1C1C1C] pt-3 mt-3"><span>Total</span><span>₹{total.toLocaleString()}</span></div>
          </div>
          <button
            onClick={() =>
              placeOrder({
                customerName: '',
                phone: '',
                address: '',
                city: '',
                pinCode: '',
                paymentMethod: 'COD',
                items: cart.map((c) => ({
                  productId: c.product.id,
                  name: c.product.name,
                  size: c.size,
                  qty: c.qty,
                  price: c.product.price
                })),
                subtotal,
                discount,
                delivery,
                total,
                coupon: couponApplied ? coupon : undefined
              })
            }
            disabled={orderSubmitting}
            className="w-full bg-[#C6A66B] text-black py-3.5 text-sm font-semibold hover:bg-[#E4C284] disabled:opacity-50"
          >
            {orderSubmitting ? 'Placing Order...' : 'Proceed to Checkout'}
          </button>
          {orderError && (
            <div className="mt-3 bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2">{orderError}</div>
          )}
        </div>
      </div>
    </section>
  )
}

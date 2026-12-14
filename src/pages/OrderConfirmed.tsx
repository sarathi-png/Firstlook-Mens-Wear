/**
 * Order confirmation page.
 */
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

interface OrderConfirmedProps {
  order: {
    id: string
    status: string
    createdAt: string
    paymentMethod: 'UPI' | 'COD' | 'ONLINE'
    total: number
  }
}

export default function OrderConfirmed({ order }: OrderConfirmedProps) {
  const [viewCart, setViewCart] = useState(false)
  const location = useLocation()
  const fromCart = location.state?.fromCart

  return (
    <section className="max-w-[700px] mx-auto px-4 md:px-6 py-10 text-center">
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-8 rounded-lg">
        <div className="w-14 h-14 bg-emerald-500 rounded-full flex items-center justify-center mx-auto text-white text-2xl mb-4">✓</div>
        <div className="text-[11px] tracking-[0.2em] text-[#A1A1A1] mt-1">THANK YOU FOR YOUR ORDER</div>
        <h1 className="bebas text-[36px] tracking-wide mt-1">ORDER CONFIRMED</h1>
        <div className="text-sm text-[#A1A1A1] mt-3">
          Order ID: <span className="text-white font-semibold">{order.id}</span> &nbsp;·&nbsp; Status: <span className="text-emerald-400">{order.status}</span>
        </div>
        <div className="text-left bg-[#141414] border border-[#1C1C1C] p-4 mt-6 rounded">
          <div className="text-xs tracking-[0.15em] text-[#A1A1A1] mb-3">PURCHASED ITEMS</div>
          <div className="text-sm text-[#A1A1A1] mb-4">See your order summary in My Account.</div>
          <div className="flex justify-between font-bold border-t border-[#1C1C1C] pt-3 mt-3"><span>Total Paid ({order.paymentMethod})</span><span>₹{order.total.toLocaleString()}</span></div>
        </div>
        <div className="grid grid-cols-2 gap-3 mt-8">
          <Link to="/shop" className="border border-[#292929] py-3 text-sm hover:bg-white hover:text-black">Continue Shopping</Link>
          <button onClick={() => setViewCart(true)} className="bg-[#C6A66B] text-black py-3 text-sm font-semibold hover:bg-[#E4C284]">Track Order</button>
        </div>
      </div>
      {fromCart && (
        <p className="text-[11px] text-[#A1A1A1] mt-6">Your cart has been cleared. <Link to="/account">View order history</Link>.</p>
      )}
    </section>
  )
}

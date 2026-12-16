/**
 * Order confirmation page — shows the order that was just placed.
 */
import { Link, useLocation } from 'react-router-dom'
import { CheckCircle2, PackageSearch } from 'lucide-react'
import { useCart } from '@/contexts/CartContext'
import type { OrderResponse } from '@/lib/api'

type ConfirmedOrder = Pick<OrderResponse, 'id' | 'status' | 'createdAt' | 'paymentMethod' | 'total'>

export default function OrderConfirmed() {
  const { confirmedOrder } = useCart()
  const location = useLocation()
  const stateOrder = (location.state as { order?: ConfirmedOrder } | null)?.order
  const order: ConfirmedOrder | null = stateOrder ?? confirmedOrder

  if (!order) {
    return (
      <section className="max-w-[700px] mx-auto px-4 md:px-6 py-10 text-center">
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-8 rounded-lg">
          <PackageSearch className="w-12 h-12 mx-auto text-[#C6A66B] mb-4" />
          <h1 className="bebas text-[32px] tracking-wide">NO RECENT ORDER FOUND</h1>
          <p className="text-sm text-[#A1A1A1] mt-2">
            If you just placed an order, check your order history in My Account.
          </p>
          <div className="grid sm:grid-cols-2 gap-3 mt-8">
            <Link
              to="/shop"
              className="border border-[#292929] py-3 text-sm hover:bg-white hover:text-black transition-colors"
            >
              Continue Shopping
            </Link>
            <Link
              to="/account"
              className="bg-[#C6A66B] text-black py-3 text-sm font-semibold hover:bg-[#E4C284] transition-colors"
            >
              My Orders
            </Link>
          </div>
        </div>
      </section>
    )
  }

  const placedDate = new Date(order.createdAt)
  const placedLabel = Number.isNaN(placedDate.getTime())
    ? '—'
    : placedDate.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })

  return (
    <section className="max-w-[700px] mx-auto px-4 md:px-6 py-10 text-center">
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-8 rounded-lg">
        <CheckCircle2 className="w-14 h-14 mx-auto text-emerald-400 mb-4" />
        <div className="text-[11px] tracking-[0.2em] text-[#A1A1A1] mt-1">THANK YOU FOR YOUR ORDER</div>
        <h1 className="bebas text-[36px] tracking-wide mt-1">ORDER CONFIRMED</h1>
        <div className="text-sm text-[#A1A1A1] mt-3">
          Order ID: <span className="text-white font-semibold">{order.id}</span> &nbsp;·&nbsp; Status:{' '}
          <span className="text-emerald-400 capitalize">{order.status}</span>
        </div>
        <div className="text-left bg-[#141414] border border-[#1C1C1C] p-4 mt-6 rounded">
          <div className="text-xs tracking-[0.15em] text-[#A1A1A1] mb-3">ORDER SUMMARY</div>
          <div className="flex justify-between text-xs py-1.5">
            <span className="text-[#A1A1A1]">Placed</span>
            <span>{placedLabel}</span>
          </div>
          <div className="flex justify-between text-xs py-1.5">
            <span className="text-[#A1A1A1]">Payment method</span>
            <span>{order.paymentMethod}</span>
          </div>
          <div className="flex justify-between font-bold border-t border-[#1C1C1C] pt-3 mt-2">
            <span>Total ({order.paymentMethod})</span>
            <span>₹{order.total.toLocaleString('en-IN')}</span>
          </div>
        </div>
        <p className="text-xs text-[#A1A1A1] mt-4">
          Your cart has been cleared. Track this order from My Account.
        </p>
        <div className="grid grid-cols-2 gap-3 mt-6">
          <Link
            to="/shop"
            className="border border-[#292929] py-3 text-sm hover:bg-white hover:text-black transition-colors"
          >
            Continue Shopping
          </Link>
          <Link
            to="/account"
            className="bg-[#C6A66B] text-black py-3 text-sm font-semibold hover:bg-[#E4C284] transition-colors"
          >
            Track Order
          </Link>
        </div>
      </div>
    </section>
  )
}

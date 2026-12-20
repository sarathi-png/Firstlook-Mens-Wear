/**
 * Order confirmation page — shows the order that was just placed.
 */
import { Link, useLocation } from 'react-router-dom'
import { CheckCircle2, PackageSearch, ArrowRight } from 'lucide-react'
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
        <div className="bg-white border border-slate-200/80 p-8 sm:p-10 rounded-3xl">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
            <PackageSearch className="w-8 h-8" />
          </div>
          <h1 className="text-[24px] font-extrabold tracking-tight text-slate-900">No recent order found</h1>
          <p className="text-sm text-slate-500 mt-2">
            If you just placed an order, check your order history in My Account.
          </p>
          <div className="grid sm:grid-cols-2 gap-3 mt-7">
            <Link
              to="/shop"
              className="border border-slate-200 rounded-xl py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Continue Shopping
            </Link>
            <Link
              to="/account"
              className="bg-rose-600 text-white rounded-xl py-3 text-sm font-bold hover:bg-rose-700 transition-colors"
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
      <div className="bg-white border border-slate-200/80 p-6 sm:p-9 rounded-3xl shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
        <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <div className="text-[11px] tracking-[0.16em] text-rose-600 font-bold">THANK YOU FOR YOUR ORDER</div>
        <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-tight text-slate-900 mt-1.5">
          Order Confirmed!
        </h1>
        <div className="text-sm text-slate-500 mt-2.5">
          Order ID: <span className="text-slate-900 font-bold">{order.id}</span> &nbsp;·&nbsp; Status:{' '}
          <span className="text-emerald-600 font-semibold capitalize">{order.status}</span>
        </div>
        <div className="text-left bg-slate-50 border border-slate-200/80 p-4 sm:p-5 mt-6 rounded-2xl">
          <div className="text-[11px] font-bold text-slate-500 mb-3 tracking-[0.1em]">ORDER SUMMARY</div>
          <div className="flex justify-between text-[13px] py-1.5">
            <span className="text-slate-500">Placed</span>
            <span className="font-medium text-slate-800">{placedLabel}</span>
          </div>
          <div className="flex justify-between text-[13px] py-1.5">
            <span className="text-slate-500">Payment method</span>
            <span className="font-medium text-slate-800">{order.paymentMethod}</span>
          </div>
          <div className="flex justify-between font-extrabold text-slate-900 border-t border-slate-200 pt-3 mt-2 text-base">
            <span>Total ({order.paymentMethod})</span>
            <span>₹{order.total.toLocaleString('en-IN')}</span>
          </div>
        </div>
        <p className="text-xs text-slate-500 mt-4">
          Your bag has been cleared. Track this order anytime with your order code and checkout phone or
          email.
        </p>
        <div className="grid grid-cols-2 gap-3 mt-6">
          <Link
            to="/shop"
            className="border border-slate-200 rounded-xl py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Continue Shopping
          </Link>
          <Link
            to={`/track?code=${encodeURIComponent(order.id)}`}
            className="inline-flex items-center justify-center gap-1.5 bg-rose-600 text-white rounded-xl py-3 text-sm font-bold hover:bg-rose-700 transition-colors"
          >
            Track Order <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  )
}

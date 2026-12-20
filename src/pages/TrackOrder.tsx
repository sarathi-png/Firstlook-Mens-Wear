/**
 * Public order tracking page — customers look up an order with the order code
 * plus the phone number or email used at checkout. Only safe fulfilment fields
 * are returned by the API (no address or contact details are exposed).
 */
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  PackageSearch,
  ShieldCheck,
  Truck,
  XCircle
} from 'lucide-react'
import { trackOrder, type TrackedOrder } from '@/lib/api'
import {
  normalizeOrderCode,
  ORDER_STAGES,
  orderStageIndex,
  orderStatusLabel,
  parseTrackContact
} from '@/lib/orderStatus'

function formatINR(value: number): string {
  return `₹${Math.round(Number.isFinite(value) ? value : 0).toLocaleString('en-IN')}`
}

function formatDate(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function statusBadgeClass(status: string): string {
  const s = status.toLowerCase()
  if (s === 'delivered') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  if (s === 'shipped') return 'bg-indigo-50 text-indigo-700 border-indigo-200'
  if (s === 'cancelled' || s === 'refunded') return 'bg-red-50 text-red-700 border-red-200'
  if (s === 'packed' || s === 'processing') return 'bg-sky-50 text-sky-700 border-sky-200'
  return 'bg-amber-50 text-amber-700 border-amber-200'
}

export default function TrackOrder() {
  const [searchParams] = useSearchParams()
  const initialCode = searchParams.get('code') || ''
  const [code, setCode] = useState(initialCode)
  const [contact, setContact] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [order, setOrder] = useState<TrackedOrder | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const normalized = normalizeOrderCode(code)
    if (!normalized) {
      setError('Enter a valid order code, e.g. #FL-2026-227521.')
      setOrder(null)
      return
    }
    const parsedContact = parseTrackContact(contact)
    if (!parsedContact) {
      setError('Enter the valid phone number (10+ digits) or email used at checkout.')
      setOrder(null)
      return
    }
    setLoading(true)
    try {
      const res = await trackOrder(normalized, parsedContact.value)
      setOrder(res.order)
    } catch (err) {
      setOrder(null)
      setError(err instanceof Error ? err.message : 'Could not find this order. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const stageIdx = order ? orderStageIndex(order.status) : -1
  const isClosed = order ? stageIdx === -1 : false
  const stageDates = order
    ? [order.createdAt, order.packedAt, order.shippedAt, order.deliveredAt]
    : []
  const items = order?.items ?? []
  const itemCount = items.reduce((sum, it) => sum + it.qty, 0)

  return (
    <section className="max-w-[900px] mx-auto px-4 md:px-6 py-8 md:py-10">
      <div className="text-center max-w-[620px] mx-auto">
        <div className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.16em] text-rose-600 font-bold uppercase">
          <Truck className="w-4 h-4" /> Order Tracking
        </div>
        <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-tight text-slate-900 mt-1.5">
          Track Your Order
        </h1>
        <p className="text-sm text-slate-500 mt-2">
          Enter your order code and the phone number or email you used at checkout to see the latest
          delivery status.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 mt-6 shadow-[0_12px_36px_rgba(15,23,42,0.05)]"
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="track-code" className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Order Code
            </label>
            <input
              id="track-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="#FL-2026-227521"
              autoComplete="off"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-rose-400 focus:bg-white"
            />
          </div>
          <div>
            <label htmlFor="track-contact" className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Phone or Email
            </label>
            <input
              id="track-contact"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Phone used at checkout or email"
              autoComplete="tel"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-rose-400 focus:bg-white"
            />
          </div>
        </div>
        {error && (
          <div
            role="alert"
            className="mt-4 bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 rounded-xl"
          >
            {error}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5" /> Only limited delivery details are shown for privacy.
          </span>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-colors disabled:opacity-60"
          >
            {loading ? 'Checking…' : 'Track Order'} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>

      {order && (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 mt-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Order</div>
              <div className="text-lg font-extrabold tracking-tight text-slate-900 font-mono">
                {order.orderCode || order.id}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Placed {formatDateTime(order.createdAt)}
                {order.city ? ` · ${order.city}` : ''}
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border capitalize ${statusBadgeClass(
                order.status
              )}`}
            >
              {isClosed ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              {orderStatusLabel(order.status)}
            </span>
          </div>

          {isClosed ? (
            <div className="mt-5 rounded-2xl border border-red-100 bg-red-50/70 p-4 text-xs text-red-700 leading-relaxed">
              This order is {orderStatusLabel(order.status).toLowerCase()}
              {order.cancelledAt ? ` (${formatDate(order.cancelledAt)})` : ''}. If you have any questions or did
              not expect this, please{' '}
              <Link to="/contact" className="font-bold underline">
                contact the store
              </Link>
              .
            </div>
          ) : (
            <div className="mt-6">
              <div className="flex items-start gap-1 sm:gap-2">
                {ORDER_STAGES.map((stage, i) => {
                  const reached = stageIdx >= i
                  const current = stageIdx === i
                  return (
                    <div key={stage} className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 border ${
                            reached
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-white text-slate-400 border-slate-300'
                          } ${current ? 'ring-4 ring-rose-100' : ''}`}
                        >
                          {reached ? <Check className="w-4 h-4" /> : i + 1}
                        </div>
                        {i < ORDER_STAGES.length - 1 && (
                          <div
                            className={`h-[2px] flex-1 rounded-full ${
                              stageIdx > i ? 'bg-rose-500' : 'bg-slate-200'
                            }`}
                          />
                        )}
                      </div>
                      <div
                        className={`mt-2 text-[11.5px] font-semibold ${
                          reached ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {stage}
                      </div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5">
                        {reached ? formatDate(stageDates[i]) : '—'}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {(order.trackingCarrier || order.trackingNumber) && (
            <div className="mt-5 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="flex items-center gap-2 text-indigo-700">
                <Truck className="w-4 h-4" />
                <span className="text-xs font-bold">Shipment</span>
              </div>
              {order.trackingCarrier && (
                <div className="text-xs text-slate-700">
                  <span className="text-slate-500">Courier: </span>
                  <span className="font-semibold">{order.trackingCarrier}</span>
                </div>
              )}
              {order.trackingNumber && (
                <div className="text-xs text-slate-700">
                  <span className="text-slate-500">Tracking No: </span>
                  <span className="font-mono font-semibold">{order.trackingNumber}</span>
                </div>
              )}
              {order.shippedAt && (
                <div className="text-xs text-slate-700 inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" /> Shipped {formatDate(order.shippedAt)}
                </div>
              )}
            </div>
          )}

          <div className="grid md:grid-cols-5 gap-5 mt-6">
            <div className="md:col-span-3">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-rose-600" /> Items ({itemCount})
              </h2>
              {items.length === 0 ? (
                <p className="text-xs text-slate-500">No item details are available for this order.</p>
              ) : (
                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex justify-between gap-3 bg-slate-50 border border-slate-200/70 rounded-xl px-3.5 py-2.5 text-xs"
                    >
                      <span className="text-slate-700">
                        {item.name}
                        {item.size ? ` · Size ${item.size}` : ''} × {item.qty}
                      </span>
                      <span className="font-semibold text-slate-900 whitespace-nowrap">
                        {formatINR(item.price * item.qty)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="md:col-span-2">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-rose-600" /> Summary
              </h2>
              <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span className="text-slate-800">{formatINR(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Discount</span>
                  <span className="text-slate-800">-{formatINR(order.discount)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Delivery</span>
                  <span className="text-slate-800">{formatINR(order.delivery)}</span>
                </div>
                <div className="flex justify-between font-extrabold text-sm text-slate-900 border-t border-slate-200 pt-2 mt-2">
                  <span>Total</span>
                  <span>{formatINR(order.total)}</span>
                </div>
                <div className="text-[11px] text-slate-400 pt-1">Payment: {order.paymentMethod}</div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Need help with this order?{' '}
              <Link to="/contact" className="font-semibold text-rose-600 hover:text-rose-700">
                Contact the store
              </Link>
              .
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1.5 border border-slate-200 text-slate-700 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      )}

      {!order && (
        <div className="text-center mt-6 text-xs text-slate-500">
          <PackageSearch className="w-5 h-5 mx-auto text-slate-300 mb-1.5" />
          You can find your order code on the order confirmation page, in My Account, or in your order
          update emails.
        </div>
      )}
    </section>
  )
}

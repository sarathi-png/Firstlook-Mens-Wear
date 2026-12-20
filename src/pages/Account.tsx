/**
 * My Account page — profile, order history & tracking, and account shortcuts.
 */
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import {
  fetchCustomerNotifications,
  fetchOrders,
  type NotificationRecord,
  type OrderRecord
} from '@/lib/api'
import {
  ORDER_STAGES,
  orderStageIndex,
  orderStatusLabel
} from '@/lib/orderStatus'
import { Bell, Package, RefreshCw, Heart, Clock, LogOut, Lock, Phone, Mail, UserRound, ArrowRight, Truck } from 'lucide-react'

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`
}

function formatDate(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function statusBadge(status: string): string {
  const s = status.toLowerCase()
  if (s === 'delivered') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  if (s === 'shipped') return 'bg-indigo-50 text-indigo-700 border-indigo-200'
  if (s === 'cancelled' || s === 'refunded') return 'bg-red-50 text-red-700 border-red-200'
  if (s === 'packed' || s === 'processing') return 'bg-sky-50 text-sky-700 border-sky-200'
  return 'bg-amber-50 text-amber-700 border-amber-200'
}

export default function Account() {
  const { user, loading: authLoading, isAuthenticated, logout } = useAuth()
  const navigate = useNavigate()
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [loadingOrders, setLoadingOrders] = useState(true)
  const [ordersError, setOrdersError] = useState<string | null>(null)
  const [notifications, setNotifications] = useState<NotificationRecord[]>([])

  const userEmail = (user?.email || '').toLowerCase()

  useEffect(() => {
    if (!isAuthenticated) return
    let cancelled = false
    fetchCustomerNotifications()
      .then((data) => {
        if (!cancelled) setNotifications(data.notifications)
      })
      .catch(() => {
        /* ignore notification fetch errors in account sidebar */
      })
    return () => {
      cancelled = true
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated || !userEmail) return
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingOrders(true)
    setOrdersError(null)
    fetchOrders({ limit: 50 })
      .then((data) => {
        if (cancelled) return
        const own = data.orders.filter(
          (o) => (o.email || '').toLowerCase() === userEmail
        )
        setOrders(own)
      })
      .catch((err) => {
        if (cancelled) return
        setOrdersError(err instanceof Error ? err.message : 'Failed to load orders')
      })
      .finally(() => {
        if (!cancelled) setLoadingOrders(false)
      })
    return () => {
      cancelled = true
    }
  }, [isAuthenticated, userEmail])

  if (authLoading) {
    return (
      <section className="max-w-[1100px] mx-auto px-4 md:px-6 py-16 text-center text-sm text-slate-500">
        Loading your account…
      </section>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/auth" replace />
  }

  const displayName = user.full_name?.trim() || user.email.split('@')[0]

  return (
    <section className="max-w-[1120px] mx-auto px-4 md:px-6 py-6 md:py-8">
      {/* Profile header */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-500 to-fuchsia-600 text-white flex items-center justify-center shrink-0">
            <UserRound className="w-7 h-7" />
          </div>
          <div>
            <div className="text-[11px] tracking-[0.14em] text-rose-600 font-bold uppercase">My Account</div>
            <h1 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-slate-900 leading-tight">
              Hello, {displayName}
            </h1>
            <div className="text-[12.5px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> {user.email}
              </span>
              {user.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" /> {user.phone}
                </span>
              )}
              <span className="text-[10px] font-semibold uppercase tracking-wide bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                {user.role === 'admin' ? 'Administrator' : 'Customer'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/shop"
            className="bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors"
          >
            Continue Shopping
          </Link>
          <button
            type="button"
            onClick={logout}
            className="flex items-center gap-1.5 border border-slate-200 text-slate-700 px-4 py-2.5 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-5 mt-5">
        <div className="lg:col-span-2">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Package className="w-4 h-4 text-rose-600" /> Recent Orders &amp; Tracking
              </h2>
              {orders.length > 0 && (
                <span className="text-[11px] font-medium text-slate-400">{orders.length} order{orders.length === 1 ? '' : 's'}</span>
              )}
            </div>
            {loadingOrders ? (
              <div className="text-xs text-slate-500 py-8 text-center">Loading your orders…</div>
            ) : ordersError ? (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 rounded-xl">
                {ordersError}
              </div>
            ) : orders.length === 0 ? (
              <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <Package className="w-9 h-9 mx-auto text-rose-500 mb-3" />
                <div className="text-sm font-bold text-slate-800">No orders yet</div>
                <p className="text-xs text-slate-500 mt-1">
                  Orders placed with {user.email} will appear here.
                </p>
                <Link
                  to="/shop"
                  className="inline-flex items-center gap-1.5 mt-4 bg-rose-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold hover:bg-rose-700 transition-colors"
                >
                  Start Shopping <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((o) => {
                  const idx = orderStageIndex(o.status)
                  const itemCount = (o.items ?? []).reduce((sum, it) => sum + it.qty, 0)
                  const orderCode = o.orderCode || o.id
                  return (
                    <div key={o.id} className="bg-slate-50/70 border border-slate-200/80 p-4 rounded-2xl">
                      <div className="flex flex-wrap justify-between gap-2 text-sm mb-1">
                        <span className="font-bold text-slate-900 font-mono">{orderCode}</span>
                        <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${statusBadge(o.status)}`}>
                          {orderStatusLabel(o.status)}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Placed on {formatDate(o.createdAt)} · {itemCount} {itemCount === 1 ? 'Item' : 'Items'} ·{' '}
                        <span className="font-semibold text-slate-700">{formatINR(o.total)}</span>
                      </div>
                      {(o.trackingCarrier || o.trackingNumber) && (
                        <div className="mt-2.5 inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-indigo-50 border border-indigo-100 px-3 py-1.5 text-[11px] text-indigo-700">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Truck className="w-3.5 h-3.5" />
                            {o.trackingCarrier || 'Shipment'}
                          </span>
                          {o.trackingNumber && <span className="font-mono">{o.trackingNumber}</span>}
                        </div>
                      )}
                      {(o.items ?? []).length > 0 && (
                        <div className="mt-3 bg-white border border-slate-100 rounded-xl p-3 space-y-1.5">
                          {o.items!.map((it, i) => (
                            <div key={i} className="text-[11.5px] text-slate-600 flex justify-between gap-3">
                              <span>
                                {it.name}
                                {it.size ? ` (${it.size})` : ''} × {it.qty}
                              </span>
                              <span className="font-medium text-slate-800">{formatINR(it.price * it.qty)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {idx >= 0 && (
                        <div className="flex items-center gap-1.5 mt-4">
                          {ORDER_STAGES.map((s, i) => (
                            <div key={s} className="flex items-center gap-1.5 flex-1 min-w-0">
                              <div
                                className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] shrink-0 font-bold ${
                                  i <= idx
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-white text-slate-400 border border-slate-300'
                                }`}
                              >
                                {i < idx ? '✓' : i === idx ? '●' : '○'}
                              </div>
                              <span
                                className={`text-[10px] hidden sm:block whitespace-nowrap ${
                                  i <= idx ? 'text-slate-800 font-semibold' : 'text-slate-400'
                                }`}
                              >
                                {s}
                              </span>
                              {i < ORDER_STAGES.length - 1 && (
                                <div
                                  className={`flex-1 h-[2px] rounded-full min-w-[8px] ${
                                    i < idx ? 'bg-rose-500' : 'bg-slate-200'
                                  }`}
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="mt-3 flex justify-end">
                        <Link
                          to={`/track?code=${encodeURIComponent(orderCode)}`}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                        >
                          Track order <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-rose-600" />
                <div className="text-sm font-bold text-slate-900">Notifications</div>
              </div>
              {notifications.length > 0 && (
                <span className="text-[10px] font-bold bg-rose-50 text-rose-600 border border-rose-200 px-2 py-0.5 rounded-full">
                  {notifications.length}
                </span>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="text-[12px] text-slate-500">
                No approved updates yet. Order updates and exclusive reward codes will appear here once sent by the store.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                {notifications.map((n) => (
                  <div key={n.id} className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-slate-900">{n.title}</span>
                      <span className="text-[10px] uppercase tracking-wide text-slate-400">
                        {formatDate(n.reviewedAt || n.createdAt)}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                    {typeof (n.metadata as { reward?: { code?: string } })?.reward?.code === 'string' && (
                      <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1 text-[11px] font-mono font-bold text-rose-600">
                        {(n.metadata as { reward?: { code?: string } }).reward?.code}
                      </div>
                    )}
                    {n.orderCode && (
                      <Link
                        to={`/track?code=${encodeURIComponent(n.orderCode)}`}
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                      >
                        Track order {n.orderCode} <ArrowRight className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mb-3">
              <Package className="w-5 h-5" />
            </div>
            <div className="text-sm font-bold text-slate-900">
              {orders.length === 0
                ? 'No active orders'
                : `${orders.length} order${orders.length === 1 ? '' : 's'} on record`}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Track every delivery from here.</div>
          </div>

          {/* Change password — opens the OTP reset flow */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <Lock className="w-5 h-5 text-rose-600" />
              <div className="text-sm font-bold text-slate-900">Change Password</div>
            </div>
            <p className="text-[12px] text-slate-500 mb-3 leading-relaxed">
              Verify with a 6-digit OTP sent to your registered email or mobile number.
            </p>
            <button
              type="button"
              onClick={() => navigate('/auth?mode=forgot')}
              className="w-full border border-slate-200 rounded-xl py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-rose-300 transition-colors"
            >
              Reset Password with OTP
            </button>
          </div>

          {/* Mobile number */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <Phone className="w-5 h-5 text-rose-600" />
              <div className="text-sm font-bold text-slate-900">Registered Mobile</div>
            </div>
            <p className="text-[12px] text-slate-500 mb-3 leading-relaxed">
              {user.phone
                ? `Your account is linked to ${user.phone}. You can use this number to receive password-reset OTPs.`
                : 'No mobile number is saved on your account yet. Contact the store to add or update it.'}
            </p>
            <Link
              to="/contact"
              className="block text-center w-full border border-slate-200 rounded-xl py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-rose-300 transition-colors"
            >
              {user.phone ? 'Need to update your number?' : 'Add mobile number'}
            </Link>
          </div>

          <Link
            to="/contact"
            className="block bg-white border border-slate-200/80 rounded-2xl p-5 hover:border-rose-200 transition-colors"
          >
            <RefreshCw className="w-5 h-5 text-rose-600 mb-2" />
            <div className="text-[12.5px] text-slate-600">Returns, exchanges &amp; product questions</div>
            <div className="text-xs font-semibold text-slate-900 mt-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Contact the store
            </div>
          </Link>

          <div className="bg-gradient-to-br from-rose-50 to-fuchsia-50 dark:from-rose-500/10 dark:to-fuchsia-500/10 border border-rose-100 rounded-2xl p-5">
            <Heart className="w-5 h-5 text-rose-600 mb-2" />
            <div className="text-[12.5px] text-slate-600">
              Save pieces you love by adding them to your bag.
            </div>
            <Link to="/shop" className="text-xs font-bold text-rose-600 hover:text-rose-700 mt-1.5 inline-flex items-center gap-1">
              Browse styles <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

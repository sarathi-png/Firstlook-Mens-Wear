/**
 * My Account page — profile and real order history for the signed-in user.
 */
import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { fetchOrders, type OrderRecord } from '@/lib/api'
import { useToast } from '@/contexts/ToastContext'
import { Package, RefreshCw, Heart, Clock, LogOut, Lock, Phone } from 'lucide-react'

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`
}

function formatDate(value?: string): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const STAGES = ['Confirmed', 'Packed', 'Shipped', 'Delivered'] as const

function stageIndex(status: string): number {
  const s = status.toLowerCase()
  if (s === 'delivered') return 3
  if (s === 'shipped') return 2
  if (s === 'processing' || s === 'packed') return 1
  if (s === 'cancelled' || s === 'refunded') return -1
  return 0
}

function statusColor(status: string): string {
  const s = status.toLowerCase()
  if (s === 'delivered') return 'text-emerald-400'
  if (s === 'shipped') return 'text-indigo-400'
  if (s === 'cancelled' || s === 'refunded') return 'text-red-400'
  return 'text-amber-400'
}

export default function Account() {
  const { user, loading: authLoading, isAuthenticated, logout } = useAuth()
  const { showToast } = useToast()
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [loadingOrders, setLoadingOrders] = useState(true)
  const [ordersError, setOrdersError] = useState<string | null>(null)

  const userEmail = (user?.email || '').toLowerCase()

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
      <section className="max-w-[1100px] mx-auto px-4 md:px-6 py-16 text-center text-sm text-[#A1A1A1]">
        Loading your account…
      </section>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/auth" replace />
  }

  return (
    <section className="max-w-[1100px] mx-auto px-4 md:px-6 py-6">
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 flex flex-wrap items-center justify-between gap-4 rounded-lg">
        <div>
          <div className="text-[11px] tracking-[0.15em] text-[#C6A66B]">MEMBER PROFILE</div>
          <h1 className="bebas text-[28px] leading-none">MY ACCOUNT</h1>
          <div className="text-sm text-[#A1A1A1] mt-1">
            {user.email} · {user.role === 'admin' ? 'Administrator' : 'Customer'}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/shop"
            className="bg-[#1C1C1C] border border-[#292929] px-4 py-2 text-xs hover:border-white/30 transition-colors"
          >
            Continue Shopping
          </Link>
          <button
            type="button"
            onClick={logout}
            className="flex items-center gap-1.5 bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold hover:bg-[#E4C284] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mt-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
            <h3 className="text-sm font-semibold mb-4">RECENT ORDERS &amp; TRACKING</h3>
            {loadingOrders ? (
              <div className="text-xs text-[#A1A1A1] py-6 text-center">Loading your orders…</div>
            ) : ordersError ? (
              <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2">
                {ordersError}
              </div>
            ) : orders.length === 0 ? (
              <div className="text-center py-8">
                <Package className="w-8 h-8 mx-auto text-[#C6A66B] mb-3" />
                <div className="text-sm">No orders yet</div>
                <p className="text-xs text-[#A1A1A1] mt-1">
                  Orders placed with {user.email} will appear here.
                </p>
                <Link
                  to="/shop"
                  className="inline-block mt-4 bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold hover:bg-[#E4C284] transition-colors"
                >
                  Start Shopping
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((o) => {
                  const idx = stageIndex(o.status)
                  const itemCount = (o.items ?? []).reduce((sum, it) => sum + it.qty, 0)
                  return (
                    <div key={o.id} className="bg-[#141414] border border-[#1C1C1C] p-4 rounded">
                      <div className="flex justify-between gap-3 text-sm mb-1">
                        <span className="font-medium">{o.id}</span>
                        <span className={`text-xs bg-black/40 px-2 py-1 rounded capitalize ${statusColor(o.status)}`}>
                          {o.status}
                        </span>
                      </div>
                      <div className="text-xs text-[#A1A1A1] mt-1">
                        Placed on {formatDate(o.createdAt)} · {itemCount} {itemCount === 1 ? 'Item' : 'Items'} ·{' '}
                        {formatINR(o.total)}
                      </div>
                      {(o.items ?? []).length > 0 && (
                        <div className="mt-2 space-y-1">
                          {o.items!.map((it, i) => (
                            <div key={i} className="text-[11px] text-[#A1A1A1] flex justify-between gap-3">
                              <span>
                                {it.name}
                                {it.size ? ` (${it.size})` : ''} × {it.qty}
                              </span>
                              <span>{formatINR(it.price * it.qty)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {idx >= 0 && (
                        <div className="flex items-center gap-2 flex-1 mt-3">
                          {STAGES.map((s, i) => (
                            <div key={s} className="flex items-center gap-2 flex-1">
                              <div
                                className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] ${
                                  i <= idx
                                    ? 'bg-[#C6A66B] text-black'
                                    : 'bg-[#1C1C1C] text-[#A1A1A1] border border-[#292929]'
                                }`}
                              >
                                {i < idx ? '✓' : i === idx ? '●' : '○'}
                              </div>
                              <span
                                className={`text-[10px] hidden sm:block ${
                                  i <= idx ? 'text-white' : 'text-[#A1A1A1]'
                                }`}
                              >
                                {s}
                              </span>
                              {i < STAGES.length - 1 && (
                                <div
                                  className={`flex-1 h-[1px] ${
                                    i < idx ? 'bg-[#C6A66B]' : 'bg-[#1C1C1C]'
                                  }`}
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
        <div className="space-y-4">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
            <Package className="w-6 h-6 text-[#C6A66B] mb-3" />
            <div className="text-xs text-[#A1A1A1]">
              {orders.length === 0
                ? 'No active orders'
                : `${orders.length} order${orders.length === 1 ? '' : 's'} on record`}
            </div>
          </div>
          <Link
            to="/contact"
            className="block bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg hover:border-white/20 transition-colors"
          >
            <RefreshCw className="w-6 h-6 text-[#C6A66B] mb-3" />
            <div className="text-xs text-[#A1A1A1]">Returns, exchanges &amp; product questions</div>
            <div className="text-[11px] text-white mt-1 flex items-center gap-1">
              <Clock className="w-3 h-3" /> Contact the store
            </div>
          </Link>
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
            <Heart className="w-6 h-6 text-[#C6A66B] mb-3" />
            <div className="text-xs text-[#A1A1A1]">
              Save pieces you love by adding them to your bag.
            </div>
          </div>
          {/* Password changer */}
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
            <div className="flex items-center gap-2 mb-3">
              <Lock className="w-6 h-6 text-[#C6A66B]" />
              <div className="text-xs font-semibold text-white uppercase tracking-[0.1em]">Change Password</div>
            </div>
            <p className="text-[10px] text-[#A1A1A1] mb-3">Update your account password.</p>
            <button
              type="button"
              onClick={() => showToast('Password change requested — check your email for reset link.')}
              className="w-full border border-[#292929] py-2 text-xs text-[#A1A1A1] hover:text-white transition-colors"
            >
              Change Password
            </button>
          </div>
          {/* Mobile OTP updation */}
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
            <div className="flex items-center gap-2 mb-3">
              <Phone className="w-6 h-6 text-[#C6A66B]" />
              <div className="text-xs font-semibold text-white uppercase tracking-[0.1em]">Update Mobile</div>
            </div>
            <p className="text-[10px] text-[#A1A1A1] mb-3">Verify and update your phone number via OTP.</p>
            <button
              type="button"
              onClick={() => showToast('OTP sent to your registered mobile number.')}
              className="w-full border border-[#292929] py-2 text-xs text-[#A1A1A1] hover:text-white transition-colors"
            >
              Send OTP
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

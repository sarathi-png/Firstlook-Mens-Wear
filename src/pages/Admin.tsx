/**
 * Admin portal — protected admin dashboard backed by live API data.
 * Routes between admin views using local view state.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import {
  createProduct,
  createCoupon,
  createCategory,
  deleteCategory,
  deleteCoupon,
  deleteProduct,
  fetchCategories,
  fetchCoupons,
  fetchCustomers,
  fetchAnalyticsStats,
  fetchLoyaltyAdmin,
  fetchNotificationsAdmin,
  fetchOrders,
  fetchProducts,
  queueNotification,
  reviewNotification,
  updateCategory,
  updateCoupon,
  updateProduct,
  updateOrderStatus,
  type CategoryRecord,
  type CouponRecord,
  type CustomerRecord,
  type NotificationRecord,
  type OrderRecord,
  type OrderStatusTarget,
  type Product,
  type AnalyticsStats,
  type LoyaltyAdminResponse,
  type LoyaltyLimit,
  type LoyaltyPeriod
} from '@/lib/api'
import {
  buildOrderStatusPreview,
  describeEmailDelivery,
  isEmailSent,
  nextOrderStatuses,
  normalizeOrderStatus,
  ORDER_STAGES,
  orderStageIndex,
  orderStatusLabel
} from '@/lib/orderStatus'
import {
  CATEGORY_OPTIONS,
  buildProductSlug,
  generateCouponCode,
  generateCouponCodeFromName,
  generateProductSku,
  getProductCategories,
  mergeCategoryOptions,
  normalizeCategory,
  normalizeCouponCode
} from '@/lib/catalog'
import { detectImageColor, fileToOptimizedImage } from '@/lib/imageUpload'
import { describeCouponCriteria, COUPON_RULE_OPTIONS } from '@/lib/couponMath'
import {
  COURIERS,
  COURIER_OPTIONS,
  DEFAULT_DELIVERY_SETTINGS,
  TN_DISTRICTS,
  calculateDeliveryFee,
  normalizeDeliverySettings,
  type CourierKey,
  type DeliverySettings
} from '@/lib/delivery'
import {
  fetchStoreContact,
  fetchStoreDelivery,
  getCachedStoreContact,
  saveStoreContact,
  saveStoreDelivery,
  type StoreContact
} from '@/lib/storeSettings'
import {
  DEFAULT_INVENTORY_FILTER,
  INVENTORY_STATUS_OPTIONS,
  downloadInventoryExport,
  filterInventory,
  inventoryCategories,
  inventoryStatus,
  inventoryStatusLabel,
  type InventoryExportFormat,
  type InventoryStatusFilter
} from '@/lib/inventoryReport'
import {
  buildSalesReport,
  currentMonthValue,
  currentWeekValue,
  defaultCustomRange,
  downloadSalesReport,
  resolveSalesRange,
  weekOptions,
  type SalesExportFormat,
  type SalesPeriod,
  type SalesRange,
  type SalesReport
} from '@/lib/salesReport'
import { getBrandLogoUrl, setBrandLogoUrl } from '@/lib/brand'
import { useBrandLogo } from '@/hooks/useBrandLogo'
import { useDialog } from '@/contexts/DialogContext'
import { useToast } from '@/contexts/ToastContext'
import { ThemeToggle } from '@/components/ThemeToggle'
import { AdminNotifications } from '@/components/admin/AdminNotifications'
import {
  DEFAULT_HIGHLIGHTS,
  HIGHLIGHT_ICON_OPTIONS,
  fetchStoreHighlights,
  getCachedHighlights,
  getHighlightIcon,
  saveStoreHighlights,
  type HighlightIconKey,
  type StoreHighlight
} from '@/lib/highlights'
import {
  LayoutDashboard,
  Package,
  Boxes,
  ShoppingCart,
  Users,
  Layers,
  Gift,
  BarChart3,
  Settings,
  Eye,
  LogOut,
  ChevronRight,
  Plus,
  Search,
  Upload,
  Trash2,
  Minus,
  Check,
  Edit,
  X,
  RefreshCw,
  Palette,
  Sparkles,
  Bell,
  Calendar,
  Clock,
  Pause,
  Play,
  Truck,
  Mail,
  Phone,
  Download
} from 'lucide-react'

type AdminView =
  | 'overview'
  | 'products'
  | 'addProduct'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'categories'
  | 'offers'
  | 'delivery'
  | 'notifications'
  | 'analytics'
  | 'settings'

const NAV_ITEMS: { k: AdminView; l: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { k: 'overview', l: 'Overview', Icon: LayoutDashboard },
  { k: 'products', l: 'Products', Icon: Package },
  { k: 'inventory', l: 'Inventory', Icon: Boxes },
  { k: 'orders', l: 'Orders', Icon: ShoppingCart },
  { k: 'customers', l: 'Customers', Icon: Users },
  { k: 'categories', l: 'Categories', Icon: Layers },
  { k: 'offers', l: 'Offers', Icon: Gift },
  { k: 'delivery', l: 'Delivery', Icon: Truck },
  { k: 'notifications', l: 'Notifications', Icon: Bell },
  { k: 'analytics', l: 'Analytics', Icon: BarChart3 },
  { k: 'settings', l: 'Settings', Icon: Settings }
]

const STATUS_STYLES: Record<string, string> = {
  confirmed: 'bg-amber-500/20 text-amber-400',
  processing: 'bg-blue-500/20 text-blue-400',
  packed: 'bg-blue-500/20 text-blue-400',
  shipped: 'bg-indigo-500/20 text-indigo-400',
  delivered: 'bg-emerald-500/20 text-emerald-400',
  cancelled: 'bg-red-500/20 text-red-400',
  refunded: 'bg-red-500/20 text-red-400'
}

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`
}

function formatDate(value?: string): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function statusClass(status: string): string {
  return STATUS_STYLES[normalizeOrderStatus(status)] || 'bg-white/10 text-white/70'
}

export default function Admin() {
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()
  const brandLogo = useBrandLogo()
  const [adminView, setAdminView] = useState<AdminView>('overview')
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [pendingNotifCount, setPendingNotifCount] = useState(0)

  useEffect(() => {
    if (!user || user.role !== 'admin') return
    let active = true
    fetchNotificationsAdmin()
      .then((res) => {
        if (active) setPendingNotifCount(res.counts.pending)
      })
      .catch(() => {
        /* ignore badge fetch failure */
      })
    return () => {
      active = false
    }
  }, [user, adminView])

  if (loading) {
    return (
      <div className="admin-theme min-h-screen bg-[#F4F5F7] dark:bg-[#0b0e14] text-slate-900 flex items-center justify-center text-sm">
        Checking admin session…
      </div>
    )
  }

  if (!user || user.role !== 'admin') {
    return <Navigate to="/auth?mode=admin" replace />
  }

  const goTo = (view: AdminView) => {
    if (view === 'addProduct') setEditingProduct(null)
    setAdminView(view)
  }

  const handleLogout = () => {
    logout()
    navigate('/', { replace: true })
  }

  return (
    <div className="admin-theme min-h-screen bg-[#F4F5F7] dark:bg-[#0b0e14] text-slate-900 md:flex transition-colors">
      {/* Sidebar (desktop) */}
      <aside className="w-[248px] bg-white border-r border-slate-200 hidden md:flex flex-col sticky top-0 h-screen shrink-0 shadow-[1px_0_16px_rgba(15,23,42,0.03)]">
        <div className="px-5 py-5 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            {brandLogo ? (
              <img src={brandLogo} alt="First Look Menswear logo" className="w-9 h-9 rounded-xl object-contain" />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-600 to-fuchsia-600 text-white flex items-center justify-center font-extrabold text-[12px] tracking-[0.08em] shadow-sm shadow-rose-600/25">FL</div>
            )}
            <div className="leading-none">
              <div className="font-extrabold text-[15px] tracking-tight text-slate-900">FIRST LOOK</div>
              <div className="text-[9.5px] tracking-[0.18em] text-rose-600 font-semibold mt-0.5">ADMIN CONSOLE</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Admin navigation">
          {NAV_ITEMS.map((it) => {
            const Icon = it.Icon
            const active =
              adminView === it.k || (adminView === 'addProduct' && it.k === 'products')
            return (
              <button
                key={it.k}
                type="button"
                onClick={() => goTo(it.k)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-[13px] transition-all ${
                  active
                    ? 'bg-rose-600 text-white font-semibold shadow-sm shadow-rose-600/25'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" /> {it.l}
                </span>
                {it.k === 'notifications' && pendingNotifCount > 0 && (
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                      active ? 'bg-white text-rose-600' : 'bg-amber-500 text-white'
                    }`}
                  >
                    {pendingNotifCount}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
        <div className="p-3 border-t border-slate-200/80 space-y-1">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full flex items-center gap-2 rounded-xl text-[12.5px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 px-3 py-2 transition-colors"
          >
            <Eye className="w-4 h-4" /> View Store
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 rounded-xl text-[12.5px] font-medium text-slate-500 hover:text-red-600 hover:bg-red-50 px-3 py-2 transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0">
        {/* Mobile nav */}
        <div className="md:hidden bg-white border-b border-slate-200 p-2.5 flex gap-1.5 overflow-x-auto">
          {NAV_ITEMS.map((it) => {
            const active = adminView === it.k || (adminView === 'addProduct' && it.k === 'products')
            return (
              <button
                key={it.k}
                type="button"
                onClick={() => goTo(it.k)}
                className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {it.l}
                {it.k === 'notifications' && pendingNotifCount > 0 && (
                  <span className="min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] flex items-center justify-center">
                    {pendingNotifCount}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Header */}
        <div className="h-[64px] bg-white/95 backdrop-blur-xl border-b border-slate-200 flex items-center justify-between px-4 md:px-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-[14px] font-bold capitalize text-slate-900 truncate">
              {adminView === 'addProduct' ? (editingProduct ? 'Edit Product' : 'Add Product') : adminView}
            </span>
            <span className="hidden md:inline text-[11px] tracking-[0.08em] text-slate-400 border-l border-slate-200 pl-3 ml-1 font-medium">
              FIRST LOOK — SENDURAI
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => goTo('notifications')}
              aria-label={`Notifications (${pendingNotifCount} pending approval)`}
              title="Notifications & Approvals"
              className="relative w-9 h-9 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center transition-colors"
            >
              <Bell className="w-4 h-4" />
              {pendingNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[9.5px] font-bold flex items-center justify-center shadow-sm">
                  {pendingNotifCount}
                </span>
              )}
            </button>
            <Link
              to="/"
              className="hidden lg:flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 border border-slate-200 px-3.5 py-2 text-[11.5px] font-semibold text-slate-700 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" /> Live Store
            </Link>
            <button
              type="button"
              onClick={() => goTo('addProduct')}
              className="rounded-full bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-[11.5px] font-semibold shadow-sm shadow-rose-600/25 transition-colors flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Product
            </button>
          </div>
        </div>

        <div className="p-4 md:p-6 lg:p-8 max-w-[1360px] mx-auto">
          {adminView === 'overview' && <AdminOverview />}
          {adminView === 'products' && (
            <AdminProducts
              onAdd={() => goTo('addProduct')}
              onEdit={(p) => {
                setEditingProduct(p)
                setAdminView('addProduct')
              }}
            />
          )}
          {adminView === 'addProduct' && (
            <AdminAddProduct
              editing={editingProduct}
              onBack={() => goTo('products')}
              onSaved={() => {
                setEditingProduct(null)
                setAdminView('products')
              }}
            />
          )}
          {adminView === 'inventory' && <AdminInventory />}
          {adminView === 'orders' && (
            <AdminOrders onQueueChanged={() => setPendingNotifCount((c) => c + 1)} />
          )}
          {adminView === 'customers' && <AdminCustomers />}
          {adminView === 'categories' && <AdminCategories />}
          {adminView === 'offers' && <AdminOffers onQueueChanged={() => setPendingNotifCount((c) => c + 1)} />}
          {adminView === 'delivery' && <AdminDeliveryCharges />}
          {adminView === 'notifications' && (
            <AdminNotifications onPendingCountChange={setPendingNotifCount} />
          )}
          {adminView === 'analytics' && <AdminAnalytics />}
          {adminView === 'settings' && <AdminSettings />}
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- Overview */

function AdminOverview() {
  const [products, setProducts] = useState<Product[]>([])
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [orderError, setOrderError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const [productsRes, ordersRes] = await Promise.allSettled([
          fetchProducts({ featured: false }),
          fetchOrders({ limit: 100 })
        ])
        if (!mounted) return
        if (productsRes.status === 'fulfilled') {
          setProducts(productsRes.value.products ?? [])
        }
        if (ordersRes.status === 'fulfilled') {
          setOrders(ordersRes.value.orders)
        } else {
          setOrderError(
            ordersRes.reason instanceof Error ? ordersRes.reason.message : 'Could not load orders'
          )
        }
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [])

  const activeOrders = orders.filter((o) => (o.status || '').toLowerCase() !== 'cancelled')
  const revenue = activeOrders.reduce((sum, o) => sum + (o.total || 0), 0)
  const today = new Date().toDateString()
  const todayOrders = orders.filter((o) => o.createdAt && new Date(o.createdAt).toDateString() === today)
  const todaySales = todayOrders.reduce((sum, o) => sum + (o.total || 0), 0)
  const pendingOrders = orders.filter((o) =>
    ['confirmed', 'processing'].includes((o.status || '').toLowerCase())
  ).length
  const totalUnits = products.reduce((sum, p) => sum + (p.stock || 0), 0)
  const categories = getProductCategories(products).filter((c) => c !== 'All')
  const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5).length

  const cards = [
    { l: 'Total Revenue', v: formatINR(revenue), s: `${activeOrders.length} active orders` },
    { l: "Today's Sales", v: formatINR(todaySales), s: `${todayOrders.length} orders today` },
    { l: 'Total Orders', v: String(orders.length), s: `${pendingOrders} pending` },
    { l: 'Total Products', v: String(products.length), s: `${categories.length} categories · ${totalUnits} units` }
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="bebas text-[28px] tracking-wide">DASHBOARD OVERVIEW</h1>
        <p className="text-xs text-[#A1A1A1]">
          First Look Menswear · Sendurai · Live store metrics{lowStock ? ` · ${lowStock} low-stock SKUs` : ''}
        </p>
      </div>
      {loading ? (
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-8 text-center text-sm text-[#A1A1A1]">
          Loading live metrics…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {cards.map((card) => (
              <div key={card.l} className="bg-[#0F0F0F] border border-[#1C1C1C] p-4">
                <div className="text-[11px] tracking-[0.12em] text-[#A1A1A1]">{card.l}</div>
                <div className="text-[22px] font-bold mt-1">{card.v}</div>
                <div className="text-xs mt-1 text-[#A1A1A1]">{card.s}</div>
              </div>
            ))}
          </div>
          {orderError && (
            <div className="bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs px-3 py-2">
              Orders could not be loaded: {orderError}. Product metrics are still live.
            </div>
          )}
        </>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- Products */

function AdminProducts({ onAdd, onEdit }: { onAdd: () => void; onEdit: (p: Product) => void }) {
  const dialog = useDialog()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const data = await fetchProducts({ featured: false })
        if (mounted) {
          if (data.products) setProducts(data.products)
          else setError('Product API returned no catalogue data.')
        }
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load products')
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [])

  const categories = useMemo(() => {
    const result = getProductCategories(products)
    for (const option of CATEGORY_OPTIONS) {
      if (!result.some((c) => normalizeCategory(c) === normalizeCategory(option))) {
        result.push(option)
      }
    }
    return result
  }, [products])

  const handleDelete = async (product: Product) => {
    const ok = await dialog.confirm({
      title: 'Remove product?',
      message: `Remove "${product.name}" (${product.sku}) from the storefront? Order history will remain intact.`,
      confirmLabel: 'Remove Product',
      cancelLabel: 'Keep Product',
      variant: 'danger'
    })
    if (!ok) return
    setError(null)
    setDeletingId(product.id)
    try {
      await deleteProduct(product.id)
      setProducts((prev) => prev.filter((p) => p.id !== product.id))
      toast.success('Product removed', `${product.name} (${product.sku})`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete product'
      setError(msg)
      toast.error('Delete failed', msg)
    } finally {
      setDeletingId(null)
    }
  }

  const visible = products.filter((p) => {
    if (categoryFilter !== 'All' && normalizeCategory(p.category) !== normalizeCategory(categoryFilter)) {
      return false
    }
    if (!q.trim()) return true
    const needle = q.trim().toLowerCase()
    return `${p.name} ${p.sku} ${p.color} ${p.category}`.toLowerCase().includes(needle)
  })

  if (loading) {
    return (
      <div>
        <h1 className="bebas text-[24px] tracking-wide">PRODUCT MANAGEMENT</h1>
        <div className="text-[#A1A1A1] text-center py-20">Loading products…</div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap justify-between gap-3 mb-4">
        <div>
          <h1 className="bebas text-[24px] tracking-wide">PRODUCT MANAGEMENT</h1>
          <p className="text-xs text-[#A1A1A1]">{products.length} live products</p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold flex items-center gap-1 hover:bg-[#E4C284]"
        >
          <Plus className="w-4 h-4" /> Add New Product
        </button>
      </div>
      {error && (
        <div className="mb-4 bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2">
          {error}
        </div>
      )}
      <div className="flex flex-wrap gap-2 mb-4">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategoryFilter(c)}
            className={`whitespace-nowrap px-3 py-1.5 text-xs border ${
              normalizeCategory(categoryFilter) === normalizeCategory(c)
                ? 'bg-white text-black border-white'
                : 'bg-[#0F0F0F] border-[#1C1C1C] text-[#A1A1A1]'
            }`}
          >
            {c === 'All' ? 'All Categories' : c}
          </button>
        ))}
        <div className="ml-auto relative">
          <Search className="w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 text-[#A1A1A1]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search products"
            aria-label="Search products"
            className="bg-[#0F0F0F] border border-[#1C1C1C] pl-8 pr-3 py-1.5 text-xs w-[200px] outline-none focus:border-[#C6A66B]"
          />
        </div>
      </div>
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] overflow-x-auto">
        <table className="w-full text-xs min-w-[760px]">
          <thead className="bg-[#141414] text-[#A1A1A1]">
            <tr>
              <th className="text-left p-3">Product</th>
              <th className="text-left">SKU</th>
              <th className="text-left">Category</th>
              <th className="text-left">Price</th>
              <th className="text-left">Stock</th>
              <th className="text-left">Tags</th>
              <th className="text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[#A1A1A1]">
                  No products match this view.
                </td>
              </tr>
            ) : (
              visible.map((p) => (
                <tr key={p.id} className="border-t border-[#1C1C1C]">
                  <td className="p-3">
                    <div className="flex items-center gap-2.5">
                      {p.image ? (
                        <img
                          src={p.image}
                          alt={p.name}
                          className="w-9 h-11 object-cover bg-[#141414] shrink-0"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-9 h-11 bg-[#141414] shrink-0" />
                      )}
                      <div>
                        <div className="font-medium">{p.name}</div>
                        {p.color ? <div className="text-[10px] text-[#A1A1A1]">{p.color}</div> : null}
                      </div>
                    </div>
                  </td>
                  <td>{p.sku}</td>
                  <td>{p.category}</td>
                  <td>{formatINR(p.price)}</td>
                  <td className={p.stock === 0 ? 'text-red-400 font-semibold' : p.stock <= 5 ? 'text-amber-400' : ''}>
                    {p.stock}
                  </td>
                  <td>
                    <span className="text-[11px] bg-[#C6A66B]/20 text-[#C6A66B] px-1.5 py-0.5">
                      {(p.flags ?? []).join(' · ') || 'Visible'}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(p)}
                        className="bg-white text-black px-2 py-1 text-[11px] hover:bg-[#E4C284]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p)}
                        disabled={deletingId === p.id}
                        className="bg-[#1C1C1C] border border-[#292929] px-2 py-1 text-[11px] hover:border-red-500/40 hover:text-red-400 disabled:opacity-40"
                      >
                        {deletingId === p.id ? '…' : 'Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- Add / Edit product */

const ALL_SIZES = ['S', 'M', 'L', 'XL']

function AdminAddProduct({
  editing,
  onBack,
  onSaved
}: {
  editing: Product | null
  onBack: () => void
  onSaved: () => void
}) {
  const defaultCategory =
    editing?.category && editing.category !== 'Uncategorised' ? editing.category : 'Casual Wear'
  const [form, setForm] = useState(() => ({
    name: editing?.name || '',
    sku: editing?.sku || generateProductSku(defaultCategory),
    category: defaultCategory,
    description: editing?.description || '',
    color: editing?.color || '',
    price: editing?.price != null ? String(editing.price) : '',
    originalPrice: editing?.originalPrice != null ? String(editing.originalPrice) : '',
    stock: editing?.stock != null ? String(editing.stock) : '',
    imageUrl: editing?.imageUrl || editing?.image || '',
    sizes: editing?.sizes?.length ? editing.sizes : ALL_SIZES
  }))
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [skuAuto, setSkuAuto] = useState(!editing)
  const [saveStatus, setSaveStatus] = useState<{ ok: boolean; msg: string } | null>(null)
  const [sizeStock, setSizeStock] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {}
    for (const [size, qty] of Object.entries(editing?.sizeStock ?? {})) out[size] = String(qty)
    return out
  })
  const [colorHex, setColorHex] = useState<string | null>(null)
  const [detectingColor, setDetectingColor] = useState(false)
  const [liveCategories, setLiveCategories] = useState<string[]>([...CATEGORY_OPTIONS])
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Category list comes from the Categories admin (so newly added categories,
  // e.g. "Leather Jackets", appear in the product form immediately).
  useEffect(() => {
    let cancelled = false
    fetchCategories()
      .then((data) => {
        if (!cancelled) setLiveCategories(mergeCategoryOptions(data.categories ?? []))
      })
      .catch(() => {
        /* keep the built-in fallback list when the API is unreachable */
      })
    return () => {
      cancelled = true
    }
  }, [])

  const categoryOptions = useMemo(() => {
    const options: string[] = [...liveCategories]
    if (editing?.category && editing.category !== 'Uncategorised' && !options.includes(editing.category)) {
      options.push(editing.category)
    }
    if (!options.includes(form.category)) options.push(form.category)
    return options
  }, [editing, liveCategories, form.category])

  const selectedSizeStock = useMemo(() => {
    const entries: Array<[string, number]> = []
    for (const size of form.sizes) {
      const raw = sizeStock[size]
      if (raw === undefined || raw.trim() === '') continue
      const n = Number(raw)
      if (Number.isFinite(n) && n >= 0) entries.push([size, Math.trunc(n)])
    }
    return entries
  }, [form.sizes, sizeStock])

  const hasSizeStock = selectedSizeStock.length > 0

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const toggleSize = (size: string) => {
    const removing = form.sizes.includes(size)
    setForm((prev) => ({
      ...prev,
      sizes: removing ? prev.sizes.filter((s) => s !== size) : [...prev.sizes, size]
    }))
    setSizeStock((prev) => {
      const next = { ...prev }
      if (removing) delete next[size]
      else if (next[size] === undefined) next[size] = ''
      return next
    })
  }

  const runColorDetection = async (src: string): Promise<void> => {
    setDetectingColor(true)
    try {
      const detected = await detectImageColor(src)
      setColorHex(detected.hex)
      updateField('color', detected.name)
    } catch {
      /* leave the colour untouched if the image cannot be sampled (e.g. CORS) */
    } finally {
      setDetectingColor(false)
    }
  }

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return
    setSaveStatus(null)
    setUploading(true)
    try {
      const dataUrl = await fileToOptimizedImage(file)
      updateField('imageUrl', dataUrl)
      await runColorDetection(dataUrl)
    } catch (err) {
      setSaveStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Could not read image file'
      })
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const regenerateSku = (category = form.category) => {
    const next = generateProductSku(category)
    setSkuAuto(true)
    setForm((prev) => ({ ...prev, sku: next }))
    return next
  }

  const handleSave = async () => {
    setSaveStatus(null)
    const name = form.name.trim()
    const sku = form.sku.trim() || generateProductSku(form.category)
    const price = Number(form.price)
    const sizeStockMap: Record<string, number> = Object.fromEntries(selectedSizeStock)
    const stock = hasSizeStock
      ? selectedSizeStock.reduce((sum, [, qty]) => sum + qty, 0)
      : Number(form.stock || 0)
    const originalPrice = form.originalPrice.trim() ? Number(form.originalPrice) : null

    if (!name) {
      setSaveStatus({ ok: false, msg: 'Product name is required' })
      return
    }
    if (form.price.trim() === '' || Number.isNaN(price) || price < 0) {
      setSaveStatus({ ok: false, msg: 'Enter a valid selling price' })
      return
    }
    if (originalPrice !== null && (Number.isNaN(originalPrice) || originalPrice < price)) {
      setSaveStatus({ ok: false, msg: 'Original price must be greater than or equal to selling price' })
      return
    }
    if (Number.isNaN(stock) || stock < 0 || !Number.isInteger(stock)) {
      setSaveStatus({ ok: false, msg: 'Stock must be a whole number of 0 or more' })
      return
    }
    if (form.sizes.length === 0) {
      setSaveStatus({ ok: false, msg: 'Select at least one size' })
      return
    }

    setSaving(true)
    try {
      const payload = {
        sku,
        name,
        slug: buildProductSlug(name, sku),
        description: form.description.trim() || undefined,
        category: form.category,
        color: form.color.trim() || undefined,
        basePrice: price,
        originalPrice,
        stock,
        sizeStock: hasSizeStock || editing ? sizeStockMap : undefined,
        sizes: form.sizes,
        imageUrl: form.imageUrl.trim() || null,
        images: form.imageUrl.trim() ? [form.imageUrl.trim()] : [],
        isActive: true
      }
      if (editing) {
        await updateProduct(editing.id, payload)
      } else {
        await createProduct(payload)
      }
      setSaveStatus({ ok: true, msg: editing ? 'Product updated successfully' : 'Product created successfully' })
      window.setTimeout(onSaved, 600)
    } catch (err) {
      setSaveStatus({ ok: false, msg: err instanceof Error ? err.message : 'Save failed' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="text-xs text-[#A1A1A1] hover:text-white flex items-center gap-1 mb-4"
      >
        <ChevronRight className="w-4 h-4 rotate-180" /> Products
      </button>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <h1 className="bebas text-[24px] tracking-wide">
          {editing ? 'EDIT PRODUCT' : 'ADD NEW PRODUCT'}
        </h1>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || uploading}
          className={`bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold flex items-center gap-1 ${
            saving || uploading ? 'opacity-60 cursor-not-allowed' : 'hover:bg-[#E4C284]'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          {saving ? 'Saving…' : editing ? 'Update Product' : 'Save Product'}
        </button>
      </div>
      {saveStatus && (
        <div
          className={`mb-4 px-3 py-2 rounded text-xs font-medium ${
            saveStatus.ok
              ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
              : 'bg-red-500/10 border border-red-500/20 text-red-400'
          }`}
        >
          {saveStatus.msg}
        </div>
      )}

      <div className="grid lg:grid-cols-[1fr_340px] gap-5 items-start">
        {/* Left column — stacked form rows */}
        <div className="space-y-5 min-w-0">
          <section className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
            <h3 className="text-xs tracking-[0.15em] mb-4">PRODUCT INFORMATION</h3>
            <div className="space-y-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="product-name" className="text-[11px] text-[#A1A1A1]">
                  Product Name
                </label>
                <input
                  id="product-name"
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="e.g. Textured Charcoal Overshirt"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label htmlFor="product-sku" className="text-[11px] text-[#A1A1A1] flex items-center justify-between gap-2">
                    <span>SKU / Product Code</span>
                    <span className="text-[10px] text-[#C6A66B]">{skuAuto ? (editing ? 'saved' : 'auto-generated') : 'manual'}</span>
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="product-sku"
                      value={form.sku}
                      onChange={(e) => {
                        setSkuAuto(false)
                        updateField('sku', e.target.value.toUpperCase())
                      }}
                      placeholder="FL-OS-014"
                      className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B] font-mono tracking-wide"
                    />
                    <button
                      type="button"
                      onClick={() => regenerateSku()}
                      title="Generate a new product code"
                      aria-label="Generate a new product code"
                      className="px-3 border border-[#292929] text-[#A1A1A1] hover:text-white hover:border-[#C6A66B] transition-colors shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="product-category" className="text-[11px] text-[#A1A1A1]">
                    Category
                  </label>
                  <select
                    id="product-category"
                    value={form.category}
                    onChange={(e) => {
                      const nextCategory = e.target.value
                      setForm((prev) => ({
                        ...prev,
                        category: nextCategory,
                        sku: skuAuto ? generateProductSku(nextCategory) : prev.sku
                      }))
                    }}
                    className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                  >
                    {categoryOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="product-description" className="text-[11px] text-[#A1A1A1]">
                  Description
                </label>
                <textarea
                  id="product-description"
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  rows={3}
                  placeholder="Fabric, fit and styling details…"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label htmlFor="product-price" className="text-[11px] text-[#A1A1A1]">
                    Selling Price (INR)
                  </label>
                  <input
                    id="product-price"
                    type="number"
                    min={0}
                    value={form.price}
                    onChange={(e) => updateField('price', e.target.value)}
                    placeholder="2499"
                    className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="product-original-price" className="text-[11px] text-[#A1A1A1]">
                    Original Price (INR)
                  </label>
                  <input
                    id="product-original-price"
                    type="number"
                    min={0}
                    value={form.originalPrice}
                    onChange={(e) => updateField('originalPrice', e.target.value)}
                    placeholder="2999"
                    className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label htmlFor="product-stock" className="text-[11px] text-[#A1A1A1]">
                    Total Stock Quantity
                  </label>
                  <input
                    id="product-stock"
                    type="number"
                    min={0}
                    value={hasSizeStock ? String(selectedSizeStock.reduce((sum, [, qty]) => sum + qty, 0)) : form.stock}
                    onChange={(e) => updateField('stock', e.target.value)}
                    readOnly={hasSizeStock}
                    placeholder="18"
                    className={`w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B] ${
                      hasSizeStock ? 'text-[#A1A1A1] cursor-not-allowed' : ''
                    }`}
                  />
                  {hasSizeStock && (
                    <span className="text-[10px] text-[#C6A66B]">Calculated automatically from per-size stock below.</span>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] text-[#A1A1A1] flex items-center gap-1">
                    <Palette className="w-3 h-3" /> Colour (auto-detected)
                  </span>
                  <div className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm flex items-center gap-2 min-h-[42px]">
                    <span
                      aria-hidden="true"
                      className="w-5 h-5 rounded-full border border-white/20 shrink-0"
                      style={{ background: colorHex ?? (form.color ? '#6b6b6b' : '#1c1c1c') }}
                    />
                    <span className={form.color ? 'text-white' : 'text-[#A1A1A1]'}>
                      {detectingColor ? 'Detecting colour…' : form.color || 'Upload an image to detect'}
                    </span>
                    {form.imageUrl && !uploading && (
                      <button
                        type="button"
                        onClick={() => runColorDetection(form.imageUrl)}
                        disabled={detectingColor}
                        className="ml-auto text-[10px] text-[#C6A66B] hover:text-[#E4C284] disabled:opacity-50"
                        title="Detect dominant colour from the product image"
                      >
                        Re-detect
                      </button>
                    )}
                  </div>
                  <span className="text-[10px] text-[#A1A1A1]/70">
                    Picked automatically from the product image — no manual colour entry needed.
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="text-[11px] text-[#A1A1A1] mb-2">Available Sizes</div>
                  <div className="flex flex-wrap gap-2">
                    {ALL_SIZES.map((size) => {
                      const active = form.sizes.includes(size)
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => toggleSize(size)}
                          aria-pressed={active}
                          className={`w-11 h-9 border text-xs font-medium transition-colors ${
                            active
                              ? 'bg-white text-black border-white'
                              : 'bg-[#141414] border-[#292929] text-[#A1A1A1] hover:border-white/30'
                          }`}
                        >
                          {size}
                        </button>
                      )
                    })}
                  </div>
                  {form.sizes.length > 0 && (
                    <div className="mt-3">
                      <div className="text-[11px] text-[#A1A1A1] mb-2">Stock per Size (optional)</div>
                      <div className="grid grid-cols-2 gap-2">
                        {form.sizes.map((size) => (
                          <label key={size} className="flex items-center gap-2 bg-[#141414] border border-[#292929] px-2 py-1.5">
                            <span className="text-[11px] font-medium w-8 text-white">{size}</span>
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={sizeStock[size] ?? ''}
                              onChange={(e) => setSizeStock((prev) => ({ ...prev, [size]: e.target.value }))}
                              placeholder="0"
                              aria-label={`Stock quantity for size ${size}`}
                              className="w-full bg-transparent border-0 text-xs outline-none text-white placeholder:text-[#5a5a5a]"
                            />
                          </label>
                        ))}
                      </div>
                      <p className="text-[10px] text-[#A1A1A1]/70 mt-1">
                        Leave blank to use the single total stock quantity instead.
                      </p>
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[11px] text-[#A1A1A1] mb-2">Tags (automatic)</div>
                  <div className="bg-[#141414] border border-[#292929] p-3 text-[11px] leading-relaxed text-[#A1A1A1] space-y-1">
                    <p>
                      <span className="text-[#C6A66B] font-semibold">New Arrival</span> — uploaded in the last 30 days.
                    </p>
                    <p>
                      <span className="text-[#C6A66B] font-semibold">Trending</span> — products with sales (highest sellers first).
                    </p>
                    <p>
                      <span className="text-[#C6A66B] font-semibold">Featured</span> — everything else.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right column — product image */}
        <div className="space-y-5">
          <section className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
            <h3 className="text-xs tracking-[0.15em] mb-4">PRODUCT IMAGE</h3>

            <div className="aspect-square bg-[#141414] border border-dashed border-[#292929] overflow-hidden flex items-center justify-center">
              {form.imageUrl ? (
                <img
                  src={form.imageUrl}
                  alt="Product preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center px-4">
                  <Upload className="w-6 h-6 mx-auto text-[#A1A1A1] mb-2" />
                  <div className="text-[11px] text-[#A1A1A1]">No image selected yet</div>
                </div>
              )}
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="product-image-upload"
                  className={`w-full flex items-center justify-center gap-2 border border-[#292929] bg-[#141414] px-4 py-2.5 text-xs font-medium cursor-pointer transition-colors hover:border-[#C6A66B] ${
                    uploading ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? 'Processing image…' : form.imageUrl ? 'Replace Image' : 'Upload Product Image'}
                </label>
                <input
                  ref={fileInputRef}
                  id="product-image-upload"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => handleImageUpload(e.target.files?.[0])}
                />
                <p className="text-[10px] text-[#A1A1A1]/70 mt-2">
                  JPG, PNG or WebP up to 8 MB. The image is resized to 1200px and saved with the product.
                </p>
              </div>

              {form.imageUrl ? (
                <button
                  type="button"
                  onClick={() => updateField('imageUrl', '')}
                  className="w-full border border-[#292929] px-3 py-2 text-[11px] text-[#A1A1A1] hover:text-red-400 hover:border-red-500/40"
                >
                  Remove Image
                </button>
              ) : null}

              <div className="flex flex-col gap-1">
                <label htmlFor="product-image-url" className="text-[11px] text-[#A1A1A1]">
                  Or paste an image URL
                </label>
                <input
                  id="product-image-url"
                  value={form.imageUrl.startsWith('data:') ? '' : form.imageUrl}
                  onChange={(e) => updateField('imageUrl', e.target.value)}
                  onBlur={(e) => {
                    const v = e.target.value.trim()
                    if (v && !v.startsWith('data:')) void runColorDetection(v)
                  }}
                  placeholder="https://cdn.com/product/hero.webp"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                />
                {form.imageUrl.startsWith('data:') && (
                  <span className="text-[10px] text-emerald-400 mt-1">
                    Uploaded image is attached. Paste a URL to replace it.
                  </span>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- Inventory */

function AdminInventory() {
  const toast = useToast()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<InventoryStatusFilter>(
    DEFAULT_INVENTORY_FILTER.status
  )
  const [categoryFilter, setCategoryFilter] = useState(DEFAULT_INVENTORY_FILTER.category)
  const [search, setSearch] = useState(DEFAULT_INVENTORY_FILTER.search)
  const [exportFormat, setExportFormat] = useState<InventoryExportFormat>('csv')

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const data = await fetchProducts({ featured: false })
        if (mounted) setProducts(data.products ?? [])
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load inventory')
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [])

  const adjustStock = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta)
    if (nextStock === product.stock) return
    setError(null)
    setUpdatingId(product.id)
    try {
      await updateProduct(product.id, { stock: nextStock })
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, stock: nextStock } : p))
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update stock')
    } finally {
      setUpdatingId(null)
    }
  }

  const totalUnits = products.reduce((sum, p) => sum + p.stock, 0)
  const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5)
  const outOfStock = products.filter((p) => p.stock === 0)

  const categories = useMemo(() => inventoryCategories(products), [products])
  const filter = useMemo(
    () => ({ status: statusFilter, category: categoryFilter, search }),
    [statusFilter, categoryFilter, search]
  )
  const filteredProducts = useMemo(
    () => filterInventory(products, filter),
    [products, filter]
  )
  const filtersActive =
    statusFilter !== 'all' || categoryFilter !== 'all' || search.trim().length > 0

  const resetFilters = () => {
    setStatusFilter(DEFAULT_INVENTORY_FILTER.status)
    setCategoryFilter(DEFAULT_INVENTORY_FILTER.category)
    setSearch(DEFAULT_INVENTORY_FILTER.search)
  }

  const handleExport = () => {
    if (filteredProducts.length === 0) {
      toast.warning('Nothing to export', 'No inventory rows match the selected criteria.')
      return
    }
    const filename = downloadInventoryExport(
      filteredProducts,
      filter,
      exportFormat,
      new Date()
    )
    toast.success(
      'Inventory exported',
      `${filteredProducts.length} product${filteredProducts.length === 1 ? '' : 's'} saved as ${filename}`
    )
  }

  return (
    <div>
      <h1 className="bebas text-[24px] tracking-wide">INVENTORY MANAGEMENT</h1>
      <p className="text-xs text-[#A1A1A1]">Live stock ledger from the product catalogue</p>
      {error && (
        <div className="mt-3 bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2">
          {error}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-4">
          <div className="text-[11px] text-[#A1A1A1]">Overall Units</div>
          <div className="text-xl font-bold">{totalUnits}</div>
        </div>
        <div className="bg-amber-500/10 border border-amber-500/20 p-4">
          <div className="text-[11px] text-amber-400">Low-Stock Alerts</div>
          <div className="text-xl font-bold text-amber-400">{lowStock.length} SKUs</div>
        </div>
        <div className="bg-red-500/10 border border-red-500/20 p-4">
          <div className="text-[11px] text-red-400">Out of Stock</div>
          <div className="text-xl font-bold text-red-400">{outOfStock.length} SKUs</div>
        </div>
      </div>

      <div className="bg-[#0F0F0F] border border-[#1C1C1C] mt-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[180px]">
            <label htmlFor="inventory-search" className="text-[10px] text-[#A1A1A1] block mb-1">
              Search products
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#A1A1A1]" />
              <input
                id="inventory-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, SKU, colour, size or category"
                className="w-full bg-[#141414] border border-[#292929] pl-8 pr-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="inventory-status" className="text-[10px] text-[#A1A1A1] block mb-1">
              Stock criterion
            </label>
            <select
              id="inventory-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as InventoryStatusFilter)}
              className="bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] text-white"
            >
              {INVENTORY_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inventory-category" className="text-[10px] text-[#A1A1A1] block mb-1">
              Category
            </label>
            <select
              id="inventory-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] text-white"
            >
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inventory-format" className="text-[10px] text-[#A1A1A1] block mb-1">
              Export format
            </label>
            <select
              id="inventory-format"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as InventoryExportFormat)}
              className="bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] text-white"
            >
              <option value="csv">CSV (Excel)</option>
              <option value="json">JSON</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleExport}
            disabled={filteredProducts.length === 0}
            className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold hover:bg-[#E4C284] disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export {filteredProducts.length} row
            {filteredProducts.length === 1 ? '' : 's'}
          </button>
          {filtersActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="border border-[#292929] px-3 py-2 text-xs text-[#A1A1A1] hover:text-white"
            >
              Reset
            </button>
          )}
        </div>
        <p className="text-[10.5px] text-[#A1A1A1]/70 mt-2">
          Exports include exactly the rows matching the selected criteria and format — stock status,
          category and search. CSV opens directly in Excel / Google Sheets.
        </p>
      </div>

      <div className="bg-[#0F0F0F] border border-[#1C1C1C] mt-4 overflow-x-auto">
        <div className="flex items-center justify-between px-3 py-2 border-b border-[#1C1C1C] text-[10.5px] text-[#A1A1A1]">
          <span>
            Showing {filteredProducts.length} of {products.length} product
            {products.length === 1 ? '' : 's'}
          </span>
          {filtersActive && <span>Criteria active</span>}
        </div>
        <table className="w-full text-xs min-w-[720px]">
          <thead className="bg-[#141414] text-[#A1A1A1]">
            <tr>
              <th className="text-left p-3">Product</th>
              <th>SKU</th>
              <th>Colour</th>
              <th>Stock</th>
              <th>Status</th>
              <th>Adjust</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-[#A1A1A1]">
                  Loading inventory…
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-[#A1A1A1]">
                  No products in the catalogue.
                </td>
              </tr>
            ) : filteredProducts.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-[#A1A1A1]">
                  No products match the selected criteria.{' '}
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-[#C6A66B] underline hover:text-[#E4C284]"
                  >
                    Reset filters
                  </button>
                </td>
              </tr>
            ) : (
              filteredProducts.map((p) => {
                const stockState = inventoryStatus(p.stock)
                const status = inventoryStatusLabel(stockState)
                const badge =
                  stockState === 'out'
                    ? 'bg-red-500/20 text-red-400'
                    : stockState === 'low'
                      ? 'bg-amber-500/20 text-amber-400'
                      : 'bg-emerald-500/20 text-emerald-400'
                return (
                  <tr key={p.id} className="border-t border-[#1C1C1C]">
                    <td className="p-3">{p.name}</td>
                    <td className="text-center">{p.sku}</td>
                    <td className="text-center">{p.color || '—'}</td>
                    <td className="text-center font-semibold">{p.stock}</td>
                    <td className="text-center">
                      <span className={`px-2 py-1 ${badge}`}>{status}</span>
                    </td>
                    <td className="text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => adjustStock(p, -1)}
                          disabled={updatingId === p.id || p.stock === 0}
                          aria-label={`Decrease stock for ${p.name}`}
                          className="w-7 h-7 border border-[#292929] hover:border-white/40 disabled:opacity-30 inline-flex items-center justify-center"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustStock(p, 1)}
                          disabled={updatingId === p.id}
                          aria-label={`Increase stock for ${p.name}`}
                          className="w-7 h-7 border border-[#292929] hover:border-white/40 disabled:opacity-30 inline-flex items-center justify-center"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- Orders */

function AdminOrders({ onQueueChanged }: { onQueueChanged?: () => void }) {
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null)

  useEffect(() => {
    let mounted = true
    const timer = window.setTimeout(
      () => {
        ;(async () => {
          try {
            const data = await fetchOrders({
              limit: 100,
              q: search.trim() || undefined
            })
            if (!mounted) return
            setOrders(data.orders)
            setError(null)
          } catch (err) {
            if (mounted) setError(err instanceof Error ? err.message : 'Failed to load orders')
          } finally {
            if (mounted) setLoading(false)
          }
        })()
      },
      search.trim() ? 300 : 0
    )
    return () => {
      mounted = false
      window.clearTimeout(timer)
    }
  }, [search])

  const handleOrderUpdated = (updated: OrderRecord) => {
    const key = updated.orderCode || updated.id
    setOrders((prev) =>
      prev.map((o) => ((o.orderCode || o.id) === key ? { ...o, ...updated } : o))
    )
    setSelectedOrder((prev) =>
      prev && (prev.orderCode || prev.id) === key ? { ...prev, ...updated } : prev
    )
  }

  if (selectedOrder) {
    return (
      <AdminOrderDetail
        order={selectedOrder}
        onBack={() => setSelectedOrder(null)}
        onOrderUpdated={handleOrderUpdated}
        onQueueChanged={onQueueChanged}
      />
    )
  }

  const statuses = ['confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'refunded']
  const matchesFilter = (o: OrderRecord, filter: string) =>
    filter === 'All' || normalizeOrderStatus(o.status) === filter
  const visible = orders.filter((o) => matchesFilter(o, statusFilter))
  const countFor = (status: string) => orders.filter((o) => matchesFilter(o, status)).length

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="bebas text-[24px] tracking-wide">ORDER MANAGEMENT</h1>
        <div className="relative w-full sm:w-[300px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#666]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order code, name, phone, email…"
            aria-label="Search orders"
            className="w-full bg-[#0F0F0F] border border-[#1C1C1C] rounded-lg pl-8 pr-3 py-2 text-xs text-white placeholder:text-[#666] outline-none focus:border-[#C6A66B]"
          />
        </div>
      </div>
      {error && (
        <div className="mt-3 bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2">
          {error}
        </div>
      )}
      <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
        {['All', ...statuses].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`whitespace-nowrap px-3 py-1.5 text-xs border capitalize ${
              statusFilter === s
                ? 'bg-white text-black border-white'
                : 'bg-[#0F0F0F] border-[#1C1C1C] text-[#A1A1A1]'
            }`}
          >
            {s === 'All' ? 'All' : orderStatusLabel(s)} ({countFor(s)})
          </button>
        ))}
      </div>
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] mt-4 overflow-x-auto">
        <table className="w-full text-xs min-w-[960px]">
          <thead className="bg-[#141414] text-[#A1A1A1]">
            <tr>
              <th className="text-left p-3">Order ID</th>
              <th className="text-left">Customer</th>
              <th className="text-left">Payment</th>
              <th className="text-left">Subtotal</th>
              <th className="text-left">Delivery</th>
              <th className="text-left">Total</th>
              <th className="text-left">Status</th>
              <th className="text-left">Placed</th>
              <th className="text-left">Details</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-[#A1A1A1]">
                  Loading orders…
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-[#A1A1A1]">
                  {search.trim() ? 'No orders match your search.' : 'No orders found.'}
                </td>
              </tr>
            ) : (
              visible.map((o) => (
                <tr key={o.id} className="border-t border-[#1C1C1C]">
                  <td className="p-3 font-mono">{o.orderCode || o.id}</td>
                  <td>{o.customerName}</td>
                  <td>
                    {o.paymentMethod}
                    {o.paymentStatus ? ` · ${o.paymentStatus}` : ''}
                  </td>
                  <td>{formatINR(o.subtotal ?? Math.max(0, (o.total || 0) - (o.delivery || 0) + (o.discount || 0)))}</td>
                  <td className="text-[#C6A66B] font-medium">{formatINR(o.delivery ?? 0)}</td>
                  <td>{formatINR(o.total)}</td>
                  <td>
                    <span className={`px-2 py-1 text-[10px] rounded capitalize ${statusClass(o.status)}`}>
                      {orderStatusLabel(o.status)}
                    </span>
                  </td>
                  <td>{formatDate(o.createdAt)}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(o)}
                      className="bg-white text-black px-2 py-1 hover:bg-[#E4C284]"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const TARGET_META: Record<
  OrderStatusTarget,
  {
    label: string
    confirmLabel: string
    variant: 'primary' | 'danger' | 'success' | 'warning'
    classes: string
  }
> = {
  packed: {
    label: 'Mark as Packed',
    confirmLabel: 'Mark Packed',
    variant: 'primary',
    classes: 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500/40'
  },
  shipped: {
    label: 'Mark as Shipped',
    confirmLabel: 'Mark Shipped',
    variant: 'primary',
    classes: 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500/40'
  },
  delivered: {
    label: 'Mark as Delivered',
    confirmLabel: 'Mark Delivered',
    variant: 'success',
    classes: 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500/40'
  },
  cancelled: {
    label: 'Cancel Order',
    confirmLabel: 'Cancel Order',
    variant: 'danger',
    classes: 'bg-transparent hover:bg-red-500/10 text-red-400 border-red-500/40'
  },
  refunded: {
    label: 'Mark as Refunded',
    confirmLabel: 'Mark Refunded',
    variant: 'warning',
    classes: 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40'
  }
}

const DELIVERY_BADGE_STYLES: Record<string, string> = {
  emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  red: 'bg-red-500/15 text-red-400 border-red-500/30',
  slate: 'bg-white/5 text-[#A1A1A1] border-[#2A2A2A]'
}

function AdminOrderDetail({
  order,
  onBack,
  onOrderUpdated,
  onQueueChanged
}: {
  order: OrderRecord
  onBack: () => void
  onOrderUpdated?: (order: OrderRecord) => void
  onQueueChanged?: () => void
}) {
  const dialog = useDialog()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [queuing, setQueuing] = useState(false)
  const [resending, setResending] = useState(false)
  const [carrier, setCarrier] = useState(order.trackingCarrier || '')
  const [tracking, setTracking] = useState(order.trackingNumber || '')
  const [lastNotification, setLastNotification] = useState<NotificationRecord | null>(null)
  const items = order.items ?? []
  const code = order.orderCode || order.id
  const currentStatus = normalizeOrderStatus(order.status)
  const stageIdx = orderStageIndex(order.status)
  const targets = nextOrderStatuses(order.status)
  const canShip = targets.includes('shipped')
  const stageDates: Array<string | null | undefined> = [
    order.createdAt,
    order.packedAt,
    order.shippedAt,
    order.deliveredAt
  ]
  const isClosed = currentStatus === 'cancelled' || currentStatus === 'refunded'

  const handleStatusAction = async (target: OrderStatusTarget) => {
    const meta = TARGET_META[target]
    const preview = buildOrderStatusPreview(
      {
        orderCode: code,
        customerName: order.customerName,
        total: order.total,
        trackingCarrier: target === 'shipped' ? carrier : '',
        trackingNumber: target === 'shipped' ? tracking : ''
      },
      target
    )
    const deliveryNote = order.email
      ? `An email will also be sent to ${order.email}.`
      : 'No customer email is on file, so this update will appear in the customer account in-app only.'
    const ok = await dialog.confirm({
      title: `${meta.label}?`,
      message: `Order ${code} will be marked as ${orderStatusLabel(target)}.\n\nCustomer message:\n"${preview.title}"\n${preview.message}\n\n${deliveryNote}`,
      confirmLabel: meta.confirmLabel,
      cancelLabel: 'Cancel',
      variant: meta.variant
    })
    if (!ok) return
    setBusy(true)
    try {
      const res = await updateOrderStatus({
        orderCode: code,
        status: target,
        ...(target === 'shipped'
          ? {
              trackingCarrier: carrier.trim() || undefined,
              trackingNumber: tracking.trim() || undefined
            }
          : {})
      })
      onOrderUpdated?.(res.order)
      setLastNotification(res.notification)
      if (target === 'shipped') {
        setCarrier(res.order.trackingCarrier || '')
        setTracking(res.order.trackingNumber || '')
      }
      const email = res.notification.delivery?.email
      if (email?.status === 'sent') {
        toast.success(
          `Order marked ${orderStatusLabel(target)}`,
          `Customer email sent${email.to ? ` to ${email.to}` : ''}.`
        )
      } else {
        toast.warning(
          `Order marked ${orderStatusLabel(target)}`,
          `In-app notification saved. ${email?.reason || 'Email was not sent.'}`
        )
      }
    } catch (err) {
      toast.error('Could not update order', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  const handleResend = async () => {
    if (!lastNotification || lastNotification.audience === 'all') return
    setResending(true)
    try {
      const res = await reviewNotification(lastNotification.id, 'resend')
      setLastNotification(res.notification)
      const email = res.notification.delivery?.email
      if (email?.status === 'sent') {
        toast.success('Email resent', email.to ? `Sent to ${email.to}.` : 'Customer email sent.')
      } else {
        toast.warning('Email not sent', email?.reason || 'The email provider did not accept the message.')
      }
    } catch (err) {
      toast.error('Could not resend email', err instanceof Error ? err.message : undefined)
    } finally {
      setResending(false)
    }
  }

  const handleQueueOrderUpdate = async () => {
    if (!order.email && !order.phone) {
      toast.warning('No contact info', 'This order has no email or phone number to notify.')
      return
    }
    const ok = await dialog.confirm({
      title: 'Queue customer order update?',
      message: `Draft a status update notification for order ${code} (${orderStatusLabel(order.status)})? It will wait in the Notifications panel for your approval before sending.`,
      confirmLabel: 'Queue for Approval',
      cancelLabel: 'Cancel',
      variant: 'primary'
    })
    if (!ok) return
    setQueuing(true)
    try {
      await queueNotification({
        type: 'order_update',
        audience: 'customer',
        recipientEmail: order.email || null,
        recipientPhone: order.phone || null,
        recipientName: order.customerName || null,
        title: `Order ${code} — ${orderStatusLabel(order.status).toUpperCase()}`,
        message: `Hi ${order.customerName || 'Customer'}, your order ${code} is currently marked as "${orderStatusLabel(order.status)}". Total: ${formatINR(order.total)}.`,
        metadata: { orderId: order.id, orderCode: code, status: currentStatus }
      })
      onQueueChanged?.()
      toast.success('Queued for approval', 'Open Notifications to review and confirm sending.')
    } catch (err) {
      toast.error('Could not queue update', err instanceof Error ? err.message : undefined)
    } finally {
      setQueuing(false)
    }
  }

  const deliverySummary = lastNotification
    ? describeEmailDelivery(lastNotification.delivery?.email)
    : null

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="text-xs text-[#A1A1A1] hover:text-white flex items-center gap-1 mb-4"
      >
        <ChevronRight className="w-4 h-4 rotate-180" /> Orders
      </button>
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <h1 className="bebas text-[24px]">ORDER {code}</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={queuing}
            onClick={() => void handleQueueOrderUpdate()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#292929] bg-[#141414] text-xs font-medium text-[#E4C284] hover:border-[#C6A66B] disabled:opacity-50"
          >
            <Bell className="w-3.5 h-3.5" />
            {queuing ? 'Queuing…' : 'Notify Customer (Approval)'}
          </button>
          <span className={`px-3 py-1 text-xs capitalize rounded ${statusClass(order.status)}`}>
            {orderStatusLabel(order.status)}
          </span>
        </div>
      </div>

      {/* Fulfilment progress */}
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-4 sm:p-5 mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-xs tracking-[0.15em]">FULFILMENT STATUS</h3>
          {isClosed && (
            <span className="text-[11px] text-red-400">
              {orderStatusLabel(order.status)}
              {order.cancelledAt ? ` on ${formatDate(order.cancelledAt)}` : ''}
            </span>
          )}
        </div>
        <div className="flex items-start gap-1 sm:gap-2">
          {ORDER_STAGES.map((stage, i) => {
            const reached = stageIdx >= i
            const current = stageIdx === i
            return (
              <div key={stage} className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 border ${
                      reached
                        ? 'bg-[#C6A66B] text-black border-[#C6A66B]'
                        : 'bg-[#141414] text-[#666] border-[#2A2A2A]'
                    } ${current ? 'ring-2 ring-[#C6A66B]/40' : ''}`}
                  >
                    {reached ? <Check className="w-3.5 h-3.5" /> : i + 1}
                  </div>
                  {i < ORDER_STAGES.length - 1 && (
                    <div
                      className={`h-[2px] flex-1 rounded-full ${
                        stageIdx > i ? 'bg-[#C6A66B]' : 'bg-[#222]'
                      }`}
                    />
                  )}
                </div>
                <div className={`mt-2 text-[11px] font-medium ${reached ? 'text-white' : 'text-[#666]'}`}>
                  {stage}
                </div>
                <div className="text-[10px] text-[#777] mt-0.5">
                  {reached && stageDates[i] ? formatDate(stageDates[i] || undefined) : '—'}
                </div>
              </div>
            )
          })}
        </div>

        {/* Next actions */}
        <div className="mt-5 border-t border-[#1C1C1C] pt-4">
          {targets.length === 0 ? (
            <p className="text-[11px] text-[#777]">
              This order is {orderStatusLabel(order.status).toLowerCase()} and cannot be moved further.
            </p>
          ) : (
            <>
              {canShip && (
                <div className="grid sm:grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-[#A1A1A1] mb-1">
                      Courier partner
                    </label>
                    <select
                      value={carrier}
                      onChange={(e) => setCarrier(e.target.value)}
                      className="w-full bg-[#141414] border border-[#2A2A2A] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#C6A66B]"
                    >
                      <option value="">Select courier (optional)</option>
                      {COURIER_OPTIONS.map((c) => (
                        <option key={c.key} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                      {carrier && !COURIER_OPTIONS.some((c) => c.name === carrier) && (
                        <option value={carrier}>{carrier}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-[#A1A1A1] mb-1">
                      Tracking number (optional)
                    </label>
                    <input
                      value={tracking}
                      onChange={(e) => setTracking(e.target.value)}
                      maxLength={120}
                      placeholder="e.g. ST123456789IN"
                      className="w-full bg-[#141414] border border-[#2A2A2A] rounded-lg px-3 py-2 text-xs text-white placeholder:text-[#555] outline-none focus:border-[#C6A66B]"
                    />
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {targets.map((target) => {
                  const meta = TARGET_META[target]
                  return (
                    <button
                      key={target}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleStatusAction(target)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 ${meta.classes}`}
                    >
                      {target === 'shipped' && <Truck className="w-3.5 h-3.5" />}
                      {meta.label}
                    </button>
                  )
                })}
              </div>
              <p className="text-[10.5px] text-[#777] mt-2">
                You will preview the exact customer message before it is sent. Packed, Shipped, Delivered and
                cancellation updates notify the customer in-app and by email when a customer email is on file.
              </p>
            </>
          )}
        </div>

        {/* Last automatic notification result */}
        {lastNotification && deliverySummary && (
          <div className="mt-4 rounded-lg border border-[#1C1C1C] bg-[#141414] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-[#A1A1A1]">
                Sent for this update: <span className="text-white font-medium">{lastNotification.title}</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                    DELIVERY_BADGE_STYLES[deliverySummary.tone] || DELIVERY_BADGE_STYLES.slate
                  }`}
                >
                  {deliverySummary.label}
                </span>
                {!isEmailSent(lastNotification.delivery) &&
                  lastNotification.recipientEmail &&
                  lastNotification.audience !== 'all' && (
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => void handleResend()}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#C6A66B]/40 text-[10px] font-semibold text-[#E4C284] hover:bg-[#C6A66B]/10 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${resending ? 'animate-spin' : ''}`} />
                      {resending ? 'Resending…' : 'Resend email'}
                    </button>
                  )}
              </div>
            </div>
            {deliverySummary.detail && (
              <p className="text-[10.5px] text-[#888] mt-1.5 leading-relaxed">{deliverySummary.detail}</p>
            )}
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mt-4">
        <div className="lg:col-span-2 bg-[#0F0F0F] border border-[#1C1C1C] p-5">
          <h3 className="text-xs tracking-[0.15em] mb-3">ORDERED ITEMS</h3>
          {items.length === 0 ? (
            <p className="text-xs text-[#A1A1A1]">
              No line items were returned for this order.
            </p>
          ) : (
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="flex justify-between gap-3 bg-[#141414] border border-[#1C1C1C] p-3"
                >
                  <span className="text-xs">
                    {item.name}
                    {item.size ? ` · Size ${item.size}` : ''} · Qty {item.qty}
                  </span>
                  <span className="text-xs font-semibold">
                    {formatINR(item.price * item.qty)}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 space-y-1.5 text-xs border-t border-[#1C1C1C] pt-3">
            <div className="flex justify-between text-[#A1A1A1]">
              <span>Subtotal</span>
              <span>{formatINR(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#A1A1A1]">
              <span>Discount</span>
              <span>-{formatINR(order.discount)}</span>
            </div>
            <div className="flex justify-between text-[#A1A1A1]">
              <span>Delivery</span>
              <span>{formatINR(order.delivery)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm pt-1">
              <span>Total Amount</span>
              <span>{formatINR(order.total)}</span>
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
            <h3 className="text-xs tracking-[0.15em] mb-2">CUSTOMER DETAILS</h3>
            <div className="text-xs leading-relaxed">
              {order.customerName}
              <br />
              {order.phone}
              {order.email ? (
                <>
                  <br />
                  {order.email}
                </>
              ) : null}
              {order.city ? (
                <>
                  <br />
                  {order.city}
                </>
              ) : null}
              {order.address ? (
                <>
                  <br />
                  {order.address}
                </>
              ) : null}
            </div>
          </div>
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
            <h3 className="text-xs tracking-[0.15em] mb-2">PAYMENT</h3>
            <div className="text-xs">
              {order.paymentMethod}
              {order.paymentStatus ? ` · ${order.paymentStatus}` : ''}
              <br />
              <span className="text-[#A1A1A1]">Placed {formatDate(order.createdAt)}</span>
            </div>
          </div>
          {(order.trackingCarrier || order.trackingNumber) && (
            <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
              <h3 className="text-xs tracking-[0.15em] mb-2">SHIPMENT TRACKING</h3>
              <div className="text-xs space-y-1">
                {order.trackingCarrier && (
                  <div>
                    <span className="text-[#A1A1A1]">Courier: </span>
                    {order.trackingCarrier}
                  </div>
                )}
                {order.trackingNumber && (
                  <div>
                    <span className="text-[#A1A1A1]">Tracking No: </span>
                    <span className="font-mono">{order.trackingNumber}</span>
                  </div>
                )}
                {order.shippedAt && (
                  <div className="text-[#A1A1A1]">Shipped {formatDate(order.shippedAt)}</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- Customers */

function AdminCustomers() {
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [registered, setRegistered] = useState<CustomerRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const [ordersResult, customersResult] = await Promise.all([
          fetchOrders({ limit: 100 }),
          fetchCustomers().catch(() => ({ customers: [] as CustomerRecord[], storage: 'memory' }))
        ])
        if (!mounted) return
        setOrders(ordersResult.orders)
        setRegistered(customersResult.customers)
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load customers')
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [])

  const customers = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string
        contact: string
        email: string
        city: string
        orders: number
        total: number
        last: string
        registered: boolean
      }
    >()

    // Aggregate orders per customer key first so registered accounts and guest
    // orders never double-count when both sources contain the same person.
    const orderAgg = new Map<
      string,
      { count: number; total: number; last: string; city: string; name: string; phone: string }
    >()
    for (const order of orders) {
      const key = (order.email || order.phone || order.customerName || '').toLowerCase()
      if (!key) continue
      const prev = orderAgg.get(key)
      if (prev) {
        prev.count += 1
        prev.total += order.total || 0
        if (order.city && prev.city === '—') prev.city = order.city
        if (new Date(order.createdAt).getTime() > new Date(prev.last).getTime()) prev.last = order.createdAt
      } else {
        orderAgg.set(key, {
          count: 1,
          total: order.total || 0,
          last: order.createdAt,
          city: order.city || '—',
          name: order.customerName || '—',
          phone: order.phone || '—'
        })
      }
    }

    // 1. Registered accounts from public.profiles (synced with Admin Customers)
    for (const c of registered) {
      const key = (c.email || c.id || '').toLowerCase()
      if (!key) continue
      const agg = orderAgg.get(key)
      map.set(key, {
        name: c.fullName || agg?.name || '—',
        contact: c.phone || agg?.phone || '—',
        email: c.email || '—',
        city: agg?.city || '—',
        orders: Math.max(c.orders || 0, agg?.count || 0),
        total: Math.max(c.totalSpent || 0, agg?.total || 0),
        last:
          agg && new Date(agg.last).getTime() > new Date(c.lastOrderAt || c.createdAt).getTime()
            ? agg.last
            : c.lastOrderAt || c.createdAt,
        registered: true
      })
    }

    // 2. Guest buyers (orders without a registered account)
    for (const [key, agg] of orderAgg) {
      if (map.has(key)) continue
      map.set(key, {
        name: agg.name,
        contact: agg.phone,
        email: orders.find((o) => (o.email || '').toLowerCase() === key)?.email || '—',
        city: agg.city,
        orders: agg.count,
        total: agg.total,
        last: agg.last,
        registered: false
      })
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.last).getTime() - new Date(a.last).getTime()
    )
  }, [orders, registered])

  return (
    <div>
      <h1 className="bebas text-[24px] tracking-wide">CUSTOMER MANAGEMENT</h1>
      <p className="text-xs text-[#A1A1A1]">
        Registered accounts ({registered.length}) and live store orders ({orders.length})
      </p>
      {error && (
        <div className="mt-3 bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2">
          {error}
        </div>
      )}
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] mt-4 overflow-x-auto">
        <table className="w-full text-xs min-w-[820px]">
          <thead className="bg-[#141414] text-[#A1A1A1]">
            <tr>
              <th className="text-left p-3">Customer</th>
              <th className="text-left">Contact</th>
              <th className="text-left">Email</th>
              <th className="text-left">City</th>
              <th className="text-left">Orders</th>
              <th className="text-left">Total Purchases</th>
              <th className="text-left">Last Activity</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[#A1A1A1]">
                  Loading customers…
                </td>
              </tr>
            ) : customers.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[#A1A1A1]">
                  No registered customers or orders yet.
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={`${c.contact}-${c.email}`} className="border-t border-[#1C1C1C]">
                  <td className="p-3">
                    <span className="font-medium text-white">{c.name}</span>
                    {c.registered ? (
                      <span className="ml-2 text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                        Registered
                      </span>
                    ) : (
                      <span className="ml-2 text-[9px] px-1.5 py-0.5 rounded bg-white/5 border border-[#292929] text-[#A1A1A1]">
                        Guest order
                      </span>
                    )}
                  </td>
                  <td>{c.contact}</td>
                  <td>{c.email}</td>
                  <td>{c.city}</td>
                  <td>{c.orders}</td>
                  <td>{formatINR(c.total)}</td>
                  <td>{formatDate(c.last)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- Categories */

function AdminCategories() {
  const dialog = useDialog()
  const toast = useToast()
  const [categories, setCategories] = useState<CategoryRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const categoryImageRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState({
    name: '',
    slug: '',
    description: '',
    image_url: '',
    is_active: true,
    sort_order: '0'
  })

  const openCreateForm = () => {
    setEditingId(null)
    setError(null)
    setSaved(null)
    setForm({ name: '', slug: '', description: '', image_url: '', is_active: true, sort_order: '0' })
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingId(null)
    setForm({ name: '', slug: '', description: '', image_url: '', is_active: true, sort_order: '0' })
    setError(null)
  }

  const handleCategoryImageUpload = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setUploadingImage(true)
    try {
      const dataUrl = await fileToOptimizedImage(file)
      setForm((prev) => ({ ...prev, image_url: dataUrl }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read image file')
    } finally {
      setUploadingImage(false)
      if (categoryImageRef.current) categoryImageRef.current.value = ''
    }
  }

  const loadCategories = async () => {
    setError(null)
    try {
      const data = await fetchCategories()
      setCategories(data.categories)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load categories')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCategories()
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaved(null)
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: form.description.trim() || undefined,
        image_url: form.image_url.trim() || null,
        is_active: form.is_active,
        sort_order: Number(form.sort_order || 0)
      }
      if (editingId) {
        await updateCategory(editingId, payload)
        setSaved('Category updated successfully.')
      } else {
        await createCategory(payload)
        setSaved('Category created successfully.')
      }
      setEditingId(null)
      setShowForm(false)
      setForm({ name: '', slug: '', description: '', image_url: '', is_active: true, sort_order: '0' })
      await loadCategories()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save category')
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (cat: CategoryRecord) => {
    setEditingId(cat.id)
    setShowForm(true)
    setSaved(null)
    setError(null)
    setForm({
      name: cat.name,
      slug: cat.slug,
      description: cat.description || '',
      image_url: cat.image_url || '',
      is_active: cat.is_active,
      sort_order: String(cat.sort_order)
    })
  }

  const handleCancelEdit = () => {
    closeForm()
    setSaved(null)
  }

  const handleToggle = async (cat: CategoryRecord) => {
    try {
      await updateCategory(cat.id, { is_active: !cat.is_active })
      await loadCategories()
      setSaved(`Category ${cat.name} ${cat.is_active ? 'paused' : 'activated'}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle category')
    }
  }

  const handleDelete = async (id: string) => {
    const ok = await dialog.confirm({
      title: 'Delete category?',
      message: 'Products assigned to this category will keep their existing category reference.',
      confirmLabel: 'Delete Category',
      cancelLabel: 'Cancel',
      variant: 'danger'
    })
    if (!ok) return
    try {
      await deleteCategory(id)
      await loadCategories()
      setSaved('Category deleted.')
      toast.success('Category deleted')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete category'
      setError(msg)
      toast.error('Delete failed', msg)
    }
  }

  if (loading) {
    return (
      <div>
        <h1 className="bebas text-[24px] tracking-wide">CATEGORY MANAGEMENT</h1>
        <div className="text-center text-sm text-[#A1A1A1] py-12">Loading categories…</div>
      </div>
    )
  }

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="bebas text-[24px] tracking-wide">CATEGORY MANAGEMENT</h1>
          <p className="text-xs text-[#A1A1A1]">Create, edit, and organize product categories.</p>
        </div>
        <button
          type="button"
          onClick={() => (showForm || editingId ? closeForm() : openCreateForm())}
          className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold hover:bg-[#E4C284] flex items-center gap-1.5"
        >
          {showForm || editingId ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {showForm || editingId ? 'Close' : 'Add Category'}
        </button>
      </div>

      {(showForm || editingId) && (
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg mb-4 max-w-[560px]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold">{editingId ? 'Edit Category' : 'Create Category'}</h2>
          <button
            type="button"
            onClick={closeForm}
            aria-label="Close category form"
            title="Close"
            className="p-1 text-[#A1A1A1] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-[#A1A1A1] block mb-1">Name</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Shirts"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div>
                <label className="text-[10px] text-[#A1A1A1] block mb-1">Slug</label>
                <input
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  placeholder="e.g. shirts"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-[10px] text-[#A1A1A1] block mb-1">Description</label>
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Optional description"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-[10px] text-[#A1A1A1] block mb-1">Category Image</label>
                {form.image_url ? (
                  <div className="mb-2 relative w-full h-28 bg-[#141414] border border-dashed border-[#292929] overflow-hidden flex items-center justify-center">
                    <img src={form.image_url} alt="Category preview" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, image_url: '' })}
                      aria-label="Remove category image"
                      className="absolute top-1.5 right-1.5 bg-black/70 text-white p-1 hover:text-red-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : null}
                <div className="flex gap-2">
                  <label
                    htmlFor="category-image-upload"
                    className={`flex-1 flex items-center justify-center gap-1.5 border border-[#292929] bg-[#141414] px-3 py-2 text-xs cursor-pointer hover:border-[#C6A66B] transition-colors ${
                      uploadingImage ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingImage ? 'Processing…' : form.image_url ? 'Replace Image' : 'Upload Image'}
                  </label>
                  <input
                    ref={categoryImageRef}
                    id="category-image-upload"
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => handleCategoryImageUpload(e.target.files?.[0])}
                  />
                </div>
                <input
                  value={form.image_url.startsWith('data:') ? '' : form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  placeholder="Or paste an image URL (https://...)"
                  aria-label="Category image URL"
                  className="w-full mt-2 bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                />
                {form.image_url.startsWith('data:') && (
                  <span className="text-[10px] text-emerald-400">Uploaded image attached. Paste a URL to replace it.</span>
                )}
              </div>
              <div>
                <label className="text-[10px] text-[#A1A1A1] block mb-1">Sort Order</label>
                <input
                  type="number"
                  value={form.sort_order}
                  onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
                  placeholder="0"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div className="md:col-span-2 flex items-center gap-2">
                <label className="text-[10px] text-[#A1A1A1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="accent-[#C6A66B]"
                  />
                  Active
                </label>
              </div>
            </div>
            {error && <div className="text-xs text-red-400">{error}</div>}
            {saved && <div className="text-xs text-emerald-400">{saved}</div>}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 bg-[#C6A66B] text-black py-2 text-xs font-semibold hover:bg-[#E4C284] disabled:opacity-50"
              >
                {saving ? 'Saving…' : editingId ? 'Update Category' : 'Create Category'}
              </button>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-3 py-2 text-xs text-[#A1A1A1] border border-[#292929] hover:text-white"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg max-w-[560px]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Categories</h2>
          {error && <span className="text-xs text-red-400">{error}</span>}
        </div>
        {saved && <div className="mb-3 text-xs text-emerald-400">{saved}</div>}
        {categories.length === 0 ? (
          <div className="text-center py-6 text-xs text-[#A1A1A1]">
            No categories yet. Create your first category above.
          </div>
        ) : (
          <div className="space-y-2">
            {categories.map((c) => (
              <div
                key={c.id}
                className={`p-3 border rounded bg-[#141414] flex items-center justify-between gap-3 ${
                  c.is_active ? 'border-[#292929]' : 'border-red-500/20'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-bold text-white">{c.name}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#292929] text-[#A1A1A1] border border-[#292929]/50">
                      {c.slug}
                    </span>
                    {c.is_active ? (
                      <span className="text-[10px] text-emerald-400">● Active</span>
                    ) : (
                      <span className="text-[10px] text-red-400">● Paused</span>
                    )}
                  </div>
                  {c.description && (
                    <div className="text-[10px] text-[#A1A1A1] truncate">{c.description}</div>
                  )}
                  <div className="text-[10px] text-[#A1A1A1] mt-1">
                    Sort order: {c.sort_order} · Created {new Date(c.created_at).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => handleEdit(c)}
                    className="p-1.5 text-[#A1A1A1] hover:text-white transition-colors"
                    title="Edit"
                  >
                    <Edit className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle(c)}
                    className="p-1.5 text-[#A1A1A1] hover:text-white transition-colors"
                    title={c.is_active ? 'Pause' : 'Activate'}
                  >
                    {c.is_active ? (
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 8.25c0-2.365-3-4.28-6-4.283-2.953 0-5.482 1.581-5.957 4.279M21 8.25v11.25c0 2.365-3 4.28-6 4.283-2.953 0-5.482-1.581-5.957-4.279M3.75 4.25v11.25c0 2.365 3 4.28 6 4.283 2.953 0 5.482-1.581 5.957-4.279M3.75 4.25V4c0-2.365 3-4.28 6-4.283 2.953 0 5.482 1.581 5.957 4.279" /></svg>
                    ) : (
                      <Check className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    className="p-1.5 text-[#A1A1A1] hover:text-red-400 transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {saved && <div className="mt-3 text-xs text-emerald-400">{saved}</div>}
      </div>
    </>
  )
}

/* ---------------------------------------------------------------- Offers / Coupons */

type ExpiryMode = 'none' | 'date' | 'duration'
type DurationUnit = 'days' | 'months'

type CouponFormState = {
  name: string
  code: string
  type: 'percentage' | 'fixed'
  value: string
  minOrder: string
  maxDiscount: string
  maxUses: string
  expiryMode: ExpiryMode
  expiryDate: string
  durationCount: string
  durationUnit: DurationUnit
  isActive: boolean
  eligibility: 'general' | 'criteria'
  minItems: string
  ruleOptions: string[]
  customRule: string
}

function newCouponForm(code = ''): CouponFormState {
  return {
    name: '',
    code,
    type: 'percentage',
    value: '',
    minOrder: '',
    maxDiscount: '',
    maxUses: '',
    expiryMode: 'none',
    expiryDate: '',
    durationCount: '30',
    durationUnit: 'days',
    isActive: true,
    eligibility: 'general',
    minItems: '',
    ruleOptions: [],
    customRule: ''
  }
}

function computeExpiryIso(form: CouponFormState): string | null {
  if (form.expiryMode === 'none') return null
  if (form.expiryMode === 'date') {
    const d = form.expiryDate.trim()
    if (!d) return null
    const parsed = new Date(`${d}T23:59:59.999Z`)
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
  }
  const count = Math.trunc(Number(form.durationCount))
  if (!Number.isFinite(count) || count <= 0) return null
  const target = new Date()
  if (form.durationUnit === 'months') {
    target.setMonth(target.getMonth() + count)
  } else {
    target.setDate(target.getDate() + count)
  }
  target.setHours(23, 59, 59, 999)
  return target.toISOString()
}

function formatCouponExpiry(value?: string | null): string {
  if (!value) return 'No expiry'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return 'No expiry'
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function isCouponExpired(value?: string | null): boolean {
  if (!value) return false
  const d = new Date(value)
  return !Number.isNaN(d.getTime()) && d.getTime() < Date.now()
}

function AdminLoyaltyZone({ onQueueChanged }: { onQueueChanged?: () => void }) {
  const dialog = useDialog()
  const toast = useToast()
  const [period, setPeriod] = useState<LoyaltyPeriod>('weekly')
  const [limit, setLimit] = useState<LoyaltyLimit>(10)
  const [data, setData] = useState<LoyaltyAdminResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [queuingKey, setQueuingKey] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await fetchLoyaltyAdmin({ period, limit })
        if (active) {
          setData(res)
          setError(null)
        }
      } catch (err) {
        if (active) {
          setData(null)
          setError(err instanceof Error ? err.message : 'Failed to load top buyers')
        }
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [period, limit, tick])

  const fresh = Boolean(data && data.period === period && data.limit === limit)
  const rows = fresh && data ? data.topCustomers : []
  const busy = loading || (Boolean(data) && !fresh)
  const formatINR = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`

  const handleQueueReward = async (c: LoyaltyAdminResponse['topCustomers'][number]) => {
    const reward = c.suggestedReward
    if (!reward) return
    const ok = await dialog.confirm({
      title: 'Queue reward for approval?',
      message: `Queue ${reward.value}% OFF coupon (${reward.code}) for ${c.name || c.email || 'this buyer'}? It will NOT be issued or sent until you approve it in the Notifications panel.`,
      confirmLabel: 'Queue for Approval',
      cancelLabel: 'Cancel',
      variant: 'primary'
    })
    if (!ok) return
    const key = `${c.rank}-${c.email || c.phone}`
    setQueuingKey(key)
    try {
      await queueNotification({
        type: 'reward',
        audience: 'customer',
        recipientEmail: c.email || null,
        recipientPhone: c.phone || null,
        recipientName: c.name || null,
        title: `You unlocked a ${reward.value}% OFF reward!`,
        message: `Thank you for being a Top ${c.rank <= 5 ? 5 : 10} ${period === 'weekly' ? 'weekly' : 'monthly'} buyer! Use personal code ${reward.code} for ${reward.value}% OFF (up to ₹${reward.maxDiscount}, min order ₹${reward.minOrder}).`,
        metadata: { reward, period, rank: c.rank }
      })
      onQueueChanged?.()
      toast.success('Reward queued for approval', `Approve ${reward.code} in Notifications to issue & send.`)
      setTick((t) => t + 1)
    } catch (err) {
      toast.error('Could not queue reward', err instanceof Error ? err.message : undefined)
    } finally {
      setQueuingKey(null)
    }
  }

  return (
    <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg max-w-[680px] mt-4">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div>
          <h2 className="text-sm font-semibold">Top Buyers — Discount Zone</h2>
          <p className="text-[11px] text-[#A1A1A1] mt-0.5">
            Ranked by confirmed purchases. Rewards are NOT sent automatically — queue them for admin approval first.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTick((t) => t + 1)}
          title="Refresh top buyers"
          aria-label="Refresh top buyers"
          className="p-1.5 text-[#A1A1A1] hover:text-white transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mt-3 mb-3">
        {(['weekly', 'monthly'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            aria-pressed={period === p}
            className={`px-2.5 py-1.5 text-[11px] font-semibold capitalize border transition-colors ${
              period === p
                ? 'bg-[#C6A66B] text-black border-[#C6A66B]'
                : 'bg-[#141414] border-[#292929] text-[#A1A1A1] hover:text-white'
            }`}
          >
            {p}
          </button>
        ))}
        <span className="w-px h-4 bg-[#292929] mx-1" aria-hidden="true" />
        {([5, 10] as const).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setLimit(n)}
            aria-pressed={limit === n}
            className={`px-2.5 py-1.5 text-[11px] font-semibold border transition-colors ${
              limit === n
                ? 'bg-[#C6A66B] text-black border-[#C6A66B]'
                : 'bg-[#141414] border-[#292929] text-[#A1A1A1] hover:text-white'
            }`}
          >
            Top {n}
          </button>
        ))}
      </div>

      {busy ? (
        <div className="text-center py-6 text-xs text-[#A1A1A1]">Ranking buyers…</div>
      ) : error ? (
        <div className="text-center py-6 text-xs text-red-400">{error}</div>
      ) : rows.length === 0 ? (
        <div className="text-center py-6 text-xs text-[#A1A1A1]">
          No confirmed orders {period === 'weekly' ? 'this week' : 'this month'} yet.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-[#A1A1A1] mb-2">
            <span>
              Top 5 cutoff:{' '}
              <span className="text-white font-semibold">
                {data?.top5Cutoff != null ? formatINR(data.top5Cutoff) : '—'}
              </span>
            </span>
            <span>
              Top 10 cutoff:{' '}
              <span className="text-white font-semibold">
                {data?.top10Cutoff != null ? formatINR(data.top10Cutoff) : '—'}
              </span>
            </span>
            <span>
              Window from{' '}
              {data ? new Date(data.windowStart).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—'}
            </span>
          </div>
          <div className="space-y-1.5">
            {rows.map((c) => (
              <div
                key={`${c.rank}-${c.email || c.phone || c.name}`}
                className="p-2.5 border border-[#292929] rounded bg-[#141414] flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 shrink-0 grid place-items-center text-[10px] font-bold ${
                      c.rank <= 5 ? 'bg-[#C6A66B] text-black' : 'bg-[#292929] text-[#E5E5E5]'
                    }`}
                  >
                    {c.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{c.name || 'Customer'}</div>
                    <div className="text-[10px] text-[#A1A1A1] truncate">
                      {[c.email, c.phone].filter(Boolean).join(' · ') || 'No contact on order'}
                    </div>
                    {c.reward ? (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`font-mono text-[10px] tracking-wide ${
                            c.reward.used ? 'text-[#A1A1A1] line-through' : 'text-emerald-600 font-semibold'
                          }`}
                        >
                          {c.reward.code}
                        </span>
                        <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {c.reward.used ? 'Used' : 'Approved & Issued'}
                        </span>
                        <span className="text-[9.5px] text-[#A1A1A1]">
                          {c.reward.value}% up to {formatINR(c.reward.maxDiscount)} · min{' '}
                          {formatINR(c.reward.minOrder)}
                        </span>
                      </div>
                    ) : c.notificationStatus === 'pending' ? (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-[9.5px] px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                          Pending Admin Approval
                        </span>
                        {c.suggestedReward && (
                          <span className="font-mono text-[10px] text-[#A1A1A1]">{c.suggestedReward.code}</span>
                        )}
                      </div>
                    ) : c.suggestedReward ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="text-[9.5px] text-[#A1A1A1]">
                          Eligible: {c.suggestedReward.value}% OFF ({c.suggestedReward.code})
                          {c.notificationStatus === 'rejected' ? ' · Previously rejected' : ''}
                        </span>
                        <button
                          type="button"
                          disabled={queuingKey === `${c.rank}-${c.email || c.phone}`}
                          onClick={() => void handleQueueReward(c)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
                        >
                          <Bell className="w-3 h-3" />
                          {queuingKey === `${c.rank}-${c.email || c.phone}`
                            ? 'Queuing…'
                            : 'Queue for Approval'}
                        </button>
                      </div>
                    ) : (
                      <div className="mt-1 text-[10px] text-[#A1A1A1]">No contact email/phone for reward</div>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-xs font-bold text-white">{formatINR(c.totalSpent)}</div>
                  <div className="text-[10px] text-[#A1A1A1]">
                    {c.orders} order{c.orders === 1 ? '' : 's'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="mt-3 text-[10px] leading-relaxed text-[#A1A1A1]/80">
        Top 5 buyers qualify for a 15% OFF coupon (max ₹750, min order ₹999); ranks 6–10 qualify
        for 10% OFF (max ₹500, min order ₹799). Coupons are only created and sent after you confirm
        them in the Notifications panel.
      </p>
    </div>
  )
}

function AdminOffers({ onQueueChanged }: { onQueueChanged?: () => void }) {
  const dialog = useDialog()
  const toast = useToast()
  const [coupons, setCoupons] = useState<CouponRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<CouponFormState>(() => newCouponForm())
  /* When true, the code follows the offer name + value automatically. */
  const [codeAuto, setCodeAuto] = useState(true)

  const codeFromForm = (state: CouponFormState): string => {
    const valueNum = Number(state.value)
    return generateCouponCodeFromName(
      state.name,
      state.type,
      Number.isFinite(valueNum) && valueNum > 0 ? valueNum : undefined
    )
  }

  const updateForm = (patch: Partial<CouponFormState>, opts?: { regenerate?: boolean }) => {
    setForm((prev) => {
      const next = { ...prev, ...patch }
      const shouldRegenerate = opts?.regenerate ?? codeAuto
      if (shouldRegenerate && !editingId && next.name.trim()) {
        return { ...next, code: codeFromForm(next) }
      }
      return next
    })
  }

  const openCreateForm = () => {
    setEditingId(null)
    setError(null)
    setSaved(null)
    setForm(newCouponForm(generateCouponCode()))
    setCodeAuto(true)
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingId(null)
    setForm(newCouponForm())
    setCodeAuto(true)
    setError(null)
  }

  const loadCoupons = async () => {
    setError(null)
    try {
      const data = await fetchCoupons()
      setCoupons(data.coupons)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load coupons')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadCoupons()
    }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaved(null)
    const value = Number(form.value)
    const code =
      normalizeCouponCode(form.code) ||
      (form.name.trim() ? generateCouponCodeFromName(form.name, form.type, value) : generateCouponCode())
    if (code.length < 2) {
      setError('Enter a coupon code (at least 2 characters) or an offer name to generate one')
      return
    }
    if (form.value.trim() === '' || !Number.isFinite(value) || value <= 0) {
      setError(form.type === 'percentage' ? 'Enter a discount percentage greater than 0' : 'Enter a discount amount greater than 0')
      return
    }
    if (form.type === 'percentage' && value > 100) {
      const msg = 'Percentage discount cannot be more than 100'
      setError(msg)
      toast.warning('Invalid discount', msg)
      return
    }
    if (form.expiryMode === 'date' && !form.expiryDate.trim()) {
      const msg = 'Choose an expiry date or switch expiry mode'
      setError(msg)
      toast.warning('Missing expiry date', msg)
      return
    }
    if (form.expiryMode === 'duration') {
      const count = Math.trunc(Number(form.durationCount))
      if (!Number.isFinite(count) || count <= 0) {
        const msg = 'Enter a valid number of days or months greater than 0'
        setError(msg)
        toast.warning('Invalid duration', msg)
        return
      }
    }
    const expiresAt = computeExpiryIso(form)
    const maxUsesRaw = form.maxUses.trim()
    const maxUses = maxUsesRaw ? Math.trunc(Number(maxUsesRaw)) : null
    if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses <= 0)) {
      const msg = 'Max uses must be a positive whole number'
      setError(msg)
      toast.warning('Invalid usage limit', msg)
      return
    }
    const isCriteria = form.eligibility === 'criteria'
    const minOrderNum = form.minOrder.trim() ? Number(form.minOrder) : 0
    if (!Number.isFinite(minOrderNum) || minOrderNum < 0) {
      const msg = 'Minimum order must be zero or a positive amount'
      setError(msg)
      toast.warning('Invalid minimum order', msg)
      return
    }
    const minItemsNum = isCriteria && form.minItems.trim() ? Math.trunc(Number(form.minItems)) : 0
    if (!Number.isFinite(minItemsNum) || minItemsNum < 0) {
      const msg = 'Minimum products must be zero or a positive whole number'
      setError(msg)
      toast.warning('Invalid minimum products', msg)
      return
    }
    const selectedRules = isCriteria
      ? COUPON_RULE_OPTIONS.map((r) => r.key).filter((key) => form.ruleOptions.includes(key))
      : []
    const customRule = isCriteria && form.customRule.trim() ? form.customRule.trim() : null
    if (isCriteria && minOrderNum <= 0 && minItemsNum <= 0 && selectedRules.length === 0 && !customRule) {
      const msg = 'Add at least one eligibility rule (min spend, min products, a preset rule or a custom rule)'
      setError(msg)
      toast.warning('Eligibility rule required', msg)
      return
    }
    setSaving(true)
    try {
      const payload = {
        code,
        type: form.type,
        value,
        minOrder: minOrderNum,
        maxDiscount: form.maxDiscount.trim() ? Number(form.maxDiscount) : null,
        maxUses,
        expiresAt,
        isActive: form.isActive,
        eligibility: form.eligibility,
        minItems: minItemsNum,
        ruleOptions: selectedRules,
        customRule
      }
      if (editingId) {
        await updateCoupon(editingId, payload)
        setSaved(`Coupon ${payload.code} updated successfully.`)
        toast.success('Coupon updated', `${payload.code}${expiresAt ? ` · expires ${formatCouponExpiry(expiresAt)}` : ''}`)
      } else {
        await createCoupon(payload)
        setSaved(`Coupon ${payload.code} created successfully.`)
        toast.success('Coupon created', `${payload.code}${expiresAt ? ` · expires ${formatCouponExpiry(expiresAt)}` : ''}`)
      }
      setEditingId(null)
      setShowForm(false)
      setForm(newCouponForm())
      await loadCoupons()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save coupon'
      setError(msg)
      toast.error('Could not save coupon', msg)
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (c: CouponRecord) => {
    setEditingId(c.id)
    setShowForm(true)
    setCodeAuto(false)
    setError(null)
    setSaved(null)
    const dateVal = c.expiresAt ? new Date(c.expiresAt).toISOString().slice(0, 10) : ''
    setForm({
      name: '',
      code: c.code,
      type: c.type,
      value: String(c.value),
      minOrder: c.minOrder ? String(c.minOrder) : '',
      maxDiscount: c.maxDiscount != null ? String(c.maxDiscount) : '',
      maxUses: c.maxUses != null ? String(c.maxUses) : '',
      expiryMode: dateVal ? 'date' : 'none',
      expiryDate: dateVal,
      durationCount: '30',
      durationUnit: 'days',
      isActive: c.isActive,
      eligibility: c.eligibility === 'criteria' ? 'criteria' : 'general',
      minItems: Number(c.minItems ?? 0) > 0 ? String(c.minItems) : '',
      ruleOptions: Array.isArray(c.ruleOptions) ? c.ruleOptions : [],
      customRule: c.customRule ?? ''
    })
  }

  const handleCancelEdit = () => {
    closeForm()
    setSaved(null)
  }

  const handleToggle = async (c: CouponRecord) => {
    try {
      await updateCoupon(c.id, { isActive: !c.isActive })
      await loadCoupons()
      const msg = `Coupon ${c.code} ${c.isActive ? 'paused' : 'activated'}.`
      setSaved(msg)
      toast.success(c.isActive ? 'Coupon paused' : 'Coupon activated', c.code)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to toggle coupon'
      setError(msg)
      toast.error('Update failed', msg)
    }
  }

  const handleDelete = async (id: string) => {
    const target = coupons.find((c) => c.id === id)
    const ok = await dialog.confirm({
      title: 'Delete coupon?',
      message: `Permanently delete coupon${target ? ` "${target.code}"` : ''}? Customers will no longer be able to apply it at checkout.`,
      confirmLabel: 'Delete Coupon',
      cancelLabel: 'Cancel',
      variant: 'danger'
    })
    if (!ok) return
    try {
      await deleteCoupon(id)
      await loadCoupons()
      setSaved('Coupon deleted.')
      toast.success('Coupon deleted', target?.code)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete coupon'
      setError(msg)
      toast.error('Delete failed', msg)
    }
  }

  if (loading) {
    return (
      <div>
        <h1 className="bebas text-[24px] tracking-wide">OFFERS & PROMOTIONS</h1>
        <div className="text-center text-sm text-[#A1A1A1] py-12">Loading coupons…</div>
      </div>
    )
  }

  /* Auto-issued personal reward coupons (FLT…) are managed from Top Buyers below. */
  const rewardCodePattern = /^FLT(5|10)[WM]-/
  const regularCoupons = coupons.filter((c) => !rewardCodePattern.test(c.code))

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="bebas text-[24px] tracking-wide">OFFERS & PROMOTIONS</h1>
          <p className="text-xs text-[#A1A1A1]">Create and manage discount codes for checkout.</p>
        </div>
        <button
          type="button"
          onClick={() => (showForm || editingId ? closeForm() : openCreateForm())}
          className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold hover:bg-[#E4C284] flex items-center gap-1.5"
        >
          {showForm || editingId ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {showForm || editingId ? 'Close' : 'Add Coupon'}
        </button>
      </div>

      {(showForm || editingId) && (
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg mb-4 max-w-[560px]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold">{editingId ? 'Edit Coupon' : 'Create Coupon'}</h2>
          <button
            type="button"
            onClick={closeForm}
            aria-label="Close coupon form"
            title="Close"
            className="p-1 text-[#A1A1A1] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label htmlFor="coupon-name" className="text-[10px] text-[#A1A1A1] block mb-1">
                  Offer Name (generates the coupon code)
                </label>
                <input
                  id="coupon-name"
                  value={form.name}
                  onChange={(e) => updateForm({ name: e.target.value }, { regenerate: !editingId && codeAuto })}
                  placeholder="e.g. Monsoon Sale, Welcome Offer, Flat 200 Off"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                />
                <span className="text-[10px] text-[#A1A1A1]/70">
                  Example: “Monsoon Sale” + 10% → MONSOONSALE10. You can still edit the code manually below.
                </span>
              </div>
              <div>
                <label htmlFor="coupon-code" className="text-[10px] text-[#A1A1A1] block mb-1">
                  Coupon Code {codeAuto && !editingId ? '(auto from name)' : '(editable)'}
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="coupon-code"
                    value={form.code}
                    onChange={(e) => {
                      setCodeAuto(false)
                      setForm({ ...form, code: normalizeCouponCode(e.target.value) })
                    }}
                    placeholder="e.g. WELCOME10"
                    className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] font-mono tracking-wider text-[#C6A66B]"
                  />
                  {!editingId && form.name.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setCodeAuto(true)
                        setForm((prev) => ({ ...prev, code: codeFromForm(prev) }))
                      }}
                      title="Generate code from offer name"
                      aria-label="Generate coupon code from offer name"
                      className="px-2.5 border border-[#292929] text-[#A1A1A1] hover:text-white hover:border-[#C6A66B] transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {!editingId && (
                    <button
                      type="button"
                      onClick={() => {
                        setCodeAuto(false)
                        setForm({ ...form, code: generateCouponCode() })
                      }}
                      title="Generate a random code"
                      aria-label="Generate a random coupon code"
                      className="px-2.5 border border-[#292929] text-[#A1A1A1] hover:text-white hover:border-[#C6A66B] transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <span className="text-[10px] text-[#A1A1A1]/70">
                  {codeAuto && !editingId
                    ? 'Type an offer name to shape the code, or edit the code directly.'
                    : 'Manual code — letters, numbers, hyphen and underscore only.'}
                </span>
              </div>
              <div>
                <label className="text-[10px] text-[#A1A1A1] block mb-1">Type</label>
                <select
                  value={form.type}
                  onChange={(e) =>
                    updateForm({ type: e.target.value as 'percentage' | 'fixed' }, { regenerate: !editingId && codeAuto })
                  }
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] text-white"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (₹)</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-[#A1A1A1] block mb-1">Value</label>
                <input
                  type="number"
                  value={form.value}
                  onChange={(e) =>
                    updateForm({ value: e.target.value }, { regenerate: !editingId && codeAuto })
                  }
                  placeholder="e.g. 10"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div>
                <label className="text-[10px] text-[#A1A1A1] block mb-1">Min Order</label>
                <input
                  type="number"
                  value={form.minOrder}
                  onChange={(e) => setForm({ ...form, minOrder: e.target.value })}
                  placeholder="0"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div>
                <label className="text-[10px] text-[#A1A1A1] block mb-1">Max Discount</label>
                <input
                  type="number"
                  value={form.maxDiscount}
                  onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
                  placeholder="optional"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div>
                <label className="text-[10px] text-[#A1A1A1] block mb-1">Max Uses (optional)</label>
                <input
                  type="number"
                  min={1}
                  value={form.maxUses}
                  onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
                  placeholder="Unlimited"
                  className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div className="md:col-span-2 border border-[#292929] rounded-lg p-3 bg-[#141414]/60 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-[#A1A1A1] uppercase tracking-wider flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 text-[#C6A66B]" /> Coupon Eligibility
                  </span>
                  <div className="flex gap-1">
                    {([
                      { k: 'general', l: 'General — all users' },
                      { k: 'criteria', l: 'Criteria — rule based' }
                    ] as const).map((opt) => (
                      <button
                        key={opt.k}
                        type="button"
                        onClick={() => setForm({ ...form, eligibility: opt.k })}
                        className={`px-2.5 py-1 rounded text-[10px] font-semibold border transition-colors ${
                          form.eligibility === opt.k
                            ? 'bg-[#C6A66B] text-black border-[#C6A66B]'
                            : 'bg-[#141414] border-[#292929] text-[#A1A1A1] hover:text-white'
                        }`}
                        aria-pressed={form.eligibility === opt.k}
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>
                </div>
                {form.eligibility === 'general' ? (
                  <p className="text-[10.5px] text-[#A1A1A1]">
                    General coupons are visible to every customer and can be applied as soon as the
                    optional minimum order (if set) is met.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-[10.5px] text-[#A1A1A1]">
                      Criteria coupons stay hidden on the storefront and cannot be applied until
                      every rule below is satisfied. Rules are enforced again when the order is placed.
                    </p>
                    <div>
                      <label className="text-[10px] text-[#A1A1A1] block mb-1">
                        Minimum products in bag (optional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={form.minItems}
                        onChange={(e) => setForm({ ...form, minItems: e.target.value })}
                        placeholder="e.g. 10"
                        className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                      />
                    </div>
                    <div>
                      <div className="text-[10px] text-[#A1A1A1] mb-1">
                        Predefined rule options (select any that must all be met)
                      </div>
                      <div className="grid sm:grid-cols-2 gap-1.5">
                        {COUPON_RULE_OPTIONS.map((rule) => {
                          const checked = form.ruleOptions.includes(rule.key)
                          return (
                            <label
                              key={rule.key}
                              className="flex items-center gap-2 text-[11px] text-[#D4D4D4] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    ruleOptions: e.target.checked
                                      ? [...form.ruleOptions, rule.key]
                                      : form.ruleOptions.filter((k) => k !== rule.key)
                                  })
                                }
                                className="accent-[#C6A66B]"
                              />
                              {rule.label}
                            </label>
                          )
                        })}
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] text-[#A1A1A1] block mb-1">
                        Custom rule / note (optional, shown to customers)
                      </label>
                      <input
                        value={form.customRule}
                        onChange={(e) => setForm({ ...form, customRule: e.target.value })}
                        maxLength={160}
                        placeholder="e.g. Valid on orders with at least 2 shirts"
                        className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
                      />
                    </div>
                  </div>
                )}
              </div>
              <div className="md:col-span-2 border border-[#292929] rounded-lg p-3 bg-[#141414]/60 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-[#A1A1A1] uppercase tracking-wider flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-rose-500" /> Coupon Expiry
                  </span>
                  <div className="flex gap-1">
                    {([
                      { k: 'none', l: 'No Expiry' },
                      { k: 'date', l: 'Pick Date' },
                      { k: 'duration', l: 'Days / Months' }
                    ] as const).map((opt) => (
                      <button
                        key={opt.k}
                        type="button"
                        onClick={() => setForm({ ...form, expiryMode: opt.k })}
                        className={`px-2.5 py-1 rounded text-[10px] font-semibold border transition-colors ${
                          form.expiryMode === opt.k
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-[#141414] border-[#292929] text-[#A1A1A1] hover:text-white'
                        }`}
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>
                </div>
                {form.expiryMode === 'date' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={form.expiryDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                      className="bg-[#141414] border border-[#292929] px-3 py-2 text-xs rounded outline-none focus:border-rose-400"
                    />
                    {form.expiryDate && (
                      <span className="text-[10.5px] text-[#A1A1A1]">
                        Expires end of day on {formatCouponExpiry(computeExpiryIso(form))}
                      </span>
                    )}
                  </div>
                )}
                {form.expiryMode === 'duration' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={form.durationCount}
                      onChange={(e) => setForm({ ...form, durationCount: e.target.value })}
                      className="w-24 bg-[#141414] border border-[#292929] px-3 py-2 text-xs rounded outline-none focus:border-rose-400"
                      aria-label="Duration count"
                    />
                    <select
                      value={form.durationUnit}
                      onChange={(e) =>
                        setForm({ ...form, durationUnit: e.target.value as DurationUnit })
                      }
                      className="bg-[#141414] border border-[#292929] px-3 py-2 text-xs rounded outline-none focus:border-rose-400"
                      aria-label="Duration unit"
                    >
                      <option value="days">Days</option>
                      <option value="months">Months</option>
                    </select>
                    <span className="text-[10.5px] text-[#A1A1A1] inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Expires on{' '}
                      {formatCouponExpiry(computeExpiryIso(form))}
                    </span>
                  </div>
                )}
                {form.expiryMode === 'none' && (
                  <p className="text-[10.5px] text-[#A1A1A1]">
                    This coupon stays active until you pause or delete it manually.
                  </p>
                )}
              </div>
              <div className="md:col-span-2 flex items-center gap-2">
                <label className="text-[10px] text-[#A1A1A1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="accent-[#C6A66B]"
                  />
                  Active
                </label>
              </div>
            </div>
            {error && <div className="text-xs text-red-400">{error}</div>}
            {saved && <div className="text-xs text-emerald-400">{saved}</div>}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 bg-[#C6A66B] text-black py-2 text-xs font-semibold hover:bg-[#E4C284] disabled:opacity-50"
              >
                {saving ? 'Saving…' : editingId ? 'Update Coupon' : 'Create Coupon'}
              </button>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-3 py-2 text-xs text-[#A1A1A1] border border-[#292929] hover:text-white"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg max-w-[560px]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Active Coupons</h2>
          {error && <span className="text-xs text-red-400">{error}</span>}
        </div>
        {regularCoupons.length === 0 ? (
          <div className="text-center py-6 text-xs text-[#A1A1A1]">
            No coupons yet. Create your first discount code above.
          </div>
        ) : (
          <div className="space-y-2">
            {regularCoupons.map((c) => {
              const expired = isCouponExpired(c.expiresAt)
              const limitReached = c.maxUses != null && (c.usedCount ?? 0) >= c.maxUses
              return (
              <div
                key={c.id}
                className={`p-3 border rounded-lg bg-[#141414] flex items-center justify-between gap-3 ${
                  c.isActive && !expired && !limitReached ? 'border-[#292929]' : 'border-red-500/30'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs font-bold font-mono text-white">{c.code}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${c.type === 'percentage' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'}`}>
                      {c.type === 'percentage' ? c.value + '%' : '₹' + c.value}
                    </span>
                    {expired ? (
                      <span className="text-[10px] text-red-400 font-semibold">● Expired</span>
                    ) : limitReached ? (
                      <span className="text-[10px] text-amber-400 font-semibold">● Limit Reached</span>
                    ) : c.isActive ? (
                      <span className="text-[10px] text-emerald-400 font-semibold">● Active</span>
                    ) : (
                      <span className="text-[10px] text-red-400 font-semibold">● Paused</span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#A1A1A1] flex flex-wrap gap-x-2 gap-y-0.5">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        c.eligibility === 'criteria'
                          ? 'bg-[#C6A66B]/15 text-[#C6A66B] border border-[#C6A66B]/30'
                          : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      }`}
                    >
                      {c.eligibility === 'criteria' ? 'Criteria' : 'General'}
                    </span>
                    <span>Min order ₹{c.minOrder}</span>
                    {c.maxDiscount != null && <span>· Max ₹{c.maxDiscount}</span>}
                    <span>· {c.expiresAt ? `Expires ${formatCouponExpiry(c.expiresAt)}` : 'No expiry'}</span>
                    <span>
                      · Uses: {c.usedCount ?? 0}
                      {c.maxUses != null ? ` / ${c.maxUses}` : ''}
                    </span>
                  </div>
                  {c.eligibility === 'criteria' && (
                    <div className="text-[10.5px] text-[#C6A66B]/90 mt-1">
                      Rules: {describeCouponCriteria(c).join(' · ') || 'No rules listed'}
                    </div>
                  )}
                </div>
                <div className="flex gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEdit(c)}
                    className="p-1.5 rounded text-[#A1A1A1] hover:text-white hover:bg-white/10 transition-colors"
                    title="Edit coupon"
                    aria-label={`Edit ${c.code}`}
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle(c)}
                    className="p-1.5 rounded text-[#A1A1A1] hover:text-white hover:bg-white/10 transition-colors"
                    title={c.isActive ? 'Pause coupon' : 'Activate coupon'}
                    aria-label={c.isActive ? `Pause ${c.code}` : `Activate ${c.code}`}
                  >
                    {c.isActive ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    className="p-1.5 rounded text-[#A1A1A1] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    title="Delete coupon"
                    aria-label={`Delete ${c.code}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              )
            })}
          </div>
        )}
        {saved && <div className="mt-3 text-xs text-emerald-400">{saved}</div>}
      </div>

      <AdminLoyaltyZone onQueueChanged={onQueueChanged} />
    </div>
  )
}

/* ---------------------------------------------------------------- Delivery charges */

function AdminDeliveryCharges() {
  const toast = useToast()
  const [settings, setSettings] = useState<DeliverySettings>(DEFAULT_DELIVERY_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    fetchStoreDelivery()
      .then((res) => {
        if (mounted) setSettings(normalizeDeliverySettings(res.settings))
      })
      .catch((err: unknown) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Could not load delivery charges')
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [])

  const courier = COURIERS[settings.courier]
  const previews = useMemo(
    () =>
      TN_DISTRICTS.map((district) => ({
        district: district.name,
        distanceKm: district.distanceKm,
        one: calculateDeliveryFee({ items: [{ qty: 1 }], district: district.name, settings }).fee,
        three: calculateDeliveryFee({ items: [{ qty: 3 }], district: district.name, settings }).fee,
        six: calculateDeliveryFee({ items: [{ qty: 6 }], district: district.name, settings }).fee
      })),
    [settings]
  )

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    setSaved(null)
    try {
      const extra = Number(settings.extraCharge)
      if (!Number.isFinite(extra) || extra < 0 || extra > 10000) {
        throw new Error('Extra delivery charge must be between ₹0 and ₹10,000')
      }
      const res = await saveStoreDelivery(normalizeDeliverySettings(settings))
      setSettings(res.settings)
      const msg = `Delivery charges saved (${COURIERS[res.settings.courier].name}${
        res.settings.extraCharge > 0 ? ` + ₹${res.settings.extraCharge} surcharge` : ''
      }). Checkout now uses these rates.`
      setSaved(msg)
      toast.success('Delivery charges saved', COURIERS[res.settings.courier].name)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save delivery charges'
      setError(msg)
      toast.error('Save failed', msg)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div>
        <h1 className="bebas text-[24px] tracking-wide">DELIVERY CHARGES</h1>
        <div className="text-center text-sm text-[#A1A1A1] py-12">Loading courier tariffs…</div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3">
        <div>
          <h1 className="bebas text-[24px] tracking-wide flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#C6A66B]" /> DELIVERY CHARGES
          </h1>
          <p className="text-xs text-[#A1A1A1]">
            Choose the courier partner and optional surcharge. Fees are calculated from weight slabs
            (approx. 0.5 kg per garment), road distance from Sendurai and the admin surcharge, and
            recalculated on the server when every order is placed.
          </p>
        </div>
      </div>

      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg max-w-[860px] space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="delivery-courier" className="text-[10px] text-[#A1A1A1] block mb-1">
              Courier partner
            </label>
            <select
              id="delivery-courier"
              value={settings.courier}
              onChange={(e) => {
                setSettings({ ...settings, courier: e.target.value as CourierKey })
                setSaved(null)
              }}
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] text-white"
            >
              {COURIER_OPTIONS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="delivery-extra" className="text-[10px] text-[#A1A1A1] block mb-1">
              Optional extra charge per order (₹)
            </label>
            <input
              id="delivery-extra"
              type="number"
              min={0}
              max={10000}
              step={1}
              value={settings.extraCharge}
              onChange={(e) => {
                setSettings({ ...settings, extraCharge: Number(e.target.value) || 0 })
                setSaved(null)
              }}
              placeholder="0"
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
            />
          </div>
        </div>

        <div className="border border-[#292929] rounded-lg p-3 bg-[#141414]/60 text-[11px] text-[#A1A1A1] leading-relaxed">
          <div className="text-[#C6A66B] font-semibold mb-1">{courier.name} tariff</div>
          <div>{courier.note}</div>
          <div className="mt-1">
            Distance component: ₹{courier.perKm}/km. Slabs:{' '}
            {courier.slabs.map((s) => `≤${s.upToKg} kg ₹${s.price}`).join(' · ')} · each extra 500 g ₹
            {courier.addlPer500g}
          </div>
          <div className="mt-1 text-[10px] text-[#A1A1A1]/70">
            Rates are working tariff approximations based on published 2026 courier rate cards
            (DTDC Express GPI, India Post Speed Post retail, Blue Dart Domestic Priority, ST Courier
            and Professional Courier). Adjust the extra charge to fine-tune the store&apos;s final
            quote.
          </div>
        </div>

        {error && <div className="text-xs text-red-400">{error}</div>}
        {saved && <div className="text-xs text-emerald-400">{saved}</div>}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold hover:bg-[#E4C284] disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save Delivery Charges'}
          </button>
        </div>
      </div>

      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg max-w-[860px] mt-4">
        <h2 className="text-sm font-semibold mb-1">Tamil Nadu rate preview (all 38 districts)</h2>
        <p className="text-[11px] text-[#A1A1A1] mb-3">
          Live preview with {courier.name}
          {settings.extraCharge > 0 ? ` + ₹${settings.extraCharge} extra charge` : ''}. Chennai is
          included; distances are approximate road km from the Sendurai store.
        </p>
        <div className="overflow-x-auto border border-[#292929] rounded-lg">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-[#141414] text-[#A1A1A1]">
              <tr>
                <th className="px-3 py-2 font-semibold">District</th>
                <th className="px-3 py-2 font-semibold">Distance</th>
                <th className="px-3 py-2 font-semibold">1 item (0.5 kg)</th>
                <th className="px-3 py-2 font-semibold">3 items (1.5 kg)</th>
                <th className="px-3 py-2 font-semibold">6 items (3 kg)</th>
              </tr>
            </thead>
            <tbody>
              {previews.map((row) => (
                <tr key={row.district} className="border-t border-[#1C1C1C]">
                  <td className="px-3 py-1.5 text-white">{row.district}</td>
                  <td className="px-3 py-1.5 text-[#A1A1A1]">
                    {row.distanceKm > 0 ? `${row.distanceKm} km` : 'Store district'}
                  </td>
                  <td className="px-3 py-1.5 text-[#C6A66B] font-semibold">₹{row.one}</td>
                  <td className="px-3 py-1.5 text-[#D4D4D4]">₹{row.three}</td>
                  <td className="px-3 py-1.5 text-[#D4D4D4]">₹{row.six}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

const SALES_REPORT_ORDER_LIMIT = 5000
const SALES_REPORT_PREVIEW_ROWS = 25

function AdminAnalytics() {
  const toast = useToast()
  const [stats, setStats] = useState<AnalyticsStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('7d')
  const [error, setError] = useState<string | null>(null)

  const weekChoices = useMemo(() => weekOptions(new Date()), [])
  const initialCustom = useMemo(() => defaultCustomRange(), [])
  const [period, setPeriod] = useState<SalesPeriod>('monthly')
  const [weekStart, setWeekStart] = useState(() => weekChoices[0]?.value ?? currentWeekValue())
  const [month, setMonth] = useState(() => currentMonthValue())
  const [customFrom, setCustomFrom] = useState(initialCustom.from)
  const [customTo, setCustomTo] = useState(initialCustom.to)
  const [exportFormat, setExportFormat] = useState<SalesExportFormat>('csv')
  const [reportState, setReportState] = useState<{
    key: string | null
    report: SalesReport | null
    error: string | null
    capped: boolean
  }>({ key: null, report: null, error: null, capped: false })
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const data = await fetchAnalyticsStats(range)
        if (mounted) setStats(data.stats)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load analytics')
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [range])

  const resolved = useMemo(() => {
    try {
      return {
        range: resolveSalesRange({
          period,
          weekStart: weekStart || undefined,
          month: month || undefined,
          from: customFrom || undefined,
          to: customTo || undefined
        }),
        error: null as string | null
      }
    } catch (err) {
      return {
        range: null as SalesRange | null,
        error: err instanceof Error ? err.message : 'Choose a valid date range'
      }
    }
  }, [period, weekStart, month, customFrom, customTo])

  const activeRange = resolved.range
  /* Tag each result with the range + refresh it belongs to, so switching
     periods never shows stale totals and invalid dates never refetch. */
  const activeKey = activeRange ? `${activeRange.key}|${refreshKey}` : null
  const reportReady = activeKey != null && reportState.key === activeKey
  const report = reportReady ? reportState.report : null
  const reportError = reportReady ? reportState.error : null
  const reportCapped = reportReady ? reportState.capped : false
  const reportLoading = activeKey != null && !reportReady

  useEffect(() => {
    if (!activeRange) return
    const key = `${activeRange.key}|${refreshKey}`
    let mounted = true
    ;(async () => {
      try {
        const data = await fetchOrders({
          limit: SALES_REPORT_ORDER_LIMIT,
          from: activeRange.from.toISOString(),
          to: activeRange.to.toISOString()
        })
        if (!mounted) return
        setReportState({
          key,
          report: buildSalesReport(data.orders, activeRange),
          error: null,
          capped: data.orders.length >= SALES_REPORT_ORDER_LIMIT
        })
      } catch (err) {
        if (mounted) {
          setReportState({
            key,
            report: null,
            error: err instanceof Error ? err.message : 'Failed to load sales report',
            capped: false
          })
        }
      }
    })()
    return () => {
      mounted = false
    }
  }, [activeRange, refreshKey])

  const handleExportReport = () => {
    if (!report) {
      toast.warning('Report not ready', resolved.error ?? reportError ?? 'Choose a valid period first.')
      return
    }
    if (report.orders.length === 0) {
      toast.warning(
        'No orders in this period',
        'Nothing was ordered between the selected dates, so there is no sales data to export.'
      )
      return
    }
    const filename = downloadSalesReport(report, exportFormat, new Date())
    toast.success(
      'Sales report exported',
      `${report.orders.length} order${report.orders.length === 1 ? '' : 's'} (${report.range.label}) saved as ${filename}`
    )
  }

  if (loading) {
    return (
      <div>
        <h1 className="bebas text-[24px] tracking-wide">ANALYTICS</h1>
        <div className="text-center text-sm text-[#A1A1A1] py-12">Loading analytics…</div>
      </div>
    )
  }

  const summary = report?.summary
  const previewOrders = report ? report.orders.slice(0, SALES_REPORT_PREVIEW_ROWS) : []

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="bebas text-[24px] tracking-wide">ANALYTICS</h1>
          <p className="text-xs text-[#A1A1A1]">Self-hosted analytics — no external provider needed.</p>
        </div>
        <div className="flex gap-2">
          {['7d', '30d', '90d'].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r as '7d' | '30d' | '90d')}
              className={`px-3 py-1.5 text-xs rounded border transition-colors ${
                range === r
                  ? 'bg-[#C6A66B] text-black border-[#C6A66B]'
                  : 'bg-[#141414] border-[#292929] text-[#A1A1A1] hover:border-white/30'
              }`}
            >
              {r === '7d' ? '7 Days' : r === '30d' ? '30 Days' : '90 Days'}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2 rounded mb-4">{error}</div>}

      <div className="grid md:grid-cols-3 gap-4 mb-6">
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
          <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.15em] mb-1">Page Views</div>
          <div className="text-[24px] font-bold">{stats?.pageViews ?? 0}</div>
        </div>
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
          <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.15em] mb-1">Orders</div>
          <div className="text-[24px] font-bold">{stats?.orders ?? 0}</div>
        </div>
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
          <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.15em] mb-1">Revenue</div>
          <div className="text-[24px] font-bold">₹{stats?.totalRevenue?.toLocaleString() ?? 0}</div>
        </div>
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
          <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.15em] mb-1">Conversion</div>
          <div className="text-[24px] font-bold">{stats?.conversionRate ?? 0}%</div>
        </div>
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
          <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.15em] mb-1">Total Events</div>
          <div className="text-[24px] font-bold">{stats?.totalEvents ?? 0}</div>
        </div>
      </div>

      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg max-w-[640px]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold">Events by Type</h2>
          <p className="text-[10px] text-[#A1A1A1]">Last {range === '7d' ? '7' : range === '30d' ? '30' : '90'} days</p>
        </div>
        {(stats?.byEvent ?? []).length === 0 ? (
          <div className="text-center py-6 text-xs text-[#A1A1A1]">
            No events yet. Visit your storefront to start generating analytics data.
          </div>
        ) : (
          <div className="space-y-2">
            {(stats?.byEvent ?? []).map((e) => (
              <div key={e.event} className="flex items-center justify-between p-2 border border-[#1C1C1C] rounded bg-[#141414]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-white">{e.event.replace(/_/g, ' ')}</span>
                  <span className="text-[10px] text-[#A1A1A1]">{e.count}</span>
                </div>
                <div className="flex items-center gap-2">
                  {e.totalValue > 0 && (
                    <span className="text-[10px] text-emerald-400">₹{e.totalValue.toLocaleString()}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <section className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg mt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Sales Report</h2>
            <p className="text-[11px] text-[#A1A1A1] mt-1">
              Order and revenue breakdown by week, month, or custom dates. Exports follow the selected period and format.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            disabled={reportLoading || !resolved.range}
            className="border border-[#292929] bg-[#141414] px-3 py-2 text-xs text-[#A1A1A1] hover:text-white hover:border-white/30 disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reportLoading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-3 mt-4">
          <div>
            <div className="text-[10px] text-[#A1A1A1] mb-1">Report period</div>
            <div
              className="inline-flex rounded border border-[#292929] overflow-hidden"
              role="group"
              aria-label="Sales report period"
            >
              {(['weekly', 'monthly', 'custom'] as SalesPeriod[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  aria-pressed={period === p}
                  className={`px-3 py-2 text-xs transition-colors ${
                    period === p
                      ? 'bg-[#C6A66B] text-black font-semibold'
                      : 'bg-[#141414] text-[#A1A1A1] hover:text-white'
                  }`}
                >
                  {p === 'weekly' ? 'Weekly' : p === 'monthly' ? 'Monthly' : 'Custom dates'}
                </button>
              ))}
            </div>
          </div>

          {period === 'weekly' && (
            <div>
              <label htmlFor="sales-week" className="text-[10px] text-[#A1A1A1] block mb-1">
                Week (Mon – Sun)
              </label>
              <select
                id="sales-week"
                value={weekStart}
                onChange={(e) => setWeekStart(e.target.value)}
                className="bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] text-white"
              >
                {weekChoices.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {period === 'monthly' && (
            <div>
              <label htmlFor="sales-month" className="text-[10px] text-[#A1A1A1] block mb-1">
                Month
              </label>
              <input
                id="sales-month"
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] text-white"
              />
            </div>
          )}

          {period === 'custom' && (
            <>
              <div>
                <label htmlFor="sales-from" className="text-[10px] text-[#A1A1A1] block mb-1">
                  From date
                </label>
                <input
                  id="sales-from"
                  type="date"
                  value={customFrom}
                  max={customTo || undefined}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] text-white"
                />
              </div>
              <div>
                <label htmlFor="sales-to" className="text-[10px] text-[#A1A1A1] block mb-1">
                  To date (inclusive)
                </label>
                <input
                  id="sales-to"
                  type="date"
                  value={customTo}
                  min={customFrom || undefined}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] text-white"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="sales-format" className="text-[10px] text-[#A1A1A1] block mb-1">
              Export format
            </label>
            <select
              id="sales-format"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as SalesExportFormat)}
              className="bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B] text-white"
            >
              <option value="csv">CSV (Excel)</option>
              <option value="json">JSON</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportReport}
            disabled={!report || reportLoading || report.orders.length === 0}
            className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold hover:bg-[#E4C284] disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export report
          </button>
        </div>

        {(resolved.error || reportError) && (
          <div className="mt-3 bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2 rounded">
            {resolved.error ?? reportError}
          </div>
        )}

        {reportLoading ? (
          <div className="text-center text-xs text-[#A1A1A1] py-8">Loading sales report…</div>
        ) : report && summary ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-4">
              <div className="text-xs text-white font-medium">{report.range.label}</div>
              <div className="text-[10.5px] text-[#A1A1A1]">
                {report.range.startDate} → {report.range.endDate} · {report.orders.length} order
                {report.orders.length === 1 ? '' : 's'} in range
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
              <div className="bg-[#141414] border border-[#1C1C1C] rounded p-3">
                <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.12em]">Orders</div>
                <div className="text-lg font-bold mt-0.5">{summary.orderCount}</div>
              </div>
              <div className="bg-[#141414] border border-[#1C1C1C] rounded p-3">
                <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.12em]">Units sold</div>
                <div className="text-lg font-bold mt-0.5">{summary.itemCount}</div>
              </div>
              <div className="bg-[#141414] border border-[#1C1C1C] rounded p-3">
                <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.12em]">Gross sales</div>
                <div className="text-lg font-bold mt-0.5">{formatINR(summary.grossSales)}</div>
              </div>
              <div className="bg-[#141414] border border-[#1C1C1C] rounded p-3">
                <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.12em]">Discounts</div>
                <div className="text-lg font-bold mt-0.5">{formatINR(summary.totalDiscounts)}</div>
              </div>
              <div className="bg-[#141414] border border-[#1C1C1C] rounded p-3">
                <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.12em]">Delivery collected</div>
                <div className="text-lg font-bold mt-0.5">{formatINR(summary.deliveryCollected)}</div>
              </div>
              <div className="bg-[#141414] border border-[#1C1C1C] rounded p-3">
                <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.12em]">Net revenue</div>
                <div className="text-lg font-bold mt-0.5 text-[#C6A66B]">{formatINR(summary.netRevenue)}</div>
              </div>
              <div className="bg-[#141414] border border-[#1C1C1C] rounded p-3">
                <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.12em]">Avg order value</div>
                <div className="text-lg font-bold mt-0.5">{formatINR(summary.averageOrderValue)}</div>
              </div>
              <div className="bg-[#141414] border border-[#1C1C1C] rounded p-3">
                <div className="text-[10px] text-[#A1A1A1] uppercase tracking-[0.12em]">Cancelled / refunded</div>
                <div className="text-lg font-bold mt-0.5">
                  {summary.cancelledCount}
                  {summary.cancelledCount > 0 && (
                    <span className="text-[11px] font-normal text-[#A1A1A1] ml-1.5">
                      ({formatINR(summary.cancelledValue)})
                    </span>
                  )}
                </div>
              </div>
            </div>

            {summary.cancelledCount > 0 && (
              <p className="text-[10.5px] text-[#A1A1A1] mt-2">
                Cancelled and refunded orders are listed below for reference but excluded from the totals.
              </p>
            )}
            {reportCapped && (
              <p className="text-[10.5px] text-amber-400 mt-1">
                Only the latest {SALES_REPORT_ORDER_LIMIT.toLocaleString('en-IN')} orders in this range were loaded.
                Narrow the date range for a complete export.
              </p>
            )}

            <div className="mt-4 border border-[#1C1C1C] rounded overflow-x-auto">
              <table className="w-full text-xs min-w-[780px]">
                <thead className="bg-[#141414] text-[#A1A1A1]">
                  <tr>
                    <th className="text-left p-2.5">Order</th>
                    <th className="text-left p-2.5">Date</th>
                    <th className="text-left p-2.5">Customer</th>
                    <th className="text-center p-2.5">Items</th>
                    <th className="text-right p-2.5">Subtotal</th>
                    <th className="text-right p-2.5">Discount</th>
                    <th className="text-right p-2.5">Delivery</th>
                    <th className="text-right p-2.5">Total</th>
                    <th className="text-center p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {previewOrders.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-[#A1A1A1]">
                        No orders placed in this period.
                      </td>
                    </tr>
                  ) : (
                    previewOrders.map((order) => {
                      const cancelled = ['cancelled', 'refunded'].includes(
                        String(order.status || '').toLowerCase()
                      )
                      return (
                        <tr
                          key={order.orderCode || order.id}
                          className={`border-t border-[#1C1C1C] ${cancelled ? 'opacity-50' : ''}`}
                        >
                          <td className="p-2.5 font-mono text-[11px] whitespace-nowrap">
                            {order.orderCode || order.id}
                          </td>
                          <td className="p-2.5 whitespace-nowrap">{formatDate(order.createdAt)}</td>
                          <td className="p-2.5">
                            {order.customerName}
                            {(order.city || order.pinCode) && (
                              <div className="text-[10px] text-[#A1A1A1]">
                                {[order.city, order.pinCode].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="p-2.5 text-center">
                            {(order.items ?? []).reduce((sum, item) => sum + Number(item.qty || 0), 0)}
                          </td>
                          <td className="p-2.5 text-right whitespace-nowrap">
                            {formatINR(Number(order.subtotal || 0))}
                          </td>
                          <td className="p-2.5 text-right whitespace-nowrap">
                            {Number(order.discount || 0) > 0 ? `− ${formatINR(Number(order.discount))}` : '—'}
                          </td>
                          <td className="p-2.5 text-right whitespace-nowrap">
                            {formatINR(Number(order.delivery || 0))}
                          </td>
                          <td className="p-2.5 text-right whitespace-nowrap font-semibold">
                            {formatINR(Number(order.total || 0))}
                          </td>
                          <td className="p-2.5 text-center">
                            <span className={`px-2 py-0.5 text-[10px] rounded ${statusClass(order.status)}`}>
                              {order.status}
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
            {report.orders.length > previewOrders.length && (
              <p className="text-[10.5px] text-[#A1A1A1] mt-2">
                Showing the latest {previewOrders.length} of {report.orders.length} orders. Export the report to get
                every order in the selected period.
              </p>
            )}
          </>
        ) : null}
      </section>
    </div>
  )
}

/* ---------------------------------------------------------------- Settings */

function AdminSettings() {
  const [logoUrl, setLogoUrl] = useState(() => getBrandLogoUrl())
  const [saved, setSaved] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [contact, setContact] = useState<StoreContact>(() => getCachedStoreContact())
  const [contactSaving, setContactSaving] = useState(false)
  const [contactSaved, setContactSaved] = useState<string | null>(null)
  const [contactError, setContactError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    fetchStoreContact()
      .then((res) => {
        if (mounted) setContact(res.contact)
      })
      .catch(() => undefined)
    return () => {
      mounted = false
    }
  }, [])

  const handleSaveContact = async () => {
    setContactSaving(true)
    setContactError(null)
    setContactSaved(null)
    try {
      const res = await saveStoreContact({
        mobile: contact.mobile.trim(),
        email: contact.email.trim()
      })
      setContact(res.contact)
      const msg = 'Store mobile and email saved — shown in the footer and on the Contact page.'
      setContactSaved(msg)
      if (res.storage === 'local') {
        setContactError('Saved in this browser only — the store database is currently unavailable.')
      }
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Could not save store contact details')
    } finally {
      setContactSaving(false)
    }
  }

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setSaved(null)
    setUploading(true)
    try {
      const dataUrl = await fileToOptimizedImage(file)
      setLogoUrl(dataUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read logo image')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const handleSave = () => {
    setBrandLogoUrl(logoUrl)
    setSaved('Logo saved for this browser and applied across the storefront.')
  }

  const handleClear = () => {
    setLogoUrl('')
    setBrandLogoUrl('')
    setSaved('Logo reset to the default FL mark.')
  }

  return (
    <div>
      <h1 className="bebas text-[24px] tracking-wide">SETTINGS</h1>
      <p className="text-xs text-[#A1A1A1] mt-1">Store branding and homepage highlight cards</p>
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg mt-4 max-w-[640px] space-y-4">
        <div>
          <div className="text-[11px] text-[#A1A1A1] mb-2">Logo Image (landing header, navbar & footer)</div>
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-[#141414] border border-[#292929] flex items-center justify-center overflow-hidden shrink-0">
              {logoUrl ? (
                <img src={logoUrl} alt="Logo preview" className="w-full h-full object-contain" />
              ) : (
                <span className="text-sm font-bold tracking-[0.12em]">FL</span>
              )}
            </div>
            <div className="flex-1 space-y-2">
              <label
                htmlFor="logo-upload"
                className={`inline-flex items-center gap-2 border border-[#292929] bg-[#141414] px-3 py-2 text-xs cursor-pointer hover:border-[#C6A66B] transition-colors ${
                  uploading ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Processing…' : 'Upload Logo Image'}
              </label>
              <input
                ref={fileRef}
                id="logo-upload"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => handleLogoFile(e.target.files?.[0])}
              />
              <input
                value={logoUrl.startsWith('data:') ? '' : logoUrl}
                onChange={(e) => {
                  setLogoUrl(e.target.value)
                  setSaved(null)
                }}
                placeholder="Or paste a public logo image URL"
                aria-label="Logo image URL"
                className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
              />
            </div>
          </div>
          {error && <div className="text-xs text-red-400 mt-2">{error}</div>}
          {saved && <div className="text-xs text-emerald-400 mt-2">{saved}</div>}
          <div className="flex gap-2 mt-3">
            <button
              type="button"
              onClick={handleSave}
              className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold hover:bg-[#E4C284]"
            >
              Save Logo
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="border border-[#292929] px-4 py-2 text-xs text-[#A1A1A1] hover:text-white"
            >
              Reset to FL Mark
            </button>
            <button
              type="button"
              onClick={() => {
                setLogoUrl('https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=128&auto=format&fit=crop&q=80')
                setSaved(null)
              }}
              className="border border-[#292929] px-4 py-2 text-xs text-[#A1A1A1] hover:text-white"
            >
              Use Sample URL
            </button>
          </div>
          <p className="text-[10px] text-[#A1A1A1]/70 mt-3 leading-relaxed">
            The logo preference is stored in this browser (localStorage) because the current API has no
            persistent logo column. Store mobile and email are saved below through the store settings
            API (site_settings); admin credentials and payment keys remain in Vercel environment
            variables.
          </p>
        </div>
      </div>

      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg mt-4 max-w-[640px] space-y-3">
        <div>
          <div className="text-sm font-semibold flex items-center gap-2">
            <Phone className="w-4 h-4 text-[#C6A66B]" /> Store Contact Details
          </div>
          <p className="text-[11px] text-[#A1A1A1] mt-1">
            Shown on the storefront footer and Contact page. Leave a field blank to hide it.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="store-contact-mobile" className="text-[10px] text-[#A1A1A1] block mb-1">
              Store mobile / WhatsApp number
            </label>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#A1A1A1]" />
              <input
                id="store-contact-mobile"
                type="tel"
                value={contact.mobile}
                onChange={(e) => {
                  setContact({ ...contact, mobile: e.target.value })
                  setContactSaved(null)
                }}
                placeholder="e.g. +91 98765 43210"
                className="w-full bg-[#141414] border border-[#292929] pl-8 pr-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="store-contact-email" className="text-[10px] text-[#A1A1A1] block mb-1">
              Store email address
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#A1A1A1]" />
              <input
                id="store-contact-email"
                type="email"
                value={contact.email}
                onChange={(e) => {
                  setContact({ ...contact, email: e.target.value })
                  setContactSaved(null)
                }}
                placeholder="e.g. care@firstlookmenswear.in"
                className="w-full bg-[#141414] border border-[#292929] pl-8 pr-3 py-2 text-xs outline-none focus:border-[#C6A66B]"
              />
            </div>
          </div>
        </div>
        {contactError && <div className="text-xs text-red-400">{contactError}</div>}
        {contactSaved && <div className="text-xs text-emerald-400">{contactSaved}</div>}
        <button
          type="button"
          onClick={handleSaveContact}
          disabled={contactSaving}
          className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold hover:bg-[#E4C284] disabled:opacity-50"
        >
          {contactSaving ? 'Saving…' : 'Save Store Contact'}
        </button>
      </div>

      <AdminHighlightsManager />
    </div>
  )
}

function makeHighlightId(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  const suffix = Math.random().toString(36).slice(2, 7)
  return `${slug || 'highlight'}-${suffix}`
}

function AdminHighlightsManager() {
  const dialog = useDialog()
  const toast = useToast()
  const [items, setItems] = useState<StoreHighlight[]>(() => getCachedHighlights())
  const [loadingList, setLoadingList] = useState(true)
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [icon, setIcon] = useState<HighlightIconKey>('sparkles')
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetchStoreHighlights()
      .then((res) => {
        if (active) setItems(res.highlights)
      })
      .finally(() => {
        if (active) setLoadingList(false)
      })
    return () => {
      active = false
    }
  }, [])

  const persist = async (next: StoreHighlight[], successPrefix: string) => {
    setErrorMsg(null)
    setStatusMsg(null)
    setSaving(true)
    try {
      const res = await saveStoreHighlights(next)
      setItems(res.highlights)
      const where =
        res.storage === 'neon'
          ? 'saved to database for all visitors.'
          : res.storage === 'memory'
            ? 'saved in server memory (Neon not configured).'
            : 'saved in this browser (localStorage fallback).'
      setStatusMsg(`${successPrefix} — ${where}`)
      toast.success(successPrefix, where)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save highlight cards'
      setErrorMsg(msg)
      toast.error('Save failed', msg)
    } finally {
      setSaving(false)
    }
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    const cleanDesc = desc.trim()
    if (!cleanTitle || !cleanDesc) {
      setErrorMsg('Please enter both a title and a short description.')
      return
    }
    if (items.length >= 12) {
      setErrorMsg('You can show at most 12 highlight cards.')
      return
    }
    const next: StoreHighlight[] = [
      ...items,
      { id: makeHighlightId(cleanTitle), icon, title: cleanTitle, desc: cleanDesc }
    ]
    await persist(next, `Added "${cleanTitle}"`)
    setTitle('')
    setDesc('')
  }

  const handleRemove = async (target: StoreHighlight) => {
    const ok = await dialog.confirm({
      title: 'Remove highlight card?',
      message: `Remove "${target.title}" from the homepage trust strip?`,
      confirmLabel: 'Remove',
      cancelLabel: 'Keep',
      variant: 'danger'
    })
    if (!ok) return
    const next = items.filter((item) => item.id !== target.id)
    await persist(next, `Removed "${target.title}"`)
  }

  const handleReset = async () => {
    const ok = await dialog.confirm({
      title: 'Reset highlight cards?',
      message: 'Replace your current highlight cards with the 4 default store badges?',
      confirmLabel: 'Reset Defaults',
      cancelLabel: 'Cancel',
      variant: 'warning'
    })
    if (!ok) return
    await persist(DEFAULT_HIGHLIGHTS, 'Reset to default highlight cards')
  }

  return (
    <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg mt-5 max-w-[760px] space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Homepage Highlight Cards</h2>
          <p className="text-[11px] text-[#A1A1A1] mt-0.5">
            Controls the trust strip shown below “Find your fit” on the home page ({items.length}/12).
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          disabled={saving}
          className="inline-flex items-center gap-1.5 border border-[#292929] px-3 py-1.5 text-[11px] text-[#A1A1A1] hover:text-white hover:border-[#C6A66B] disabled:opacity-50"
        >
          <RefreshCw className="w-3 h-3" /> Reset Defaults
        </button>
      </div>

      {/* Existing cards */}
      {loadingList ? (
        <div className="text-xs text-[#A1A1A1] py-3">Loading highlight cards…</div>
      ) : items.length === 0 ? (
        <div className="border border-dashed border-[#292929] rounded p-4 text-xs text-[#A1A1A1] text-center">
          No highlight cards configured — this section is currently hidden on the home page. Add one below.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {items.map((item) => {
            const Icon = getHighlightIcon(item.icon)
            return (
              <div
                key={item.id}
                className="flex items-center gap-3 bg-[#141414] border border-[#292929] rounded-lg px-3 py-2.5"
              >
                <div className="w-9 h-9 rounded-lg bg-[#C6A66B]/15 text-[#E4C284] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                  <div className="text-[11px] text-[#A1A1A1] truncate">{item.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(item)}
                  disabled={saving}
                  aria-label={`Remove ${item.title}`}
                  title={`Remove ${item.title}`}
                  className="p-1.5 rounded text-[#A1A1A1] hover:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-40 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* Add new card */}
      <form onSubmit={handleAdd} className="border-t border-[#1C1C1C] pt-4 space-y-3">
        <div className="text-[11px] font-medium text-[#E4C284] uppercase tracking-wider">
          Add Highlight Card
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="hl-title" className="block text-[11px] text-[#A1A1A1] mb-1">
              Title
            </label>
            <input
              id="hl-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={60}
              placeholder="e.g. Express Delivery"
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs text-white outline-none focus:border-[#C6A66B]"
            />
          </div>
          <div>
            <label htmlFor="hl-desc" className="block text-[11px] text-[#A1A1A1] mb-1">
              Short Description
            </label>
            <input
              id="hl-desc"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              maxLength={120}
              placeholder="e.g. Dispatched within 24 hours"
              className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-xs text-white outline-none focus:border-[#C6A66B]"
            />
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#A1A1A1] mb-1.5">Icon</div>
          <div className="flex flex-wrap gap-1.5">
            {HIGHLIGHT_ICON_OPTIONS.map((opt) => {
              const Icon = getHighlightIcon(opt.key)
              const selected = icon === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setIcon(opt.key)}
                  title={opt.label}
                  aria-label={opt.label}
                  aria-pressed={selected}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] transition-colors ${
                    selected
                      ? 'bg-[#C6A66B] text-black border-[#C6A66B] font-semibold'
                      : 'bg-[#141414] border-[#292929] text-[#A1A1A1] hover:text-white hover:border-[#444]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              )
            })}
          </div>
        </div>
        {errorMsg && <div className="text-xs text-red-400">{errorMsg}</div>}
        {statusMsg && <div className="text-xs text-emerald-400">{statusMsg}</div>}
        <div className="pt-1">
          <button
            type="submit"
            disabled={saving || items.length >= 12}
            className="inline-flex items-center gap-1.5 bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold hover:bg-[#E4C284] disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            {saving ? 'Saving…' : 'Add Highlight Card'}
          </button>
        </div>
      </form>
    </div>
  )
}

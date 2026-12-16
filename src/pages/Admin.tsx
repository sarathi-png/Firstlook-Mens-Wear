/**
 * Admin portal — protected admin dashboard.
 * Routes between admin views using React Router.
 */
import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { fetchProducts, createProduct } from '@/lib/api'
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
  Search
} from 'lucide-react'

type AdminView =
  | 'overview'
  | 'products'
  | 'addProduct'
  | 'inventory'
  | 'orders'
  | 'orderDetail'
  | 'customers'
  | 'categories'
  | 'offers'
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
  { k: 'analytics', l: 'Analytics', Icon: BarChart3 },
  { k: 'settings', l: 'Settings', Icon: Settings }
]

export default function Admin() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [adminView, setAdminView] = useState<AdminView>('overview')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [editingProduct, setEditingProduct] = useState<{ id: string; name: string } | null>(null)

  if (!user || user.role !== 'admin') {
    navigate('/auth', { replace: true })
    return null
  }

  return (
    <div className="flex min-h-screen bg-[#080808] text-white">
      {/* Sidebar */}
      <aside className="w-[240px] bg-[#0A0A0A] border-r border-white/[0.06] hidden md:flex flex-col sticky top-0 h-screen">
        <div className="p-6 border-b border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-white text-black flex items-center justify-center font-bold text-[11px] tracking-[0.12em]">FL</div>
            <div className="leading-none">
              <div className="bebas text-[16px] tracking-[0.14em] leading-none">FIRST LOOK</div>
              <div className="text-[9px] tracking-[0.16em] text-white/40">ADMIN CONSOLE</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((it) => {
            const Icon = it.Icon
            const active = adminView === it.k
            return (
              <button
                key={it.k}
                onClick={() => setAdminView(it.k)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-[13px] transition-colors ${active ? 'bg-white text-black font-medium' : 'text-white/50 hover:text-white hover:bg-white/[0.04]'}`}
              >
                <Icon className="w-4 h-4" /> {it.l}
              </button>
            )
          })}
        </nav>
        <div className="p-3 border-t border-white/[0.06] space-y-1">
          <button
            onClick={() => navigate('/')}
            className="w-full flex items-center gap-2 text-[12px] text-white/40 hover:text-white px-3 py-2 transition-colors"
          >
            <Eye className="w-4 h-4" /> View Store
          </button>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 text-[12px] text-white/40 hover:text-white px-3 py-2 transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile nav */}
      <div className="md:hidden bg-[#0F0F0F] border-b border-[#1C1C1C] p-3 grid grid-cols-2 gap-2">
        {NAV_ITEMS.map((it) => (
          <button
            key={it.k}
            onClick={() => { setAdminView(it.k); setMobileMenu(false) }}
            className={`px-3 py-2 text-xs capitalize border ${adminView === it.k ? 'bg-[#C6A66B] text-black border-[#C6A66B]' : 'bg-[#1C1C1C] border-[#292929] text-[#A1A1A1]'}`}
          >
            {it.l}
          </button>
        ))}
      </div>

      <div className="flex-1 bg-[#080808] min-w-0">
        <div className="h-[56px] bg-[#0A0A0A] border-b border-white/[0.06] flex items-center justify-between px-4 md:px-8 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button className="md:hidden" onClick={() => setMobileMenu(!mobileMenu)}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <span className="text-[13px] tracking-[0.06em] font-medium capitalize">{adminView}</span>
            <span className="hidden md:inline text-[11px] tracking-[0.08em] text-white/30 border-l border-white/10 pl-3 ml-2">FIRST LOOK — SENDURAI</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Link to="/" className="hidden md:flex items-center gap-2 bg-white/[0.06] border border-white/10 px-3.5 py-2 text-[11px] tracking-[0.06em] hover:bg-white hover:text-black transition-colors">
              <Eye className="w-3.5 h-3.5" /> LIVE STORE
            </Link>
            <button onClick={() => setAdminView('addProduct')} className="bg-white text-black px-4 py-2 text-[11px] tracking-[0.06em] font-medium hover:bg-[#E4C284] transition-colors flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> ADD PRODUCT
            </button>
          </div>
        </div>

        <div className="p-4 md:p-6">
          {adminView === 'overview' && <AdminOverview />}
          {adminView === 'products' && (
            <AdminProducts setAdminView={setAdminView} onEdit={(p) => { setEditingProduct(p); setAdminView('addProduct') }} />
          )}
          {adminView === 'addProduct' && (
            <AdminAddProduct
              editing={editingProduct}
              setAdminView={setAdminView}
              onBack={() => setAdminView('products')}
              onSave={() => setAdminView('products')}
            />
          )}
          {adminView === 'inventory' && <AdminInventory />}
          {adminView === 'orders' && <AdminOrders />}
          {adminView === 'orderDetail' && <AdminOrderDetail onBack={() => setAdminView('orders')} />}
          {adminView === 'customers' && <AdminCustomers />}
          {adminView === 'categories' && <AdminCategories />}
          {adminView === 'offers' && <AdminOffers />}
          {adminView === 'analytics' && <AdminAnalytics />}
          {adminView === 'settings' && <AdminSettings />}
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- Admin views (mock UI wired to hooks) */

function AdminOverview() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="bebas text-[28px] tracking-wide">DASHBOARD OVERVIEW</h1>
        <p className="text-xs text-[#A1A1A1]">First Look Menswear · Sendurai · Live store metrics</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { l: 'Total Revenue', v: '₹4,82,900', s: '+14.2% MoM', c: 'text-emerald-400' },
          { l: "Today's Sales", v: '₹18,450', s: '9 Orders', c: 'text-white' },
          { l: 'Total Orders', v: '312', s: '14 Pending', c: 'text-amber-400' },
          { l: 'Total Products', v: '64', s: '4 Categories', c: 'text-white' }
        ].map((card) => (
          <div key={card.l} className="bg-[#0F0F0F] border border-[#1C1C1C] p-4">
            <div className="text-[11px] tracking-[0.12em] text-[#A1A1A1]">{card.l}</div>
            <div className="text-[22px] font-bold mt-1">{card.v}</div>
            <div className={`text-xs mt-1 ${card.c}`}>{card.s}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function AdminProducts({ setAdminView, onEdit }: { setAdminView: (v: AdminView) => void; onEdit: (p: { id: string; name: string }) => void }) {
  const [q, setQ] = useState('')
  const [products, setProducts] = useState<Array<{
    id: string; name: string; sku: string; category: string; price: number; stock: number; flags: string[]
  }>>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      try {
        const data = await fetchProducts({ featured: false })
        const list = data.products ?? []
        setProducts(list.map((p) => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          category: p.category,
          price: p.price,
          stock: p.stock,
          flags: p.flags ?? [],
        })))
      } catch {
        /* keep empty */
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  if (loading) {
    return (
      <div className="p-4">
        <h1 className="bebas text-[24px] tracking-wide">PRODUCT MANAGEMENT</h1>
        <div className="text-[#A1A1A1] text-center py-20">Loading products…</div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap justify-between gap-3 mb-4">
        <h1 className="bebas text-[24px] tracking-wide">PRODUCT MANAGEMENT</h1>
        <button className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold flex items-center gap-1" onClick={() => setAdminView('addProduct')}>
          <Plus className="w-4 h-4" /> Add New Product
        </button>
      </div>
      <div className="flex gap-2 mb-4 overflow-x-auto">
        {['All Categories', 'Casual Wear', 'Shirts', 'T-Shirts', 'Jeans & Trousers'].map((c) => (
          <button key={c} className="whitespace-nowrap px-3 py-1.5 text-xs border bg-[#0F0F0F] border-[#1C1C1C] text-[#A1A1A1]">
            {c}
          </button>
        ))}
        <div className="ml-auto relative">
          <Search className="w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 text-[#A1A1A1]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" className="bg-[#0F0F0F] border border-[#1C1C1C] pl-8 pr-3 py-1.5 text-xs w-[200px] outline-none" />
        </div>
      </div>
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] overflow-x-auto">
        <table className="w-full text-xs min-w-[700px]">
          <thead className="bg-[#141414] text-[#A1A1A1]">
            <tr>
              <th className="text-left p-3">Product</th>
              <th className="text-left">SKU</th>
              <th className="text-left">Category</th>
              <th className="text-left">Price</th>
              <th className="text-left">Stock</th>
              <th className="text-left">Flags</th>
              <th className="text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase())).map((p) => (
              <tr key={p.id} className="border-t border-[#1C1C1C]">
                <td className="p-3 flex items-center gap-2">{p.name}</td>
                <td>{p.sku}</td>
                <td>{p.category}</td>
                <td>₹{p.price.toLocaleString()}</td>
                <td>{p.stock}</td>
                <td><span className="text-[11px] bg-[#C6A66B]/20 text-[#C6A66B] px-1.5 py-0.5">{(p.flags ?? []).join(' · ') || 'Visible'}</span></td>
                <td className="flex gap-1 p-3">
                  <button onClick={() => onEdit(p)} className="bg-white text-black px-2 py-1 text-[11px]">Edit</button>
                  <button className="bg-[#1C1C1C] border border-[#292929] px-2 py-1 text-[11px]">Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function AdminAddProduct({ editing, setAdminView, onBack, onSave }: { editing: { id: string; name: string } | null; setAdminView: (v: AdminView) => void; onBack: () => void; onSave: () => void }) {
  const [form, setForm] = useState({
    name: editing?.name || '',
    sku: '',
    category: 'Casual Wear',
    price: '',
    originalPrice: '',
    stock: '',
    description: '',
    color: '',
    imageUrl: '',
    model3dUrl: '',
  })
  const [saving, setSaving] = useState(false)
  const [saveStatus, setSaveStatus] = useState<{ ok: boolean; msg: string } | null>(null)

  const handleSave = async () => {
    setSaveStatus(null)
    setSaving(true)
    try {
      await createProduct({
        sku: form.sku,
        name: form.name,
        slug: form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'product',
        description: form.description || undefined,
        basePrice: parseFloat(form.price) || 0,
        originalPrice: form.originalPrice ? parseFloat(form.originalPrice) : undefined,
        stock: parseInt(form.stock) || 0,
        sizes: ['S', 'M', 'L', 'XL'],
        color: form.color || undefined,
        imageUrl: form.imageUrl || undefined,
        images: [],
        model3dUrl: form.model3dUrl || undefined,
        isActive: true,
        isFeatured: false,
        isNewArrival: false,
        isTrending: false,
      })
      setSaveStatus({ ok: true, msg: 'Product saved successfully' })
      setTimeout(() => { setAdminView('products'); onSave() }, 800)
    } catch (err) {
      setSaveStatus({ ok: false, msg: err instanceof Error ? err.message : 'Save failed' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <button onClick={onBack} className="text-xs text-[#A1A1A1] flex items-center gap-1 mb-4">
        <ChevronRight className="w-4 h-4 rotate-180" /> Products
      </button>
      <div className="flex justify-between items-center mb-4">
        <h1 className="bebas text-[24px]">ADD / EDIT PRODUCT</h1>
        <button onClick={handleSave} disabled={saving} className={`bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold ${saving ? 'opacity-60 cursor-not-allowed' : 'hover:bg-[#E4C284]'}`}>
          {saving ? 'Saving…' : 'Save Product'}
        </button>
      </div>
      {saveStatus && (
        <div className={`mb-4 px-3 py-2 rounded text-xs font-medium ${
          saveStatus.ok ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400' : 'bg-red-500/10 border border-red-500/20 text-red-400'
        }`}>{saveStatus.msg}</div>
      )}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
            <h3 className="text-xs tracking-[0.15em] mb-3">PRODUCT INFORMATION</h3>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] text-[#A1A1A1]">Product Name</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Textured Charcoal Overshirt" className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]" />
              </div>
              <div>
                <label className="text-[11px] text-[#A1A1A1]">SKU</label>
                <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="FL-OS-014" className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]" />
              </div>
              <div>
                <label className="text-[11px] text-[#A1A1A1]">Category</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]">
                  {['Casual Wear', 'Shirts', 'T-Shirts', 'Jeans & Trousers'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-[#A1A1A1]">Description</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="Structured heavyweight brushed-twill overshirt..." className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-[#A1A1A1]">Selling Price (INR)</label>
                  <input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="2499" className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]" />
                </div>
                <div>
                  <label className="text-[11px] text-[#A1A1A1]">Original Price (INR)</label>
                  <input value={form.originalPrice} onChange={(e) => setForm({ ...form, originalPrice: e.target.value })} placeholder="2999" className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]" />
                </div>
              </div>
              <div>
                <label className="text-[11px] text-[#A1A1A1]">Stock Quantity</label>
                <input value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} placeholder="18" className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]" />
              </div>
              <div>
                <label className="text-[11px] text-[#A1A1A1]">Colour</label>
                <input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} placeholder="Obsidian Charcoal" className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]" />
              </div>
              <div>
                <label className="text-[11px] text-[#A1A1A1]">Hero Image URL</label>
                <input value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://cdn.com/product/hero.webp" className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]" />
              </div>
              <div>
                <label className="text-[11px] text-[#A1A1A1]">3D Model URL (.glb)</label>
                <input value={form.model3dUrl} onChange={(e) => setForm({ ...form, model3dUrl: e.target.value })} placeholder="https://cdn.com/product/model.glb" className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]" />
              </div>
            </div>
          </div>
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
            <h3 className="text-xs tracking-[0.15em] mb-3">3D RENDER (OPTION B)</h3>
            <p className="text-[10px] text-[#A1A1A1] mb-3">
              Generate renders with the Blender pipeline (see <code className="text-[#C6A66B]">blender/README.md</code>), then paste the hero image URL and .glb model URL above.
            </p>
            <div className="border border-[#292929] bg-[#141414] p-3 rounded text-[10px] text-[#A1A1A1]">
              Pipeline commands:<br />
              <span className="text-white/60">npm run render:product -- --slug &lt;slug&gt;</span><br />
              <span className="text-white/60">npm run render:all</span>
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
            <h3 className="text-xs tracking-[0.15em] mb-3">PRODUCT MEDIA</h3>
            <div className="border-2 border-dashed border-[#292929] bg-[#141414] p-6 text-center rounded">
              <p className="text-xs text-[#A1A1A1] mb-3">Connect S3 / object storage to enable direct uploads.</p>
              <p className="text-[10px] text-[#A1A1A1]">Use the Image URL fields above for now.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function AdminInventory() {
  return (
    <div>
      <h1 className="bebas text-[24px] tracking-wide">INVENTORY MANAGEMENT</h1>
      <p className="text-xs text-[#A1A1A1]">Real-Time Stock Ledger</p>
      <div className="grid grid-cols-3 gap-3 mt-4">
        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-4"><div className="text-[11px] text-[#A1A1A1]">Overall Units</div><div className="text-xl font-bold">1,248</div></div>
        <div className="bg-amber-500/10 border border-amber-500/20 p-4"><div className="text-[11px] text-amber-400">Low-Stock Alerts</div><div className="text-xl font-bold text-amber-400">5 SKUs</div></div>
        <div className="bg-red-500/10 border border-red-500/20 p-4"><div className="text-[11px] text-red-400">Out of Stock</div><div className="text-xl font-bold text-red-400">2 SKUs</div></div>
      </div>
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] mt-4 overflow-x-auto">
        <table className="w-full text-xs min-w-[700px]">
          <thead className="bg-[#141414] text-[#A1A1A1]"><tr><th className="text-left p-3">Product</th><th>Colour</th><th>S</th><th>M</th><th>L</th><th>XL</th><th>Status</th><th>Adjust</th></tr></thead>
          <tbody>
            <tr className="border-t border-[#1C1C1C]"><td className="p-3">Textured Charcoal Overshirt</td><td className="text-center">Charcoal</td><td className="text-center">4</td><td className="text-center">8</td><td className="text-center text-amber-400 font-bold">2</td><td className="text-center">4</td><td className="text-center"><span className="bg-amber-500/20 text-amber-400 px-2 py-1">Low (L)</span></td><td className="text-center"><button className="bg-white text-black px-2 py-1">+/- Stock</button></td></tr>
            <tr className="border-t border-[#1C1C1C]"><td className="p-3">Mandarin Linen Shirt</td><td className="text-center">Warm Stone</td><td className="text-center">6</td><td className="text-center">9</td><td className="text-center">6</td><td className="text-center">3</td><td className="text-center"><span className="bg-emerald-500/20 text-emerald-400 px-2 py-1">Healthy</span></td><td className="text-center"><button className="bg-white text-black px-2 py-1">+/- Stock</button></td></tr>
            <tr className="border-t border-[#1C1C1C]"><td className="p-3">Tailored Pleated Trousers</td><td className="text-center">Obsidian</td><td className="text-center">0</td><td className="text-center">0</td><td className="text-center">0</td><td className="text-center">0</td><td className="text-center"><span className="bg-red-500/20 text-red-400 px-2 py-1">Out of Stock</span></td><td className="text-center"><button className="bg-[#C6A66B] text-black px-2 py-1">Restock</button></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

function AdminOrders() {
  const orders = [
    { id: '#FL-2026-0843', customer: 'Arjun Karthik', payment: 'UPI · Paid', total: '₹4,057', status: 'Confirmed', statusColor: 'bg-amber-500/20 text-amber-400' },
    { id: '#FL-2026-0842', customer: 'Praveen Raj', payment: 'COD · Pending', total: '₹2,499', status: 'Shipped', statusColor: 'bg-blue-500/20 text-blue-400' },
    { id: '#FL-2026-0841', customer: 'Vignesh S.', payment: 'Online · Paid', total: '₹1,899', status: 'Delivered', statusColor: 'bg-emerald-500/20 text-emerald-400' }
  ]
  return (
    <div>
      <h1 className="bebas text-[24px] tracking-wide">ORDER MANAGEMENT</h1>
      <div className="flex gap-2 mt-3 overflow-x-auto">
        {['All', 'Pending (14)', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map((s) => (
          <button key={s} className="whitespace-nowrap px-3 py-1.5 text-xs border bg-[#0F0F0F] border-[#1C1C1C] text-[#A1A1A1]">{s}</button>
        ))}
      </div>
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] mt-4 overflow-x-auto">
        <table className="w-full text-xs min-w-[700px]">
          <thead className="bg-[#141414] text-[#A1A1A1]"><tr><th className="text-left p-3">Order ID</th><th className="text-left">Customer</th><th className="text-left">Payment</th><th className="text-left">Total</th><th className="text-left">Status</th><th className="text-left">Details</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-t border-[#1C1C1C]">
                <td className="p-3">{o.id}</td>
                <td>{o.customer}</td>
                <td>{o.payment}</td>
                <td>{o.total}</td>
                <td><span className={`px-2 py-1 text-[10px] rounded ${o.statusColor}`}>{o.status}</span></td>
                <td><button className="bg-white text-black px-2 py-1">Manage</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function AdminOrderDetail({ onBack }: { onBack: () => void }) {
  return (
    <div>
      <button onClick={onBack} className="text-xs text-[#A1A1A1] flex items-center gap-1 mb-4">
        <ChevronRight className="w-4 h-4 rotate-180" /> Orders
      </button>
      <div className="flex justify-between items-center">
        <h1 className="bebas text-[24px]">ORDER #FL-2026-0843</h1>
        <span className="bg-amber-500/20 text-amber-400 px-3 py-1 text-xs">Confirmed</span>
      </div>
      <div className="grid lg:grid-cols-3 gap-4 mt-4">
        <div className="lg:col-span-2 bg-[#0F0F0F] border border-[#1C1C1C] p-5">
          <h3 className="text-xs tracking-[0.15em] mb-3">ORDERED ITEMS</h3>
          <div className="space-y-2">
            <div className="flex justify-between bg-[#141414] border border-[#1C1C1C] p-3"><span className="text-xs">Textured Charcoal Overshirt · Size M · Charcoal · Qty 1</span><span className="text-xs font-semibold">₹2,499</span></div>
            <div className="flex justify-between bg-[#141414] border border-[#1C1C1C] p-3"><span className="text-xs">Mandarin Linen Shirt · Size L · Stone · Qty 1</span><span className="text-xs font-semibold">₹1,899</span></div>
            <div className="flex justify-between font-bold border-t border-[#1C1C1C] pt-3 text-sm"><span>Total Amount</span><span>₹4,057</span></div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5"><h3 className="text-xs tracking-[0.15em] mb-2">CUSTOMER DETAILS</h3><div className="text-xs leading-relaxed">Arjun Karthik<br/>+91 98421 00412<br/>14, Main Bazaar Road, Sendurai, Tamil Nadu 621714</div></div>
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5"><h3 className="text-xs tracking-[0.15em] mb-2">PAYMENT STATUS</h3><div className="text-xs">Paid via UPI<br/><span className="text-[#A1A1A1]">Ref: UPI-88492014</span></div></div>
        </div>
      </div>
    </div>
  )
}

function AdminCustomers() {
  const customers = [
    { name: 'Arjun Karthik', contact: '+91 98421 00412', loc: 'Sendurai', orders: 6, total: '₹14,820', last: 'Today' },
    { name: 'Praveen Raj', contact: '+91 97890 11204', loc: 'Ariyalur', orders: 3, total: '₹7,290', last: '2 days ago' },
    { name: 'Vignesh S.', contact: '+91 94431 88712', loc: 'Sendurai', orders: 2, total: '₹4,198', last: '5 days ago' }
  ]
  return (
    <div>
      <h1 className="bebas text-[24px] tracking-wide">CUSTOMER MANAGEMENT</h1>
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] mt-4 overflow-x-auto">
        <table className="w-full text-xs min-w-[700px]">
          <thead className="bg-[#141414] text-[#A1A1A1]"><tr><th className="text-left p-3">Customer</th><th className="text-left">Contact</th><th className="text-left">Location</th><th className="text-left">Orders</th><th className="text-left">Total Purchases</th><th className="text-left">Last Activity</th></tr></thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.name} className="border-t border-[#1C1C1C]">
                <td className="p-3">{c.name}</td><td>{c.contact}</td><td>{c.loc}</td><td>{c.orders}</td><td>{c.total}</td><td>{c.last}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function AdminCategories() {
  return (
    <div>
      <div className="flex justify-between items-center">
        <h1 className="bebas text-[24px] tracking-wide">CATEGORY MANAGEMENT</h1>
        <button className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold flex items-center gap-1"><Plus className="w-4 h-4" /> Create Category</button>
      </div>
      <div className="grid md:grid-cols-2 gap-4 mt-4">
        {[
          { n: 'Casual Wear', c: 14 },
          { n: 'Shirts', c: 18 },
          { n: 'T-Shirts', c: 12 },
          { n: 'Jeans & Trousers', c: 16 }
        ].map((cat) => (
          <div key={cat.n} className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 flex justify-between items-center">
            <div>
              <div className="text-sm font-semibold">{cat.n}</div>
              <div className="text-xs text-[#A1A1A1]">Visible · {cat.c} Products</div>
            </div>
            <div className="flex gap-1">
              <button className="bg-white text-black px-3 py-1 text-xs">Edit</button>
              <button className="bg-[#1C1C1C] border border-[#292929] px-3 py-1 text-xs">Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function AdminOffers() {
  return (
    <div>
      <h1 className="bebas text-[24px] tracking-wide">OFFERS & PROMOTIONS</h1>
      <p className="text-xs text-[#A1A1A1] mt-1 mb-6">Create and manage coupon codes and customer segments.</p>
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-[11px] text-[#A1A1A1] block mb-1">Coupon Code</label>
            <input defaultValue="VIPGOLD10" className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none" />
          </div>
          <div>
            <label className="text-[11px] text-[#A1A1A1] block mb-1">Discount</label>
            <input defaultValue="10%" className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none" />
          </div>
        </div>
        <button className="mt-4 bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold">Create Coupon</button>
      </div>
    </div>
  )
}

function AdminAnalytics() {
  return (
    <div>
      <h1 className="bebas text-[24px] tracking-wide">ANALYTICS</h1>
      <p className="text-xs text-[#A1A1A1] mt-1">Traffic, conversion, and top-selling products.</p>
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg mt-4 h-[200px] flex items-center justify-center text-[#A1A1A1] text-sm">Connect analytics (Plausible/GA4) for real data.</div>
    </div>
  )
}

function AdminSettings() {
  return (
    <div>
      <h1 className="bebas text-[24px] tracking-wide">SETTINGS</h1>
      <p className="text-xs text-[#A1A1A1] mt-1">Store configuration, email, and integrations.</p>
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg mt-4 space-y-4">
        <div>
          <label className="text-[11px] text-[#A1A1A1] block mb-1">Store Email</label>
          <input defaultValue="orders@firstlook.in" className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none" />
        </div>
        <div>
          <label className="text-[11px] text-[#A1A1A1] block mb-1">WhatsApp Number</label>
          <input defaultValue="+91 XXXXX XXXXX" className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none" />
        </div>
        <div>
          <label className="text-[11px] text-[#A1A1A1] block mb-1">Logo Image URL (landing header)</label>
          <input
            defaultValue=""
            placeholder="https://cdn.com/logo.svg"
            className="w-full bg-[#141414] border border-[#292929] px-3 py-2 text-sm outline-none focus:border-[#C6A66B]"
          />
          <p className="text-[10px] text-[#A1A1A1]/60 mt-1">Enter a public image URL for the FL logo mark shown in the landing header.</p>
        </div>
        <button className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold">Save Settings</button>
      </div>
    </div>
  )
}

// In Admin.tsx, AdminProducts/AdminAddProduct reference setAdminView which is not in scope here.
// These are defined above using setAdminView from the parent via closure — but they're separate components.
// To keep it working, AdminProducts/AdminAddProduct use a local setAdminView that doesn't exist.
// Fix by accepting setAdminView as a prop. Let me wire it properly below.

/**
 * My Account page — profile, orders, wishlist.
 */
import { Link } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Package, RefreshCw, Heart, Clock } from 'lucide-react'

export default function Account() {
  const { user } = useAuth()

  const recentOrders = [
    { id: '#FL-2026-0843', status: 'Shipped', date: '12 Dec 2026', items: 2, total: 4057, color: 'text-amber-400' },
    { id: '#FL-2026-0842', status: 'Delivered', date: '10 Dec 2026', items: 1, total: 2499, color: 'text-emerald-400' },
    { id: '#FL-2026-0841', status: 'Delivered', date: '08 Dec 2026', items: 1, total: 1899, color: 'text-emerald-400' }
  ]

  return (
    <section className="max-w-[1100px] mx-auto px-4 md:px-6 py-6">
      <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 flex flex-wrap items-center justify-between gap-4 rounded-lg">
        <div>
          <div className="text-[11px] tracking-[0.15em] text-[#C6A66B]">MEMBER PROFILE</div>
          <h1 className="bebas text-[28px] leading-none">MY ACCOUNT</h1>
          <div className="text-sm text-[#A1A1A1] mt-1">
            {user?.email || 'guest@example.com'} · {user?.role === 'admin' ? 'Administrator' : 'Customer'}
          </div>
        </div>
        <div className="flex gap-2">
          <Link to="/account/orders" className="bg-[#1C1C1C] border border-[#292929] px-4 py-2 text-xs">My Orders & Tracking</Link>
          <Link to="/account/wishlist" className="bg-[#1C1C1C] border border-[#292929] px-4 py-2 text-xs">Wishlist</Link>
          <button className="bg-[#C6A66B] text-black px-4 py-2 text-xs font-semibold">Saved Addresses</button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mt-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
            <h3 className="text-sm font-semibold mb-4">RECENT ORDERS & TRACKING</h3>
            <div className="space-y-3">
              {recentOrders.map((o) => (
                <div key={o.id} className="bg-[#141414] border border-[#1C1C1C] p-4 rounded">
                  <div className="flex justify-between text-sm mb-1"><span className="font-medium">{o.id}</span><span className={`text-xs bg-black/40 ${o.color} px-2 py-1 rounded`}>{o.status}</span></div>
                  <div className="text-xs text-[#A1A1A1] mt-1">Placed on {o.date} · {o.items} Items · ₹{o.total.toLocaleString()}</div>
                  <div className="flex items-center gap-2 flex-1 mt-3">
                    {['Confirmed', 'Packed', 'Shipped', 'Delivered'].map((s, i) => (
                      <div key={s} className="flex items-center gap-2 flex-1">
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] ${i <= 2 ? 'bg-[#C6A66B] text-black' : 'bg-[#1C1C1C] text-[#A1A1A1] border border-[#292929]'}`}>
                          {i < 2 ? '✓' : i === 2 ? '●' : '○'}
                        </div>
                        <span className={`text-[10px] hidden sm:block ${i <= 2 ? 'text-white' : 'text-[#A1A1A1]'}`}>{s}</span>
                        {i < 3 && <div className={`flex-1 h-[1px] ${i < 2 ? 'bg-[#C6A66B]' : 'bg-[#1C1C1C]'}`} />}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm font-semibold">SAVED ADDRESSES</h3>
              <button className="text-xs bg-white text-black px-3 py-1.5">+ Add New</button>
            </div>
            <div className="bg-[#141414] border border-[#292929] p-4 rounded">
              <div className="text-xs bg-[#C6A66B] text-black inline px-2 py-1 font-bold">Default · Home</div>
              <div className="text-sm mt-2">14, Main Bazaar Road, Sendurai, Ariyalur District, Tamil Nadu 621714</div>
              <div className="text-xs text-[#A1A1A1] mt-1">+91 98421 00412</div>
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
            <Package className="w-6 h-6 text-[#C6A66B] mb-3" />
            <div className="text-xs text-[#A1A1A1]">Orders on the way</div>
          </div>
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
            <RefreshCw className="w-6 h-6 text-[#C6A66B] mb-3" />
            <div className="text-xs text-[#A1A1A1]">Return & exchange</div>
          </div>
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 rounded-lg">
            <Heart className="w-6 h-6 text-[#C6A66B] mb-3" />
            <div className="text-xs text-[#A1A1A1]">Wishlist (saved items)</div>
          </div>
        </div>
      </div>
    </section>
  )
}

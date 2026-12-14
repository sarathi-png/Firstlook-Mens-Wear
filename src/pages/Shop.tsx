/**
 * Shop page — product listing with category/size/price filters and sorting.
 */
import { useState, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useProducts } from '@/hooks/useProducts'
import { ProductCard } from '@/components/ProductCard'

const CATEGORIES = ['All', 'Casual Wear', 'Shirts', 'T-Shirts', 'Jeans & Trousers']
const SIZES = ['S', 'M', 'L', 'XL']

export default function Shop() {
  const [searchParams] = useSearchParams()
  const [shopCategory, setShopCategory] = useState(searchParams.get('category') || 'All')
  const [shopSort, setShopSort] = useState('Featured')
  const [searchQ, setSearchQ] = useState('')
  const [priceRange, setPriceRange] = useState<[number, number]>([500, 4500])
  const [selectedSizeFilter, setSelectedSizeFilter] = useState('')

  const { products: allProducts, loading } = useProducts()

  const filteredProducts = useMemo(() => {
    if (!allProducts) return []
    return allProducts.filter((p) => {
      if (shopCategory !== 'All' && p.category !== shopCategory) return false
      if (searchQ && !p.name.toLowerCase().includes(searchQ.toLowerCase())) return false
      if (p.price < priceRange[0] || p.price > priceRange[1]) return false
      if (selectedSizeFilter && !p.sizes.includes(selectedSizeFilter)) return false
      return true
    }).sort((a, b) => {
      if (shopSort === 'Price: Low to High') return a.price - b.price
      if (shopSort === 'Price: High to Low') return b.price - a.price
      if (shopSort === 'Newest First') return parseInt(b.id) - parseInt(a.id)
      return 0
    })
  }, [allProducts, shopCategory, searchQ, priceRange, selectedSizeFilter, shopSort])

  if (loading) {
    return (
      <section className="max-w-[1440px] mx-auto px-4 md:px-8 py-12">
        <div className="text-[#A1A1A1] text-center py-20">Loading catalogue…</div>
      </section>
    )
  }

  return (
    <section className="max-w-[1440px] mx-auto px-4 md:px-8 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.06] pb-6 mb-6">
        <div>
          <div className="text-[11px] tracking-[0.18em] text-white/40">CATALOGUE — ALL MENSWEAR</div>
          <h1 className="bebas text-[40px] md:text-[48px] leading-none tracking-[0.02em] mt-2">PRODUCT LISTING</h1>
          <div className="text-[12.5px] text-[#A1A1A1] mt-2">{filteredProducts.length} pieces — {shopCategory}</div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search products"
              className="bg-[#141414] border border-white/10 pl-9 pr-3 py-2.5 text-[13px] w-[200px] outline-none focus:border-white/20 placeholder:text-white/30"
            />
          </div>
          <select
            value={shopSort}
            onChange={(e) => setShopSort(e.target.value)}
            className="bg-[#141414] border border-white/10 px-3 py-2.5 text-[13px] outline-none text-white/80"
          >
            <option>Sort: Featured</option>
            <option>Price: Low to High</option>
            <option>Price: High to Low</option>
            <option>Newest First</option>
          </select>
        </div>
      </div>

      <div className="flex gap-6 mt-6">
        <aside className="hidden lg:block w-[260px] shrink-0">
          <div className="bg-[#0F0F0F] border border-white/[0.06] p-5 sticky top-[80px]">
            <div className="flex items-center justify-between mb-5">
              <span className="text-[12px] tracking-[0.1em] font-medium flex items-center gap-2">FILTERS</span>
              <button
                onClick={() => {
                  setShopCategory('All')
                  setSelectedSizeFilter('')
                  setPriceRange([500, 4500])
                  setSearchQ('')
                }}
                className="text-[11px] tracking-[0.06em] text-white/50 hover:text-white border border-white/10 px-2.5 py-1"
              >
                RESET
              </button>
            </div>
            <div className="space-y-6">
              <div>
                <div className="text-[11px] tracking-[0.12em] text-white/60 mb-3">CATEGORY</div>
                <div className="space-y-2">
                  {CATEGORIES.map((cat) => (
                    <label key={cat} className="flex items-center gap-2.5 text-[13px] text-[#A1A1A1] cursor-pointer hover:text-white group">
                      <input
                        type="radio"
                        name="cat"
                        checked={shopCategory === cat}
                        onChange={() => setShopCategory(cat)}
                        className="accent-white w-3 h-3"
                      />
                      <span className="group-hover:text-white transition-colors">{cat}</span>
                      {cat !== 'All' && (
                        <span className="ml-auto text-[11px] text-white/30">
                          ({filteredProducts.filter((p) => p.category === cat).length})
                        </span>
                      )}
                    </label>
                  ))}
                </div>
              </div>
              <div className="pt-5 border-t border-white/[0.06]">
                <div className="text-[11px] tracking-[0.12em] text-white/60 mb-3">SIZE</div>
                <div className="flex gap-1.5">
                  {SIZES.map((s) => (
                    <button
                      key={s}
                      onClick={() => setSelectedSizeFilter(selectedSizeFilter === s ? '' : s)}
                      className={`flex-1 h-9 border text-xs font-medium transition-colors ${selectedSizeFilter === s ? 'bg-white text-black border-white' : 'bg-[#141414] border-white/10 text-[#A1A1A1] hover:border-white/20 hover:text-white'}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div className="pt-5 border-t border-white/[0.06]">
                <div className="text-[11px] tracking-[0.12em] text-white/60 mb-3">PRICE RANGE</div>
                <div className="text-[12px] text-[#A1A1A1] mb-2.5">₹{priceRange[0].toLocaleString()} — ₹{priceRange[1].toLocaleString()}</div>
                <input
                  type="range"
                  min={500}
                  max={4500}
                  value={priceRange[1]}
                  onChange={(e) => setPriceRange([priceRange[0], parseInt(e.target.value)])}
                  className="w-full accent-white"
                />
              </div>
            </div>
          </div>
        </aside>

        <div className="flex-1">
          <div className="flex items-center gap-2 mb-4 lg:hidden overflow-x-auto pb-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setShopCategory(cat)}
                className={`whitespace-nowrap px-3 py-1.5 text-xs border ${shopCategory === cat ? 'bg-white text-black border-white' : 'bg-[#141414] border-[#292929] text-[#A1A1A1]'}`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
            {filteredProducts.length === 0 ? (
              <div className="col-span-full text-center py-20 text-[#A1A1A1]">No products match your filters.</div>
            ) : (
              filteredProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

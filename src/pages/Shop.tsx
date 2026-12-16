/**
 * Shop page — product listing with category/size/price filters and sorting.
 *
 * Category and flag filters are URL-driven (`/shop?category=Shirts`,
 * `/shop?flag=New%20Arrival`) so links from Collections, Footer and the
 * landing page always land on a working filtered view.
 */
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, SlidersHorizontal } from 'lucide-react'
import { useProducts } from '@/hooks/useProducts'
import { useCart } from '@/contexts/CartContext'
import { useToast } from '@/contexts/ToastContext'
import { ProductCard } from '@/components/ProductCard'
import {
  CATEGORY_OPTIONS,
  filterProducts,
  getProductCategories,
  normalizeCategory,
  resolveCategoryParam
} from '@/lib/catalog'
import type { Product } from '@/lib/api'

const SIZES = ['S', 'M', 'L', 'XL']

export default function Shop() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [shopSort, setShopSort] = useState('Featured')
  const [searchQ, setSearchQ] = useState('')
  const [priceRange, setPriceRange] = useState<[number, number]>([500, 4500])
  const [selectedSizeFilter, setSelectedSizeFilter] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)

  const { products: allProducts, loading, storage } = useProducts()
  const { add } = useCart()
  const { showToast } = useToast()

  const categories = useMemo(() => {
    const result = getProductCategories(allProducts ?? [])
    for (const option of CATEGORY_OPTIONS) {
      if (!result.some((c) => normalizeCategory(c) === normalizeCategory(option))) {
        result.push(option)
      }
    }
    return result
  }, [allProducts])

  const shopCategory = resolveCategoryParam(searchParams.get('category'), categories)
  const flagFilter = searchParams.get('flag') || ''

  const filteredProducts = useMemo(() => {
    if (!allProducts) return []
    return filterProducts(allProducts, {
      category: shopCategory,
      search: searchQ,
      priceRange,
      sizeFilter: selectedSizeFilter,
      sort: shopSort,
      flag: flagFilter
    })
  }, [allProducts, shopCategory, searchQ, priceRange, selectedSizeFilter, shopSort, flagFilter])

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  const setCategory = (cat: string) => updateParam('category', cat === 'All' ? null : cat)

  const clearFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true })
    setSelectedSizeFilter('')
    setPriceRange([500, 4500])
    setSearchQ('')
    setShopSort('Featured')
  }

  const handleAdd = (product: Product) => {
    if (product.stock <= 0) return
    const size = product.sizes?.[0] || 'M'
    add(product, size, 1)
    showToast(`Added to bag (size ${size})`, product.name)
  }

  if (loading) {
    return (
      <section className="max-w-[1440px] mx-auto px-4 md:px-8 py-12">
        <div className="text-[#A1A1A1] text-center py-20">Loading catalogue…</div>
      </section>
    )
  }

  const countForCategory = (cat: string) => {
    if (!allProducts) return 0
    if (cat === 'All') return allProducts.length
    return allProducts.filter(
      (p) => normalizeCategory(p.category) === normalizeCategory(cat)
    ).length
  }

  return (
    <section className="max-w-[1440px] mx-auto px-4 md:px-8 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.06] pb-6 mb-6">
        <div>
          <div className="text-[11px] tracking-[0.18em] text-white/40">CATALOGUE — ALL MENSWEAR</div>
          <h1 className="bebas text-[40px] md:text-[48px] leading-none tracking-[0.02em] mt-2">PRODUCT LISTING</h1>
          <div className="text-[12.5px] text-[#A1A1A1] mt-2">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'piece' : 'pieces'} — {shopCategory}
            {flagFilter ? ` · ${flagFilter}` : ''}
            {storage === 'neon' ? ' · Live catalogue' : ''}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className="bg-[#141414] border border-white/10 pl-9 pr-3 py-2.5 text-[13px] w-[200px] outline-none focus:border-white/20 placeholder:text-white/30"
            />
          </div>
          <select
            value={shopSort}
            onChange={(e) => setShopSort(e.target.value)}
            aria-label="Sort products"
            className="bg-[#141414] border border-white/10 px-3 py-2.5 text-[13px] outline-none text-white/80"
          >
            <option value="Featured">Sort: Featured</option>
            <option value="Price: Low to High">Price: Low to High</option>
            <option value="Price: High to Low">Price: High to Low</option>
            <option value="Newest First">Newest First</option>
          </select>
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className="lg:hidden flex items-center gap-1.5 bg-[#141414] border border-white/10 px-3 py-2.5 text-[13px] text-white/80"
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 mt-6">
        <aside className={`w-full lg:w-[260px] shrink-0 ${filtersOpen ? 'block' : 'hidden lg:block'}`}>
          <div className="bg-[#0F0F0F] border border-white/[0.06] p-5 lg:sticky lg:top-[80px]">
            <div className="flex items-center justify-between mb-5">
              <span className="text-[12px] tracking-[0.1em] font-medium flex items-center gap-2">FILTERS</span>
              <button
                type="button"
                onClick={clearFilters}
                className="text-[11px] tracking-[0.06em] text-white/50 hover:text-white border border-white/10 px-2.5 py-1"
              >
                RESET
              </button>
            </div>
            <div className="space-y-6">
              <div>
                <div className="text-[11px] tracking-[0.12em] text-white/60 mb-3">CATEGORY</div>
                <div className="space-y-2">
                  {categories.map((cat) => (
                    <label key={cat} className="flex items-center gap-2.5 text-[13px] text-[#A1A1A1] cursor-pointer hover:text-white group">
                      <input
                        type="radio"
                        name="cat"
                        checked={normalizeCategory(shopCategory) === normalizeCategory(cat)}
                        onChange={() => setCategory(cat)}
                        className="accent-white w-3 h-3"
                      />
                      <span className="group-hover:text-white transition-colors">{cat}</span>
                      <span className="ml-auto text-[11px] text-white/30">({countForCategory(cat)})</span>
                    </label>
                  ))}
                </div>
              </div>
              {flagFilter ? (
                <div className="pt-5 border-t border-white/[0.06]">
                  <div className="text-[11px] tracking-[0.12em] text-white/60 mb-2">ACTIVE TAG</div>
                  <button
                    type="button"
                    onClick={() => updateParam('flag', null)}
                    className="inline-flex items-center gap-1.5 border border-[#C6A66B]/40 text-[#C6A66B] px-2.5 py-1 text-[11px] hover:bg-[#C6A66B] hover:text-black"
                  >
                    {flagFilter} ✕
                  </button>
                </div>
              ) : null}
              <div className="pt-5 border-t border-white/[0.06]">
                <div className="text-[11px] tracking-[0.12em] text-white/60 mb-3">SIZE</div>
                <div className="flex gap-1.5">
                  {SIZES.map((s) => (
                    <button
                      key={s}
                      type="button"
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
                <div className="text-[12px] text-[#A1A1A1] mb-2.5">
                  ₹{priceRange[0].toLocaleString()} — ₹{priceRange[1].toLocaleString()}
                </div>
                <input
                  type="range"
                  min={500}
                  max={4500}
                  step={100}
                  value={priceRange[1]}
                  onChange={(e) => setPriceRange([priceRange[0], parseInt(e.target.value, 10)])}
                  aria-label="Maximum price"
                  className="w-full accent-white"
                />
              </div>
            </div>
          </div>
        </aside>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`whitespace-nowrap px-3 py-1.5 text-xs border ${normalizeCategory(shopCategory) === normalizeCategory(cat) ? 'bg-white text-black border-white' : 'bg-[#141414] border-[#292929] text-[#A1A1A1]'}`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
            {filteredProducts.length === 0 ? (
              <div className="col-span-full text-center py-20 text-[#A1A1A1]">
                No products match your filters.
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="border border-[#292929] px-4 py-2 text-xs hover:bg-white hover:text-black transition-colors"
                  >
                    Clear filters
                  </button>
                </div>
              </div>
            ) : (
              filteredProducts.map((p) => (
                <ProductCard key={p.id} product={p} onAdd={handleAdd} />
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

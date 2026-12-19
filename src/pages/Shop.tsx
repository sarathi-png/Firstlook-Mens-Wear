/**
 * Shop page — modern marketplace-style product listing with category, size,
 * price and sort controls. Category/flag/search are URL-driven so links from
 * the Navbar, Home page, Collections and Footer always land on a working view.
 */
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, SlidersHorizontal, X } from 'lucide-react'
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
  const [searchQ, setSearchQ] = useState(() => searchParams.get('q') || '')
  const [priceRange, setPriceRange] = useState<[number, number]>([500, 4500])
  const [selectedSizeFilter, setSelectedSizeFilter] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)

  const { products: allProducts, loading, storage } = useProducts()
  const { add } = useCart()
  const { showToast } = useToast()

  // Keep the search box in sync when the header search navigates to /shop?q=…
  useEffect(() => {
    const q = searchParams.get('q') || ''
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearchQ(q)
  }, [searchParams])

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
    if (key === 'category') next.delete('q')
    setSearchParams(next, { replace: true })
  }

  const setCategory = (cat: string) => updateParam('category', cat === 'All' ? null : cat)

  const onSearchChange = (value: string) => {
    setSearchQ(value)
    const next = new URLSearchParams(searchParams)
    if (value.trim()) next.set('q', value)
    else next.delete('q')
    setSearchParams(next, { replace: true })
  }

  const clearFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true })
    setSelectedSizeFilter('')
    setPriceRange([500, 4500])
    setSearchQ('')
    setShopSort('Featured')
  }

  const handleAdd = (product: Product, size: string) => {
    if (product.stock <= 0) return
    add(product, size, 1)
    showToast(`Added to bag (size ${size})`, product.name)
  }

  if (loading) {
    return (
      <section className="max-w-[1440px] mx-auto px-4 md:px-8 py-10">
        <div className="h-8 w-56 bg-slate-200 rounded-lg animate-pulse mb-6" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-slate-200 overflow-hidden animate-pulse">
              <div className="aspect-[4/5] bg-slate-200" />
              <div className="p-4 space-y-2">
                <div className="h-3 w-1/3 bg-slate-200 rounded" />
                <div className="h-4 w-3/4 bg-slate-200 rounded" />
                <div className="h-5 w-1/2 bg-slate-200 rounded" />
              </div>
            </div>
          ))}
        </div>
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

  const activeFilterCount =
    (shopCategory !== 'All' ? 1 : 0) +
    (flagFilter ? 1 : 0) +
    (selectedSizeFilter ? 1 : 0) +
    (searchQ.trim() ? 1 : 0) +
    (priceRange[1] !== 4500 ? 1 : 0)

  return (
    <section className="max-w-[1440px] mx-auto px-4 md:px-8 py-6 md:py-8">
      {/* Breadcrumb / heading */}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div>
          <div className="text-[11px] tracking-[0.16em] text-rose-600 font-bold uppercase">Home / Shop</div>
          <h1 className="text-[26px] sm:text-[32px] font-extrabold tracking-tight text-slate-900 mt-1">
            {shopCategory === 'All' ? 'All Menswear' : shopCategory}
          </h1>
          <div className="text-[13px] text-slate-500 mt-1">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'}
            {flagFilter ? ` · ${flagFilter}` : ''}
            {storage === 'neon' ? ' · Live catalogue' : ''}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:flex-none">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={searchQ}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className="bg-white border border-slate-200 pl-10 pr-3 py-2.5 text-[13.5px] w-full lg:w-[230px] rounded-full outline-none focus:border-rose-400 text-slate-800 placeholder:text-slate-400"
            />
          </div>
          <select
            value={shopSort}
            onChange={(e) => setShopSort(e.target.value)}
            aria-label="Sort products"
            className="bg-white border border-slate-200 px-3.5 py-2.5 text-[13px] outline-none text-slate-700 rounded-full"
          >
            <option value="Featured">Sort: Featured</option>
            <option value="Price: Low to High">Price: Low to High</option>
            <option value="Price: High to Low">Price: High to Low</option>
            <option value="Newest First">Newest First</option>
          </select>
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className="lg:hidden flex items-center gap-1.5 bg-white border border-slate-200 px-4 py-2.5 text-[13px] font-medium text-slate-700 rounded-full"
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
            {activeFilterCount > 0 && (
              <span className="bg-rose-600 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Category pills */}
      <div className="flex items-center gap-2 mb-5 overflow-x-auto pb-1">
        {categories.map((cat) => {
          const active = normalizeCategory(shopCategory) === normalizeCategory(cat)
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`whitespace-nowrap px-4 py-2 text-[12.5px] font-semibold rounded-full border transition-colors ${
                active
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'
              }`}
            >
              {cat}
            </button>
          )
        })}
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Filters */}
        <aside className={`w-full lg:w-[250px] shrink-0 ${filtersOpen ? 'block' : 'hidden lg:block'}`}>
          <div className="bg-white border border-slate-200 rounded-2xl p-5 lg:sticky lg:top-[112px]">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[13px] font-bold text-slate-900 flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-rose-600" /> Filters
              </span>
              <button
                type="button"
                onClick={clearFilters}
                className="text-[11px] font-semibold text-rose-600 hover:text-rose-700"
              >
                Clear all
              </button>
            </div>
            <div className="space-y-5">
              <div>
                <div className="text-[11px] tracking-[0.1em] font-bold text-slate-400 mb-2.5 uppercase">Category</div>
                <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                  {categories.map((cat) => (
                    <label
                      key={cat}
                      className="flex items-center gap-2.5 text-[13px] text-slate-600 cursor-pointer hover:text-slate-900 py-1"
                    >
                      <input
                        type="radio"
                        name="cat"
                        checked={normalizeCategory(shopCategory) === normalizeCategory(cat)}
                        onChange={() => setCategory(cat)}
                        className="accent-rose-600 w-3.5 h-3.5"
                      />
                      <span className="flex-1">{cat}</span>
                      <span className="text-[11px] text-slate-400">({countForCategory(cat)})</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <div className="text-[11px] tracking-[0.1em] font-bold text-slate-400 mb-2.5 uppercase">Size</div>
                <div className="flex gap-2">
                  {SIZES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedSizeFilter(selectedSizeFilter === s ? '' : s)}
                      className={`flex-1 h-9 rounded-lg border text-xs font-bold transition-colors ${
                        selectedSizeFilter === s
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <div className="text-[11px] tracking-[0.1em] font-bold text-slate-400 mb-2.5 uppercase">Max price</div>
                <div className="text-[13px] font-semibold text-slate-800 mb-2">
                  Under ₹{priceRange[1].toLocaleString('en-IN')}
                </div>
                <input
                  type="range"
                  min={500}
                  max={4500}
                  step={100}
                  value={priceRange[1]}
                  onChange={(e) => setPriceRange([priceRange[0], parseInt(e.target.value, 10)])}
                  aria-label="Maximum price"
                  className="w-full accent-rose-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                  <span>₹500</span>
                  <span>₹4,500</span>
                </div>
              </div>

              {flagFilter ? (
                <div className="pt-4 border-t border-slate-100">
                  <div className="text-[11px] tracking-[0.1em] font-bold text-slate-400 mb-2 uppercase">Active tag</div>
                  <button
                    type="button"
                    onClick={() => updateParam('flag', null)}
                    className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 text-rose-700 px-3 py-1.5 rounded-full text-[11px] font-semibold"
                  >
                    {flagFilter} <X className="w-3 h-3" />
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </aside>

        {/* Products */}
        <div className="flex-1 min-w-0">
          {activeFilterCount > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <span className="text-[12px] text-slate-500 font-medium">{activeFilterCount} filter{activeFilterCount === 1 ? '' : 's'} active</span>
              <button
                type="button"
                onClick={clearFilters}
                className="text-[12px] font-semibold text-rose-600 hover:underline"
              >
                Reset
              </button>
            </div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
            {filteredProducts.length === 0 ? (
              <div className="col-span-full bg-white border border-dashed border-slate-300 rounded-2xl text-center py-16 px-4 text-slate-500">
                <div className="text-base font-semibold text-slate-700">No products match your filters</div>
                <p className="text-[13px] mt-1">Try a different category, size or price range.</p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-4 bg-slate-900 text-white px-5 py-2.5 rounded-full text-xs font-bold hover:bg-slate-800 transition-colors"
                >
                  Clear filters
                </button>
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

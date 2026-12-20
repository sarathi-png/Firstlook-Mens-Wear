/**
 * Unit tests — shared catalog filtering & sorting logic (Shop page).
 */
import { describe, it, expect } from 'vitest'
import { type Product } from '@/lib/api'
import {
  CATEGORY_OPTIONS,
  NEW_ARRIVAL_DAYS,
  buildProductSlug,
  filterProducts,
  generateCouponCode,
  getProductCategories,
  getProductTags,
  hasProductTag,
  mergeCategoryOptions,
  resolveCategoryParam,
  slugify
} from '@/lib/catalog'

const DAY_MS = 24 * 60 * 60 * 1000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString()

const PRODUCTS: Product[] = [
  {
    // Uploaded 2 days ago → New Arrival (stored "Featured" flag must be ignored)
    id: '1', sku: 'FL-OS-014', name: 'Textured Charcoal Overshirt', slug: 'tco',
    price: 2499, category: 'Casual Wear', image: '', images: [], color: 'Charcoal',
    stock: 18, sizes: ['S','M','L','XL'], flags: ['Featured'], description: '', isFeatured: true,
    sold: 0, createdAt: daysAgo(2),
  },
  {
    // Uploaded 40 days ago, 12 sold → Trending (not New Arrival, not Featured)
    id: '2', sku: 'FL-SH-021', name: 'Mandarin Linen Shirt', slug: 'mls',
    price: 1899, category: 'Shirts', image: '', images: [], color: 'Stone',
    stock: 24, sizes: ['S','M','L','XL'], flags: ['New Arrival'], description: '',
    sold: 12, createdAt: daysAgo(40),
  },
  {
    // Uploaded 35 days ago, no sales → Featured
    id: '3', sku: 'FL-TS-008', name: 'Heavyweight Essential Tee', slug: 'het',
    price: 1199, category: 'T-Shirts', image: '', images: [], color: 'Black',
    stock: 36, sizes: ['S','M','L','XL'], flags: [], description: '',
    sold: 0, createdAt: daysAgo(35),
  },
  {
    // Uploaded 50 days ago, no sales → Featured
    id: '4', sku: 'FL-TR-033', name: 'Tailored Pleated Trousers', slug: 'tpt',
    price: 2299, category: 'Jeans & Trousers', image: '', images: [], color: 'Obsidian',
    stock: 0, sizes: ['S','M','L','XL'], flags: [], description: '',
    sold: 0, createdAt: daysAgo(50),
  },
]

const baseFilters = {
  category: 'All',
  search: '',
  priceRange: [500, 4500] as [number, number],
  sizeFilter: '',
  sort: 'Featured'
}

describe('catalog filtering', () => {
  it('filters by category (case-insensitive)', () => {
    const result = filterProducts(PRODUCTS, { ...baseFilters, category: 'shirts' })
    expect(result).toHaveLength(1)
    expect(result[0].name).toBe('Mandarin Linen Shirt')
  })

  it('filters by search query across name, category and colour', () => {
    const byName = filterProducts(PRODUCTS, { ...baseFilters, search: 'tee' })
    expect(byName).toHaveLength(1)
    expect(byName[0].name).toContain('Tee')

    const byColour = filterProducts(PRODUCTS, { ...baseFilters, search: 'obsidian' })
    expect(byColour).toHaveLength(1)
    expect(byColour[0].name).toBe('Tailored Pleated Trousers')
  })

  it('filters by price range', () => {
    const result = filterProducts(PRODUCTS, { ...baseFilters, priceRange: [1100, 2000] })
    expect(result.map((p) => p.name).sort()).toEqual([
      'Heavyweight Essential Tee',
      'Mandarin Linen Shirt'
    ])
  })

  it('filters by size', () => {
    const prods: Product[] = [{ ...PRODUCTS[0], sizes: ['S', 'M'] }]
    expect(filterProducts(prods, { ...baseFilters, sizeFilter: 'XL' })).toHaveLength(0)
    expect(filterProducts(prods, { ...baseFilters, sizeFilter: 'M' })).toHaveLength(1)
  })

  it('filters by automatically derived tag (New Arrival / Trending / Featured)', () => {
    const fresh = filterProducts(PRODUCTS, { ...baseFilters, flag: 'New Arrival' })
    expect(fresh.map((p) => p.name)).toEqual(['Textured Charcoal Overshirt'])

    const trending = filterProducts(PRODUCTS, { ...baseFilters, flag: 'trending' })
    expect(trending.map((p) => p.name)).toEqual(['Mandarin Linen Shirt'])

    const featured = filterProducts(PRODUCTS, { ...baseFilters, flag: 'Featured' })
    expect(featured.map((p) => p.name).sort()).toEqual([
      'Heavyweight Essential Tee',
      'Tailored Pleated Trousers'
    ])
  })

  it('orders Trending by units sold (highest first)', () => {
    const trendingProds: Product[] = [
      { ...PRODUCTS[2], id: 't1', name: 'Low Seller', sold: 2, createdAt: daysAgo(60) },
      { ...PRODUCTS[2], id: 't2', name: 'Top Seller', sold: 20, createdAt: daysAgo(60) },
      { ...PRODUCTS[2], id: 't3', name: 'Mid Seller', sold: 7, createdAt: daysAgo(60) }
    ]
    const result = filterProducts(trendingProds, { ...baseFilters, flag: 'Trending' })
    expect(result.map((p) => p.name)).toEqual(['Top Seller', 'Mid Seller', 'Low Seller'])
  })

  it('sorts price low to high', () => {
    const result = filterProducts(PRODUCTS, { ...baseFilters, sort: 'Price: Low to High' })
    expect(result.map((p) => p.price)).toEqual([1199, 1899, 2299, 2499])
  })

  it('sorts price high to low', () => {
    const result = filterProducts(PRODUCTS, { ...baseFilters, sort: 'Price: High to Low' })
    expect(result.map((p) => p.price)).toEqual([2499, 2299, 1899, 1199])
  })

  it('sorts newest first using createdAt', () => {
    const result = filterProducts(PRODUCTS, { ...baseFilters, sort: 'Newest First' })
    expect(result.map((p) => p.name)).toEqual([
      'Textured Charcoal Overshirt',
      'Heavyweight Essential Tee',
      'Mandarin Linen Shirt',
      'Tailored Pleated Trousers'
    ])
  })
})

describe('catalog helpers', () => {
  describe('automatic product tags', () => {
    it('tags products uploaded within the window as New Arrival, ignoring manual flags', () => {
      expect(getProductTags(PRODUCTS[0])).toEqual(['New Arrival'])
      expect(NEW_ARRIVAL_DAYS).toBe(30)
    })

    it('tags sold products as Trending (and not Featured)', () => {
      expect(getProductTags(PRODUCTS[1])).toEqual(['Trending'])
      expect(hasProductTag(PRODUCTS[1], 'Trending')).toBe(true)
      expect(hasProductTag(PRODUCTS[1], 'Featured')).toBe(false)
    })

    it('tags remaining products as Featured', () => {
      expect(getProductTags(PRODUCTS[2])).toEqual(['Featured'])
      expect(getProductTags(PRODUCTS[3])).toEqual(['Featured'])
    })

    it('tags a recently uploaded product with sales as both New Arrival and Trending', () => {
      const hot = { ...PRODUCTS[0], sold: 5 }
      expect(getProductTags(hot)).toEqual(['New Arrival', 'Trending'])
    })

    it('falls back to stored flags when a product has no upload date (seeded catalog)', () => {
      const base: Product = { ...PRODUCTS[0], createdAt: undefined, isFeatured: false, flags: ['Trending'] }
      expect(getProductTags(base)).toEqual(['Trending'])
      expect(getProductTags({ ...base, flags: [] })).toEqual([])
    })
  })

  it('derives category list from live products with All first', () => {
    expect(getProductCategories(PRODUCTS)).toEqual([
      'All',
      'Casual Wear',
      'Shirts',
      'T-Shirts',
      'Jeans & Trousers'
    ])
  })

  it('resolves category URL params against live categories', () => {
    const categories = getProductCategories(PRODUCTS)
    expect(resolveCategoryParam('shirts', categories)).toBe('Shirts')
    expect(resolveCategoryParam('UNKNOWN', categories)).toBe('All')
    expect(resolveCategoryParam('all', categories)).toBe('All')
  })

  it('exposes the seeded category names', () => {
    expect(CATEGORY_OPTIONS).toEqual(['Casual Wear', 'Shirts', 'T-Shirts', 'Jeans & Trousers', 'Leather Jackets'])
  })

  it('merges live admin categories into product form options', () => {
    const merged = mergeCategoryOptions([
      { name: 'Leather Jackets', is_active: true },
      { name: 'Blazers', is_active: true },
      { name: 'Paused Category', is_active: false }
    ])
    expect(merged).toContain('Leather Jackets')
    expect(merged).toContain('Blazers')
    expect(merged).not.toContain('Paused Category')
    expect(merged.filter((c) => c === 'Leather Jackets')).toHaveLength(1)
  })

  it('generates unique uppercase coupon codes automatically', () => {
    const a = generateCouponCode()
    const b = generateCouponCode()
    expect(a).toMatch(/^FL-[A-Z0-9]{6}$/)
    expect(a).not.toBe(b)
    expect(mergeCategoryOptions([])).toContain('Leather Jackets')
  })

  it('slugifies and builds unique product slugs', () => {
    expect(slugify('  Polo Fit Pant!! ')).toBe('polo-fit-pant')
    expect(buildProductSlug('Polo Fit Pant', 'FL-PT-PF-001')).toBe('polo-fit-pant-fl-pt-pf-001')
  })
})

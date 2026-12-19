/**
 * Unit tests — shared catalog filtering & sorting logic (Shop page).
 */
import { describe, it, expect } from 'vitest'
import { type Product } from '@/lib/api'
import {
  CATEGORY_OPTIONS,
  buildProductSlug,
  filterProducts,
  generateCouponCode,
  getProductCategories,
  mergeCategoryOptions,
  resolveCategoryParam,
  slugify
} from '@/lib/catalog'

const PRODUCTS: Product[] = [
  {
    id: '1', sku: 'FL-OS-014', name: 'Textured Charcoal Overshirt', slug: 'tco',
    price: 2499, category: 'Casual Wear', image: '', images: [], color: 'Charcoal',
    stock: 18, sizes: ['S','M','L','XL'], flags: ['New Arrival'], description: '', isFeatured: true,
    createdAt: '2026-01-04T00:00:00.000Z',
  },
  {
    id: '2', sku: 'FL-SH-021', name: 'Mandarin Linen Shirt', slug: 'mls',
    price: 1899, category: 'Shirts', image: '', images: [], color: 'Stone',
    stock: 24, sizes: ['S','M','L','XL'], flags: ['Trending'], description: '',
    createdAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: '3', sku: 'FL-TS-008', name: 'Heavyweight Essential Tee', slug: 'het',
    price: 1199, category: 'T-Shirts', image: '', images: [], color: 'Black',
    stock: 36, sizes: ['S','M','L','XL'], flags: [], description: '',
    createdAt: '2026-01-03T00:00:00.000Z',
  },
  {
    id: '4', sku: 'FL-TR-033', name: 'Tailored Pleated Trousers', slug: 'tpt',
    price: 2299, category: 'Jeans & Trousers', image: '', images: [], color: 'Obsidian',
    stock: 0, sizes: ['S','M','L','XL'], flags: [], description: '',
    createdAt: '2026-01-01T00:00:00.000Z',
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

  it('filters by flag', () => {
    expect(filterProducts(PRODUCTS, { ...baseFilters, flag: 'New Arrival' })).toHaveLength(1)
    expect(filterProducts(PRODUCTS, { ...baseFilters, flag: 'trending' })).toHaveLength(1)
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

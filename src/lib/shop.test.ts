/**
 * Unit tests — product filtering & sorting logic (Shop page).
 */
import { describe, it, expect } from 'vitest'
import { type Product } from '@/lib/api'

const PRODUCTS: Product[] = [
  {
    id: '1', sku: 'FL-OS-014', name: 'Textured Charcoal Overshirt', slug: 'tco',
    price: 2499, category: 'Casual Wear', image: '', images: [], color: 'Charcoal',
    stock: 18, sizes: ['S','M','L','XL'], flags: ['New Arrival'], description: '', isFeatured: true,
  },
  {
    id: '2', sku: 'FL-SH-021', name: 'Mandarin Linen Shirt', slug: 'mls',
    price: 1899, category: 'Shirts', image: '', images: [], color: 'Stone',
    stock: 24, sizes: ['S','M','L','XL'], flags: ['Trending'], description: '',
  },
  {
    id: '3', sku: 'FL-TS-008', name: 'Heavyweight Essential Tee', slug: 'het',
    price: 1199, category: 'T-Shirts', image: '', images: [], color: 'Black',
    stock: 36, sizes: ['S','M','L','XL'], flags: [], description: '',
  },
  {
    id: '4', sku: 'FL-TR-033', name: 'Tailored Pleated Trousers', slug: 'tpt',
    price: 2299, category: 'Jeans & Trousers', image: '', images: [], color: 'Obsidian',
    stock: 0, sizes: ['S','M','L','XL'], flags: [], description: '',
  },
]

function filterProducts(products: Product[], filters: {
  category: string
  search: string
  priceRange: [number, number]
  sizeFilter: string
  sort: string
}) {
  return products.filter((p) => {
    if (filters.category !== 'All' && p.category !== filters.category) return false
    if (filters.search && !p.name.toLowerCase().includes(filters.search.toLowerCase())) return false
    if (p.price < filters.priceRange[0] || p.price > filters.priceRange[1]) return false
    if (filters.sizeFilter && !p.sizes.includes(filters.sizeFilter)) return false
    return true
  }).sort((a, b) => {
    if (filters.sort === 'Price: Low to High') return a.price - b.price
    if (filters.sort === 'Price: High to Low') return b.price - a.price
    if (filters.sort === 'Newest First') return parseInt(b.id) - parseInt(a.id)
    return 0
  })
}

describe('product filtering', () => {
  it('filters by category', () => {
    const result = filterProducts(PRODUCTS, { category: 'Shirts', search: '', priceRange: [500, 4500], sizeFilter: '', sort: 'Featured' })
    expect(result).toHaveLength(1)
    expect(result[0].name).toBe('Mandarin Linen Shirt')
  })

  it('filters by search query', () => {
    const result = filterProducts(PRODUCTS, { category: 'All', search: 'tee', priceRange: [500, 4500], sizeFilter: '', sort: 'Featured' })
    expect(result).toHaveLength(1)
    expect(result[0].name).toContain('Tee')
  })

  it('filters by price range', () => {
    const result = filterProducts(PRODUCTS, { category: 'All', search: '', priceRange: [1100, 2000], sizeFilter: '', sort: 'Featured' })
    expect(result.map((p) => p.name).sort()).toEqual(['Heavyweight Essential Tee', 'Mandarin Linen Shirt'])
  })

  it('filters by size', () => {
    // All products have all sizes in this fixture; test with a product missing XL
    const prods: Product[] = [
      { ...PRODUCTS[0], sizes: ['S', 'M'] },
    ]
    const result = filterProducts(prods, { category: 'All', search: '', priceRange: [500, 4500], sizeFilter: 'XL', sort: 'Featured' })
    expect(result).toHaveLength(0)
  })

  it('sorts price low to high', () => {
    const result = filterProducts(PRODUCTS, { category: 'All', search: '', priceRange: [500, 4500], sizeFilter: '', sort: 'Price: Low to High' })
    expect(result.map((p) => p.price)).toEqual([1199, 1899, 2299, 2499])
  })

  it('sorts price high to low', () => {
    const result = filterProducts(PRODUCTS, { category: 'All', search: '', priceRange: [500, 4500], sizeFilter: '', sort: 'Price: High to Low' })
    expect(result.map((p) => p.price)).toEqual([2499, 2299, 1899, 1199])
  })

  it('excludes out of stock from being filtered by size filter', () => {
    const result = filterProducts(PRODUCTS, { category: 'All', search: '', priceRange: [500, 4500], sizeFilter: 'M', sort: 'Featured' })
    expect(result).toHaveLength(4) // all have size M
  })
})

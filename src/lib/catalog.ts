/**
 * Catalog helpers shared by Shop, Collections, Admin and unit tests.
 */
import type { Product } from '@/lib/api'

export const CATEGORY_OPTIONS = [
  'Casual Wear',
  'Shirts',
  'T-Shirts',
  'Jeans & Trousers'
] as const

export interface ProductFilterOptions {
  category: string
  search: string
  priceRange: [number, number]
  sizeFilter: string
  sort: string
  flag?: string
}

export function normalizeCategory(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

/** Returns ["All", ...distinct category names from the live catalog]. */
export function getProductCategories(products: Product[]): string[] {
  const seen = new Map<string, string>()
  for (const product of products) {
    const name = (product.category ?? '').trim()
    if (!name || normalizeCategory(name) === 'uncategorised') continue
    const key = name.toLowerCase()
    if (!seen.has(key)) seen.set(key, name)
  }
  return ['All', ...Array.from(seen.values())]
}

/** Matches a URL category param to a catalog category (case-insensitive). */
export function resolveCategoryParam(
  raw: string | null | undefined,
  categories: string[]
): string {
  const wanted = normalizeCategory(raw)
  if (!wanted || wanted === 'all') return 'All'
  return categories.find((c) => normalizeCategory(c) === wanted) ?? 'All'
}

export function filterProducts(
  products: Product[],
  filters: ProductFilterOptions
): Product[] {
  const wantedCategory = normalizeCategory(filters.category)
  const search = filters.search.trim().toLowerCase()
  const wantedFlag = normalizeCategory(filters.flag)

  return products
    .map((product, index) => ({ product, index }))
    .filter(({ product }) => {
      if (
        wantedCategory &&
        wantedCategory !== 'all' &&
        normalizeCategory(product.category) !== wantedCategory
      ) {
        return false
      }
      if (search) {
        const haystack = `${product.name} ${product.category} ${product.color}`.toLowerCase()
        if (!haystack.includes(search)) return false
      }
      if (product.price < filters.priceRange[0] || product.price > filters.priceRange[1]) {
        return false
      }
      if (filters.sizeFilter && !(product.sizes ?? []).includes(filters.sizeFilter)) {
        return false
      }
      if (wantedFlag) {
        const flags = (product.flags ?? []).map((f) => f.toLowerCase())
        if (!flags.includes(wantedFlag)) return false
      }
      return true
    })
    .sort((a, b) => {
      const A = a.product
      const B = b.product
      if (filters.sort === 'Price: Low to High') return A.price - B.price
      if (filters.sort === 'Price: High to Low') return B.price - A.price
      if (filters.sort === 'Newest First') {
        const at = A.createdAt ? new Date(A.createdAt).getTime() : 0
        const bt = B.createdAt ? new Date(B.createdAt).getTime() : 0
        if (bt !== at) return bt - at
        return b.index - a.index
      }
      return a.index - b.index
    })
    .map(({ product }) => product)
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Unique-ish product slug built from name + SKU (SKU is unique in Neon). */
export function buildProductSlug(name: string, sku: string): string {
  const base = slugify(name) || 'product'
  const suffix = slugify(sku)
  return suffix ? `${base}-${suffix}` : base
}

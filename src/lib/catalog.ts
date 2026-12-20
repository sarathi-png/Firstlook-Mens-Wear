/**
 * Catalog helpers shared by Shop, Collections, Admin and unit tests.
 */
import type { Product } from '@/lib/api'

export const CATEGORY_OPTIONS = [
  'Casual Wear',
  'Shirts',
  'T-Shirts',
  'Jeans & Trousers',
  'Leather Jackets'
] as const

/** Merges the static fallback list with live categories from the admin API. */
export function mergeCategoryOptions(dynamic: Array<{ name: string; is_active?: boolean }>): string[] {
  const out: string[] = [...CATEGORY_OPTIONS]
  const seen = new Set(out.map((c) => c.toLowerCase()))
  for (const c of dynamic) {
    const name = (c.name ?? '').trim()
    if (!name || c.is_active === false) continue
    const key = name.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      out.push(name)
    }
  }
  return out
}

function randomCodeChars(length: number, alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'): string {
  let out = ''
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(length)
    cryptoObj.getRandomValues(bytes)
    for (const byte of bytes) out += alphabet[byte % alphabet.length]
  } else {
    for (let i = 0; i < length; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return out
}

/** Generates a readable, unique-enough coupon code such as FL-K7M2QX. */
export function generateCouponCode(): string {
  return `FL-${randomCodeChars(6)}`
}

/** Normalises a manually entered coupon code (uppercase, URL/typing friendly). */
export function normalizeCouponCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
}

/**
 * Builds a human-readable coupon code from an offer name, e.g.
 * "Monsoon Sale" + 10% → MONSOONSALE10, "Flat ₹200" → FLAT200.
 * Falls back to a random code when the name has no letters/digits.
 */
export function generateCouponCodeFromName(
  name: string,
  type: 'percentage' | 'fixed' = 'percentage',
  value?: number
): string {
  const base = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 14)
  if (!base) return generateCouponCode()
  const n = value != null && Number.isFinite(value) && value > 0 ? Math.round(value) : null
  const suffix = n != null ? String(n) : ''
  const code = `${base}${suffix}`.slice(0, 30)
  return type === 'fixed' && !suffix ? `${base}OFF` : code
}

/**
 * Generates a category-aware product code (SKU) for new products,
 * e.g. Shirts → FL-SH-8K2M, Leather Jackets → FL-LJ-7Q9X.
 */
export function generateProductSku(category = '', seed?: number): string {
  const words = (category || '')
    .replace(/&/g, ' ')
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  let prefix: string
  if (words.length > 1) {
    prefix = words
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 3)
  } else {
    prefix = (words[0] || 'FL').slice(0, 2).toUpperCase()
  }
  if (!prefix) prefix = 'FL'
  const stamp = Math.floor(seed ?? Date.now())
    .toString(36)
    .slice(-3)
    .toUpperCase()
  const body = randomCodeChars(2) + stamp
  return `FL-${prefix}-${body}`
}

export interface ProductFilterOptions {
  category: string
  search: string
  priceRange: [number, number]
  sizeFilter: string
  sort: string
  flag?: string
}

export type ProductTag = 'New Arrival' | 'Trending' | 'Featured'

/** Products uploaded within this many days are automatically tagged "New Arrival". */
export const NEW_ARRIVAL_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

function createdAtMs(product: Product): number | null {
  if (!product.createdAt) return null
  const ms = Date.parse(product.createdAt)
  return Number.isFinite(ms) ? ms : null
}

/**
 * Tags are derived automatically from the product's upload date and sales:
 *  - "New Arrival": uploaded within the last {@link NEW_ARRIVAL_DAYS} days
 *  - "Trending": has at least one sale (any product with `sold > 0`)
 *  - "Featured": everything else (neither new nor trending)
 * Seeded/legacy products without an upload date fall back to their stored flags.
 */
export function getProductTags(product: Product, now: number = Date.now()): ProductTag[] {
  const created = createdAtMs(product)
  if (created === null) {
    const stored = (product.flags ?? []).map((f) => f.toLowerCase())
    const legacy: ProductTag[] = []
    if (product.isNewArrival || stored.includes('new arrival')) legacy.push('New Arrival')
    if (product.isTrending || stored.includes('trending')) legacy.push('Trending')
    if (product.isFeatured || stored.includes('featured')) legacy.push('Featured')
    return legacy
  }

  const isNew = created <= now + DAY_MS && now - created <= NEW_ARRIVAL_DAYS * DAY_MS
  const isTrending = Number(product.sold ?? 0) > 0
  const tags: ProductTag[] = []
  if (isNew) tags.push('New Arrival')
  if (isTrending) tags.push('Trending')
  if (!isNew && !isTrending) tags.push('Featured')
  return tags
}

/** Case-insensitive tag check (e.g. `hasProductTag(p, 'trending')`). */
export function hasProductTag(product: Product, tag: string, now: number = Date.now()): boolean {
  const wanted = tag.trim().toLowerCase()
  return getProductTags(product, now).some((t) => t.toLowerCase() === wanted)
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
      if (wantedFlag && !hasProductTag(product, wantedFlag)) {
        return false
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
      /* Tag views are ordered by what defines them: trending by units sold, new arrivals by upload date. */
      if (wantedFlag === 'trending') {
        const diff = Number(B.sold ?? 0) - Number(A.sold ?? 0)
        if (diff !== 0) return diff
      }
      if (wantedFlag === 'new arrival') {
        const at = createdAtMs(A) ?? 0
        const bt = createdAtMs(B) ?? 0
        if (bt !== at) return bt - at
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

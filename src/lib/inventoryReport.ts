/**
 * Inventory filtering + export helpers for Admin → Inventory.
 * The table and exports share the same criteria: stock status, category and
 * product search, so what you see is exactly what gets exported.
 */
import type { Product } from './api'
import {
  downloadCsv,
  downloadJson,
  localDateStamp,
  safeFilenamePart,
  type CsvCell
} from './exportUtils'

export type InventoryStatusKey = 'healthy' | 'low' | 'out'
export type InventoryStatusFilter = 'all' | InventoryStatusKey | 'in'
export type InventoryExportFormat = 'csv' | 'json'

export interface InventoryFilter {
  status?: InventoryStatusFilter
  category?: string
  search?: string
}

export const DEFAULT_INVENTORY_FILTER: Required<InventoryFilter> = {
  status: 'all',
  category: 'all',
  search: ''
}

export const INVENTORY_STATUS_OPTIONS: Array<{ value: InventoryStatusFilter; label: string }> = [
  { value: 'all', label: 'All stock' },
  { value: 'in', label: 'In stock (healthy + low)' },
  { value: 'healthy', label: 'Healthy (above 5 units)' },
  { value: 'low', label: 'Low stock (1–5 units)' },
  { value: 'out', label: 'Out of stock (0 units)' }
]

export function inventoryStatus(stock: number): InventoryStatusKey {
  if (stock <= 0) return 'out'
  if (stock <= 5) return 'low'
  return 'healthy'
}

export function inventoryStatusLabel(status: InventoryStatusKey): string {
  if (status === 'out') return 'Out of Stock'
  if (status === 'low') return 'Low'
  return 'Healthy'
}

export function filterInventory(products: Product[], filter: InventoryFilter = {}): Product[] {
  const status = filter.status ?? 'all'
  const category = (filter.category ?? 'all').trim()
  const search = (filter.search ?? '').trim().toLowerCase()

  return products.filter((p) => {
    const stockState = inventoryStatus(p.stock)
    if (status === 'in' && stockState === 'out') return false
    if (status === 'healthy' && stockState !== 'healthy') return false
    if (status === 'low' && stockState !== 'low') return false
    if (status === 'out' && stockState !== 'out') return false
    if (category && category !== 'all' && (p.category || 'Uncategorised') !== category) return false
    if (search) {
      const haystack = [p.name, p.sku, p.color, p.category, ...(p.sizes ?? [])]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(search)) return false
    }
    return true
  })
}

export function inventoryCategories(products: Product[]): string[] {
  return Array.from(new Set(products.map((p) => p.category || 'Uncategorised'))).sort((a, b) =>
    a.localeCompare(b)
  )
}

function sizeStockText(product: Product): string {
  const entries = Object.entries(product.sizeStock ?? {})
  if (entries.length === 0) return ''
  const order = product.sizes ?? []
  entries.sort(([a], [b]) => {
    const ai = order.indexOf(a)
    const bi = order.indexOf(b)
    if (ai === -1 && bi === -1) return a.localeCompare(b)
    if (ai === -1) return 1
    if (bi === -1) return -1
    return ai - bi
  })
  return entries.map(([size, stock]) => `${size}: ${stock}`).join(' | ')
}

export function inventoryExportRows(products: Product[]): CsvCell[][] {
  const header: CsvCell[] = [
    'SKU',
    'Product',
    'Category',
    'Colour',
    'Sizes',
    'Stock by size',
    'Selling price (INR)',
    'Original price (INR)',
    'Current stock',
    'Stock status',
    'Units sold',
    'Created at'
  ]
  const rows = products.map<CsvCell[]>((p) => [
    p.sku,
    p.name,
    p.category || 'Uncategorised',
    p.color || '',
    (p.sizes ?? []).join(' | '),
    sizeStockText(p),
    p.price,
    p.originalPrice ?? '',
    p.stock,
    inventoryStatusLabel(inventoryStatus(p.stock)),
    p.sold ?? 0,
    p.createdAt ?? ''
  ])
  return [header, ...rows]
}

export function inventoryExportPayload(products: Product[], filter: InventoryFilter, now = new Date()) {
  const rows = products.map((p) => ({
    sku: p.sku,
    name: p.name,
    category: p.category || 'Uncategorised',
    colour: p.color || '',
    sizes: p.sizes ?? [],
    sizeStock: p.sizeStock ?? {},
    sellingPrice: p.price,
    originalPrice: p.originalPrice ?? null,
    stock: p.stock,
    stockStatus: inventoryStatusLabel(inventoryStatus(p.stock)),
    unitsSold: p.sold ?? 0,
    createdAt: p.createdAt ?? null
  }))
  return {
    generatedAt: now.toISOString(),
    criteria: {
      status: filter.status ?? 'all',
      category: filter.category ?? 'all',
      search: filter.search?.trim() ?? ''
    },
    totals: {
      products: products.length,
      units: products.reduce((sum, p) => sum + p.stock, 0),
      lowStock: products.filter((p) => inventoryStatus(p.stock) === 'low').length,
      outOfStock: products.filter((p) => inventoryStatus(p.stock) === 'out').length
    },
    products: rows
  }
}

export function inventoryExportFilename(
  filter: InventoryFilter,
  format: InventoryExportFormat,
  now = new Date()
): string {
  const parts = ['inventory']
  if (filter.status && filter.status !== 'all') parts.push(filter.status)
  if (filter.category && filter.category !== 'all') parts.push(filter.category)
  if (filter.search?.trim()) parts.push('search')
  parts.push(localDateStamp(now))
  return `${parts.map(safeFilenamePart).join('-')}.${format}`
}

export function downloadInventoryExport(
  products: Product[],
  filter: InventoryFilter,
  format: InventoryExportFormat,
  now = new Date()
): string {
  const filename = inventoryExportFilename(filter, format, now)
  if (format === 'json') {
    downloadJson(filename, inventoryExportPayload(products, filter, now))
  } else {
    downloadCsv(filename, inventoryExportRows(products))
  }
  return filename
}

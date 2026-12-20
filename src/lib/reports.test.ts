import { describe, expect, it } from 'vitest'
import type { OrderRecord, Product } from './api'
import { csvEscape, toCsv } from './exportUtils'
import {
  DEFAULT_INVENTORY_FILTER,
  filterInventory,
  inventoryCategories,
  inventoryExportFilename,
  inventoryExportPayload,
  inventoryExportRows,
  inventoryStatus,
  inventoryStatusLabel
} from './inventoryReport'
import {
  buildSalesReport,
  parseDateOnly,
  resolveSalesRange,
  salesReportFilename,
  salesReportJson,
  salesReportRows,
  startOfWeek,
  weekOptions
} from './salesReport'

function makeProduct(over: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    sku: 'FL-SHIRT-001',
    name: 'Oxford Shirt',
    slug: 'oxford-shirt',
    price: 1499,
    originalPrice: 2499,
    category: 'Shirts',
    image: '',
    images: [],
    color: 'White',
    stock: 10,
    sizes: ['S', 'M', 'L'],
    sizeStock: { L: 3, S: 4, M: 3 },
    flags: [],
    description: '',
    sold: 2,
    createdAt: '2026-12-01T10:00:00.000Z',
    ...over
  }
}

function makeOrder(over: Partial<OrderRecord> = {}): OrderRecord {
  return {
    id: 'ord-1',
    orderCode: 'FL-1001',
    customerName: 'Aarav',
    phone: '9876543210',
    email: 'aarav@example.com',
    city: 'Chennai',
    pinCode: '600001',
    paymentMethod: 'COD',
    paymentStatus: 'pending',
    subtotal: 1000,
    discount: 100,
    delivery: 60,
    total: 960,
    status: 'confirmed',
    createdAt: new Date(2026, 11, 5, 12, 0, 0).toISOString(),
    items: [
      { name: 'Oxford Shirt', size: 'M', qty: 2, price: 500 },
      { name: 'Cap', size: 'One Size', qty: 1, price: 0 }
    ],
    ...over
  }
}

describe('CSV export helpers', () => {
  it('escapes commas, quotes, newlines and padded values', () => {
    expect(csvEscape('plain')).toBe('plain')
    expect(csvEscape(42)).toBe('42')
    expect(csvEscape(null)).toBe('')
    expect(csvEscape(undefined)).toBe('')
    expect(csvEscape('a,b')).toBe('"a,b"')
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""')
    expect(csvEscape('line1\nline2')).toBe('"line1\nline2"')
    expect(csvEscape(' padded ')).toBe('" padded "')
  })

  it('prefixes UTF-8 BOM and CRLF rows by default, with opt-out', () => {
    const csv = toCsv([
      ['a', 'b,c'],
      [1, null]
    ])
    expect(csv).toBe('\uFEFFa,"b,c"\r\n1,\r\n')
    expect(toCsv([['a']], { bom: false })).toBe('a\r\n')
  })
})

describe('inventory criteria and exports', () => {
  const shirt = makeProduct()
  const jeans = makeProduct({
    id: 'p2',
    sku: 'FL-JEAN-002',
    name: 'Denim Jeans',
    slug: 'denim-jeans',
    price: 2199,
    originalPrice: undefined,
    category: 'Denim',
    color: 'Blue',
    stock: 3,
    sizes: ['30', '32'],
    sizeStock: { '32': 1, '30': 2 },
    sold: undefined,
    createdAt: undefined
  })
  const cap = makeProduct({
    id: 'p3',
    sku: 'FL-CAP-003',
    name: 'Logo Cap',
    slug: 'logo-cap',
    price: 499,
    category: 'Accessories',
    color: 'Black',
    stock: 0,
    sizes: ['One Size'],
    sizeStock: { 'One Size': 0 }
  })
  const products = [shirt, jeans, cap]

  it('classifies stock into out, low and healthy buckets', () => {
    expect(inventoryStatus(0)).toBe('out')
    expect(inventoryStatus(1)).toBe('low')
    expect(inventoryStatus(5)).toBe('low')
    expect(inventoryStatus(6)).toBe('healthy')
    expect(inventoryStatusLabel('out')).toBe('Out of Stock')
    expect(inventoryStatusLabel('low')).toBe('Low')
    expect(inventoryStatusLabel('healthy')).toBe('Healthy')
  })

  it('filters by stock status, category and search text', () => {
    expect(filterInventory(products)).toHaveLength(3)
    expect(filterInventory(products, { status: 'in' }).map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(filterInventory(products, { status: 'healthy' }).map((p) => p.id)).toEqual(['p1'])
    expect(filterInventory(products, { status: 'low' }).map((p) => p.id)).toEqual(['p2'])
    expect(filterInventory(products, { status: 'out' }).map((p) => p.id)).toEqual(['p3'])
    expect(filterInventory(products, { category: 'Denim' }).map((p) => p.id)).toEqual(['p2'])
    expect(filterInventory(products, { search: 'denim' }).map((p) => p.id)).toEqual(['p2'])
    expect(filterInventory(products, { search: 'fl-cap' }).map((p) => p.id)).toEqual(['p3'])
    expect(filterInventory(products, { search: '32' }).map((p) => p.id)).toEqual(['p2'])
    expect(filterInventory(products, { status: 'in', category: 'Shirts' }).map((p) => p.id)).toEqual([
      'p1'
    ])
    expect(filterInventory(products, { status: 'out', category: 'Shirts' })).toEqual([])
  })

  it('lists sorted categories with an Uncategorised fallback', () => {
    expect(inventoryCategories(products)).toEqual(['Accessories', 'Denim', 'Shirts'])
    expect(inventoryCategories([makeProduct({ category: '' })])).toEqual(['Uncategorised'])
  })

  it('builds export rows with ordered size stock and fallbacks', () => {
    const rows = inventoryExportRows(products)
    expect(rows[0]).toContain('SKU')
    expect(rows[0]).toContain('Stock status')
    expect(rows).toHaveLength(4)
    const shirtRow = rows[1]
    expect(shirtRow[0]).toBe('FL-SHIRT-001')
    expect(shirtRow[1]).toBe('Oxford Shirt')
    expect(shirtRow[2]).toBe('Shirts')
    expect(shirtRow[3]).toBe('White')
    expect(shirtRow[4]).toBe('S | M | L')
    expect(shirtRow[5]).toBe('S: 4 | M: 3 | L: 3')
    expect(shirtRow[6]).toBe(1499)
    expect(shirtRow[7]).toBe(2499)
    expect(shirtRow[8]).toBe(10)
    expect(shirtRow[9]).toBe('Healthy')
    expect(shirtRow[10]).toBe(2)
    expect(shirtRow[11]).toBe('2026-12-01T10:00:00.000Z')

    const jeansRow = rows[2]
    expect(jeansRow[5]).toBe('30: 2 | 32: 1')
    expect(jeansRow[7]).toBe('')
    expect(jeansRow[9]).toBe('Low')
    expect(jeansRow[10]).toBe(0)
    expect(jeansRow[11]).toBe('')

    expect(rows[3][9]).toBe('Out of Stock')
  })

  it('summarises the filtered export payload and criteria', () => {
    const now = new Date(2026, 11, 20, 9, 30)
    const payload = inventoryExportPayload(products, { status: 'all', category: 'all', search: ' ' }, now)
    expect(payload.generatedAt).toBe(now.toISOString())
    expect(payload.criteria).toEqual({ status: 'all', category: 'all', search: '' })
    expect(payload.totals).toEqual({
      products: 3,
      units: 13,
      lowStock: 1,
      outOfStock: 1
    })
    expect(payload.products[0]).toMatchObject({
      sku: 'FL-SHIRT-001',
      stock: 10,
      stockStatus: 'Healthy',
      unitsSold: 2
    })
    expect(payload.products[1].originalPrice).toBeNull()
  })

  it('names exports after the active criteria and date', () => {
    const now = new Date(2026, 11, 20, 9, 30)
    expect(inventoryExportFilename(DEFAULT_INVENTORY_FILTER, 'csv', now)).toBe(
      'inventory-2026-12-20.csv'
    )
    expect(
      inventoryExportFilename(
        { status: 'low', category: 'Denim Jeans', search: 'oxford shirt' },
        'json',
        now
      )
    ).toBe('inventory-low-denim-jeans-search-2026-12-20.json')
  })
})

describe('sales report date ranges', () => {
  it('parses valid calendar dates in local time and rejects impossible dates', () => {
    const parsed = parseDateOnly('2026-12-20')
    expect(parsed).not.toBeNull()
    expect(parsed?.getFullYear()).toBe(2026)
    expect(parsed?.getMonth()).toBe(11)
    expect(parsed?.getDate()).toBe(20)
    expect(parseDateOnly('2026-02-31')).toBeNull()
    expect(parseDateOnly('20-12-2026')).toBeNull()
    expect(parseDateOnly('')).toBeNull()
  })

  it('resolves weekly ranges Monday to Sunday and aligns any day to Monday', () => {
    const range = resolveSalesRange({ period: 'weekly', weekStart: '2026-12-16' })
    expect(range.startDate).toBe('2026-12-14')
    expect(range.endDate).toBe('2026-12-20')
    expect(range.from.getHours()).toBe(0)
    expect(range.to.getTime() - range.from.getTime()).toBe(7 * 24 * 60 * 60 * 1000)
    expect(range.label).toContain('Week of')
    expect(() => resolveSalesRange({ period: 'weekly', weekStart: 'nope' })).toThrow()

    const sunday = new Date(2026, 11, 20, 18, 0)
    expect(startOfWeek(sunday).getDate()).toBe(14)
    expect(startOfWeek(new Date(2026, 11, 14, 0, 0)).getDate()).toBe(14)

    const weeks = weekOptions(new Date(2026, 11, 20), 3)
    expect(weeks.map((w) => w.value)).toEqual(['2026-12-14', '2026-12-07', '2026-11-30'])
    expect(weeks[0].label.startsWith('This week')).toBe(true)
    expect(weeks[1].label.startsWith('Last week')).toBe(true)
    expect(weeks[2].label.startsWith('Week')).toBe(true)
  })

  it('resolves full calendar months including December rollover', () => {
    const december = resolveSalesRange({ period: 'monthly', month: '2026-12' })
    expect(december.startDate).toBe('2026-12-01')
    expect(december.endDate).toBe('2026-12-31')
    expect(december.from.getMonth()).toBe(11)
    expect(december.to.getFullYear()).toBe(2027)
    expect(december.to.getMonth()).toBe(0)
    expect(december.to.getDate()).toBe(1)
    expect(december.label).toContain('December 2026')
    expect(() => resolveSalesRange({ period: 'monthly', month: '2026-13' })).toThrow()
  })

  it('resolves custom ranges with an inclusive end date', () => {
    const custom = resolveSalesRange({
      period: 'custom',
      from: '2026-12-01',
      to: '2026-12-05'
    })
    expect(custom.startDate).toBe('2026-12-01')
    expect(custom.endDate).toBe('2026-12-05')
    expect(custom.to.getDate()).toBe(6)
    expect(custom.to.getHours()).toBe(0)
    expect(() =>
      resolveSalesRange({ period: 'custom', from: '2026-12-06', to: '2026-12-05' })
    ).toThrow()
    expect(() => resolveSalesRange({ period: 'custom', from: '2026-12-01' })).toThrow()
    expect(() =>
      resolveSalesRange({ period: 'custom', from: '2026-02-31', to: '2026-03-01' })
    ).toThrow()
  })
})

describe('sales report aggregation and export', () => {
  const range = resolveSalesRange({
    period: 'custom',
    from: '2026-12-01',
    to: '2026-12-10'
  })

  const confirmedStart = makeOrder({
    id: 'o1',
    orderCode: 'FL-1001',
    createdAt: new Date(2026, 11, 1, 0, 0, 0).toISOString(),
    subtotal: 1000,
    discount: 100,
    delivery: 60,
    total: 960,
    items: [
      { name: 'Oxford Shirt', size: 'M', qty: 2, price: 500 },
      { name: 'Cap', size: 'One Size', qty: 1, price: 0 }
    ]
  })
  const processingEnd = makeOrder({
    id: 'o2',
    orderCode: 'FL-1002',
    status: 'processing',
    createdAt: new Date(2026, 11, 10, 23, 59, 0).toISOString(),
    subtotal: 2000,
    discount: 0,
    delivery: 100,
    total: 2100,
    items: [{ name: 'Denim Jeans', size: '32', qty: 1, price: 2000 }]
  })
  const cancelled = makeOrder({
    id: 'o3',
    orderCode: 'FL-1003',
    status: 'cancelled',
    createdAt: new Date(2026, 11, 5, 9, 0, 0).toISOString(),
    subtotal: 500,
    discount: 0,
    delivery: 50,
    total: 550
  })
  const refunded = makeOrder({
    id: 'o4',
    orderCode: 'FL-1004',
    status: 'refunded',
    createdAt: new Date(2026, 11, 6, 9, 0, 0).toISOString(),
    subtotal: 300,
    discount: 0,
    delivery: 30,
    total: 330,
    items: []
  })
  const afterRange = makeOrder({
    id: 'o5',
    orderCode: 'FL-1005',
    createdAt: new Date(2026, 11, 11, 0, 0, 0).toISOString()
  })
  const beforeRange = makeOrder({
    id: 'o6',
    orderCode: 'FL-1006',
    createdAt: new Date(2026, 10, 30, 23, 59, 0).toISOString()
  })

  const report = buildSalesReport(
    [confirmedStart, processingEnd, cancelled, refunded, afterRange, beforeRange],
    range
  )

  it('includes boundary orders, excludes cancelled/refunded from totals, and sorts newest first', () => {
    expect(report.orders.map((o) => o.orderCode)).toEqual([
      'FL-1002',
      'FL-1004',
      'FL-1003',
      'FL-1001'
    ])
    expect(report.summary).toEqual({
      orderCount: 2,
      itemCount: 4,
      grossSales: 3000,
      totalDiscounts: 100,
      deliveryCollected: 160,
      netRevenue: 3060,
      averageOrderValue: 1530,
      cancelledCount: 2,
      cancelledValue: 880
    })
  })

  it('returns zeroed totals for an empty period', () => {
    const empty = buildSalesReport([], range)
    expect(empty.orders).toEqual([])
    expect(empty.summary).toEqual({
      orderCount: 0,
      itemCount: 0,
      grossSales: 0,
      totalDiscounts: 0,
      deliveryCollected: 0,
      netRevenue: 0,
      averageOrderValue: 0,
      cancelledCount: 0,
      cancelledValue: 0
    })
  })

  it('formats CSV rows with summary, header and inclusion flags', () => {
    const rows = salesReportRows(report, new Date(2026, 11, 20, 10, 0))
    expect(rows.some((r) => r[0] === 'Net revenue (INR)' && r[1] === 3060)).toBe(true)
    expect(rows.some((r) => r[0] === 'Gross sales (INR)' && r[1] === 3000)).toBe(true)
    const headerIndex = rows.findIndex((r) => r[0] === 'Order Code')
    expect(headerIndex).toBeGreaterThan(0)
    const header = rows[headerIndex]
    expect(header).toContain('Items')
    expect(header[header.length - 1]).toBe('Included in totals')

    const dataRows = rows.slice(headerIndex + 1)
    const byCode = new Map(dataRows.map((r) => [String(r[0]), r]))
    const confirmedRow = byCode.get('FL-1001')
    expect(confirmedRow).toBeDefined()
    expect(confirmedRow?.[11]).toBe('2 × Oxford Shirt (M); 1 × Cap (One Size)')
    expect(confirmedRow?.[12]).toBe(1000)
    expect(confirmedRow?.[13]).toBe(100)
    expect(confirmedRow?.[14]).toBe(60)
    expect(confirmedRow?.[15]).toBe(960)
    expect(confirmedRow?.[16]).toBe('Yes')
    expect(byCode.get('FL-1003')?.[16]).toBe('No')
    expect(byCode.get('FL-1004')?.[16]).toBe('No')
  })

  it('serialises JSON exports and filenames from the resolved period', () => {
    const now = new Date(2026, 11, 20, 10, 0)
    const parsed = JSON.parse(salesReportJson(report, now)) as {
      generatedAt: string
      period: { type: string; from: string; to: string }
      summary: { netRevenue: number }
      orders: unknown[]
    }
    expect(parsed.generatedAt).toBe(now.toISOString())
    expect(parsed.period.type).toBe('custom')
    expect(parsed.period.from).toBe('2026-12-01')
    expect(parsed.period.to).toBe('2026-12-10')
    expect(parsed.summary.netRevenue).toBe(3060)
    expect(parsed.orders).toHaveLength(4)

    expect(salesReportFilename(report.range)).toBe(
      'sales-report-custom-2026-12-01_to_2026-12-10.csv'
    )
    expect(salesReportFilename(report.range, 'json')).toBe(
      'sales-report-custom-2026-12-01_to_2026-12-10.json'
    )
  })
})

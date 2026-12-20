/**
 * Sales report date windows, aggregation and export formatting.
 *
 * All date windows are computed in the admin's local timezone (so "December"
 * means local 1 Dec 00:00 → 1 Jan 00:00) and sent to the API as ISO instants.
 * Cancelled and refunded orders are listed for reference but excluded from
 * the report totals.
 */
import type { OrderRecord } from './api'
import {
  downloadCsv,
  downloadJson,
  safeFilenamePart,
  type CsvCell
} from './exportUtils'

export type SalesPeriod = 'weekly' | 'monthly' | 'custom'
export type SalesExportFormat = 'csv' | 'json'

export interface SalesRangeInput {
  period: SalesPeriod
  /** YYYY-MM-DD (Monday of the week; any day is aligned to its Monday). */
  weekStart?: string
  /** YYYY-MM of the month. */
  month?: string
  /** YYYY-MM-DD inclusive start for custom range. */
  from?: string
  /** YYYY-MM-DD inclusive end for custom range. */
  to?: string
}

export interface SalesRange {
  period: SalesPeriod
  /** Inclusive start instant. */
  from: Date
  /** Exclusive end instant. */
  to: Date
  /** Local calendar dates (inclusive) for labels and filenames. */
  startDate: string
  endDate: string
  label: string
  key: string
}

export interface SalesSummary {
  /** Valid (non-cancelled / non-refunded) orders included in totals. */
  orderCount: number
  itemCount: number
  grossSales: number
  totalDiscounts: number
  deliveryCollected: number
  netRevenue: number
  averageOrderValue: number
  cancelledCount: number
  cancelledValue: number
}

export interface SalesReport {
  range: SalesRange
  summary: SalesSummary
  /** Every order in the window (newest first), including cancelled/refunded. */
  orders: OrderRecord[]
}

const CANCELLED_STATUSES = new Set(['cancelled', 'refunded'])

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** Parses YYYY-MM-DD as a local calendar date (rejects 31 Feb etc.). */
export function parseDateOnly(value?: string | null): Date | null {
  const raw = (value ?? '').trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day, 0, 0, 0, 0)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return date
}

export function formatDateOnly(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 0, 0, 0, 0)
}

/** Monday 00:00 of the week containing `date`. */
export function startOfWeek(date: Date): Date {
  const offset = (date.getDay() + 6) % 7
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - offset, 0, 0, 0, 0)
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** YYYY-MM-DD value for the current week's Monday (for <input type="week"> style pickers). */
export function currentWeekValue(now = new Date()): string {
  return formatDateOnly(startOfWeek(now))
}

export function currentMonthValue(now = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`
}

export function defaultCustomRange(now = new Date()): { from: string; to: string } {
  return {
    from: formatDateOnly(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: formatDateOnly(now)
  }
}

/** Recent weeks for the Weekly report picker (newest first). */
export function weekOptions(
  now = new Date(),
  count = 12
): Array<{ value: string; label: string }> {
  const currentStart = startOfWeek(now)
  return Array.from({ length: Math.max(1, count) }, (_, i) => {
    const start = addDays(currentStart, -7 * i)
    const end = addDays(start, 6)
    const rangeText = `${formatShortDate(start)} – ${formatShortDate(end)}`
    const prefix = i === 0 ? 'This week' : i === 1 ? 'Last week' : 'Week'
    return { value: formatDateOnly(start), label: `${prefix} · ${rangeText}` }
  })
}

export function resolveSalesRange(input: SalesRangeInput, now = new Date()): SalesRange {
  if (input.period === 'weekly') {
    const selected = input.weekStart ? parseDateOnly(input.weekStart) : null
    if (input.weekStart && !selected) throw new Error('Choose a valid week for the sales report')
    const start = startOfWeek(selected ?? now)
    const endExclusive = addDays(start, 7)
    const endInclusive = addDays(start, 6)
    return {
      period: 'weekly',
      from: start,
      to: endExclusive,
      startDate: formatDateOnly(start),
      endDate: formatDateOnly(endInclusive),
      label: `Week of ${formatShortDate(start)} – ${formatShortDate(endInclusive)}`,
      key: `${start.toISOString()}|${endExclusive.toISOString()}`
    }
  }

  if (input.period === 'monthly') {
    let year = now.getFullYear()
    let monthIndex = now.getMonth()
    if (input.month) {
      const match = /^(\d{4})-(\d{2})$/.exec(input.month.trim())
      if (!match) throw new Error('Choose a valid month for the sales report')
      year = Number(match[1])
      monthIndex = Number(match[2]) - 1
      if (monthIndex < 0 || monthIndex > 11) {
        throw new Error('Choose a valid month for the sales report')
      }
    }
    const start = new Date(year, monthIndex, 1, 0, 0, 0, 0)
    const endExclusive = new Date(year, monthIndex + 1, 1, 0, 0, 0, 0)
    const endInclusive = addDays(endExclusive, -1)
    return {
      period: 'monthly',
      from: start,
      to: endExclusive,
      startDate: formatDateOnly(start),
      endDate: formatDateOnly(endInclusive),
      label: start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      key: `${start.toISOString()}|${endExclusive.toISOString()}`
    }
  }

  const from = parseDateOnly(input.from)
  const toInclusive = parseDateOnly(input.to)
  if (!from || !toInclusive) throw new Error('Choose both a start date and an end date')
  if (from.getTime() > toInclusive.getTime()) {
    throw new Error('Start date must be on or before the end date')
  }
  const to = addDays(toInclusive, 1)
  return {
    period: 'custom',
    from,
    to,
    startDate: formatDateOnly(from),
    endDate: formatDateOnly(toInclusive),
    label: `${formatShortDate(from)} – ${formatShortDate(toInclusive)}`,
    key: `${from.toISOString()}|${to.toISOString()}`
  }
}

function money(value: number): number {
  return Math.round(value * 100) / 100
}

function num(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function buildSalesReport(orders: OrderRecord[], range: SalesRange): SalesReport {
  const fromMs = range.from.getTime()
  const toMs = range.to.getTime()
  const inRange = orders
    .filter((order) => {
      const created = new Date(order.createdAt).getTime()
      return Number.isFinite(created) && created >= fromMs && created < toMs
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  let orderCount = 0
  let itemCount = 0
  let grossSales = 0
  let totalDiscounts = 0
  let deliveryCollected = 0
  let netRevenue = 0
  let cancelledCount = 0
  let cancelledValue = 0

  for (const order of inRange) {
    if (CANCELLED_STATUSES.has(String(order.status || '').toLowerCase())) {
      cancelledCount += 1
      cancelledValue += num(order.total)
      continue
    }
    orderCount += 1
    grossSales += num(order.subtotal)
    totalDiscounts += num(order.discount)
    deliveryCollected += num(order.delivery)
    netRevenue += num(order.total)
    itemCount += (order.items ?? []).reduce((sum, item) => sum + num(item.qty), 0)
  }

  return {
    range,
    summary: {
      orderCount,
      itemCount,
      grossSales: money(grossSales),
      totalDiscounts: money(totalDiscounts),
      deliveryCollected: money(deliveryCollected),
      netRevenue: money(netRevenue),
      averageOrderValue: orderCount > 0 ? money(netRevenue / orderCount) : 0,
      cancelledCount,
      cancelledValue: money(cancelledValue)
    },
    orders: inRange
  }
}

function formatLocalDateTime(value?: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return `${formatDateOnly(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function orderItemsText(order: OrderRecord): string {
  return (order.items ?? [])
    .map((item) => {
      const variant = item.size ? ` (${item.size})` : ''
      return `${num(item.qty)} × ${item.name}${variant}`
    })
    .join('; ')
}

export function salesReportRows(report: SalesReport, now = new Date()): CsvCell[][] {
  const { range, summary, orders } = report
  const summaryRows: CsvCell[][] = [
    ['Sales Report', range.label],
    ['Period', `${range.startDate} to ${range.endDate}`],
    ['Period type', range.period],
    ['Generated at', now.toISOString()],
    ['Orders included (excl. cancelled/refunded)', summary.orderCount],
    ['Units sold', summary.itemCount],
    ['Gross sales (INR)', summary.grossSales],
    ['Discounts (INR)', summary.totalDiscounts],
    ['Delivery collected (INR)', summary.deliveryCollected],
    ['Net revenue (INR)', summary.netRevenue],
    ['Average order value (INR)', summary.averageOrderValue],
    ['Cancelled / refunded orders excluded', summary.cancelledCount],
    ['Cancelled / refunded value excluded (INR)', summary.cancelledValue],
    ['Note', 'Cancelled/refunded orders are listed for reference and excluded from totals.'],
    []
  ]
  const header: CsvCell[] = [
    'Order Code',
    'Date',
    'Status',
    'Customer',
    'Phone',
    'Email',
    'City',
    'PIN Code',
    'Payment Method',
    'Payment Status',
    'Coupon',
    'Items',
    'Subtotal (INR)',
    'Discount (INR)',
    'Delivery (INR)',
    'Total (INR)',
    'Included in totals'
  ]
  const orderRows = orders.map<CsvCell[]>((order) => [
    order.orderCode || order.id,
    formatLocalDateTime(order.createdAt),
    order.status,
    order.customerName,
    order.phone,
    order.email ?? '',
    order.city ?? '',
    order.pinCode ?? '',
    order.paymentMethod,
    order.paymentStatus ?? '',
    order.coupon ?? '',
    orderItemsText(order),
    money(num(order.subtotal)),
    money(num(order.discount)),
    money(num(order.delivery)),
    money(num(order.total)),
    CANCELLED_STATUSES.has(String(order.status || '').toLowerCase()) ? 'No' : 'Yes'
  ])
  return [...summaryRows, header, ...orderRows]
}

export function salesReportJson(report: SalesReport, now = new Date()): string {
  return JSON.stringify(
    {
      generatedAt: now.toISOString(),
      period: {
        type: report.range.period,
        label: report.range.label,
        from: report.range.startDate,
        to: report.range.endDate,
        fromIso: report.range.from.toISOString(),
        toExclusiveIso: report.range.to.toISOString()
      },
      summary: report.summary,
      orders: report.orders
    },
    null,
    2
  )
}

export function salesReportFilename(range: SalesRange, format: SalesExportFormat = 'csv'): string {
  return `sales-report-${range.period}-${safeFilenamePart(range.startDate)}_to_${safeFilenamePart(range.endDate)}.${format}`
}

export function downloadSalesReport(
  report: SalesReport,
  format: SalesExportFormat,
  now = new Date()
): string {
  const filename = salesReportFilename(report.range, format)
  if (format === 'json') {
    downloadJson(filename, JSON.parse(salesReportJson(report, now)))
  } else {
    downloadCsv(filename, salesReportRows(report, now))
  }
  return filename
}

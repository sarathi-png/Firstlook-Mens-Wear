import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import { z } from 'zod'
import {
  sendJson,
  validateBody,
  OrderSchema,
  handleCorsPreflight,
  rateLimit,
  idempotent,
  setIdempotent,
  getBearerToken,
  isProduction,
  verifyToken,
  requireAdmin,
  type ApiRequest
} from './_utils.js'
import { clientIp } from './_utils.js'

import type { PoolClient } from 'pg'
import { pool, query, getClient } from './_db.js'
import {
  calculateDeliveryFee,
  DEFAULT_DELIVERY_SETTINGS,
  ensureCouponColumns,
  meetsCouponCriteria,
  normalizeDeliverySettings,
  normalizeRuleOptions,
  type DeliverySettings
} from './_storeRules.js'
import {
  attemptNotificationDelivery,
  buildOrderStatusNotification,
  ensureNotificationsSchema,
  mapNotificationRow,
  memoryNotifications,
  type NotificationDelivery,
  type NotificationRecord,
  type OrderUpdateTarget
} from './_notify.js'

const neonConfigured = () => Boolean(pool)

function parseOrderDateParam(raw: string | null): { value: Date | null; invalid: boolean } {
  if (!raw) return { value: null, invalid: false }
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return { value: null, invalid: true }
  return { value: parsed, invalid: false }
}

/* In-memory fallback store (used only when Neon is not configured / local dev). */
type OrderItemDto = {
  productId: string | null
  name: string
  sku: string | null
  size: string
  qty: number
  price: number
}

type OrderDto = {
  id: string
  orderCode: string
  customerName: string
  phone: string
  email: string | null
  address: string
  city: string
  pinCode: string
  paymentMethod: string
  paymentStatus: string
  subtotal: number
  discount: number
  delivery: number
  total: number
  coupon?: string
  status: string
  createdAt: string
  packedAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
  cancelledAt: string | null
  trackingCarrier: string | null
  trackingNumber: string | null
  items: OrderItemDto[]
}

const orders: OrderDto[] = []

/**
 * Reads the order row as JSON plus its items. Using to_jsonb keeps GET/track
 * working even before the optional fulfilment columns have been added.
 */
const ORDER_SELECT_SQL = `
  SELECT to_jsonb(o) AS data,
         COALESCE((
           SELECT json_agg(
             json_build_object(
               'productId', oi.product_id,
               'name', oi.product_name,
               'sku', oi.sku,
               'size', oi.size,
               'qty', oi.qty,
               'price', oi.unit_price
             ) ORDER BY oi.created_at, oi.id
           )
           FROM public.order_items oi
           WHERE oi.order_id = o.id
         ), '[]'::json) AS items
  FROM public.orders o
`

function toIso(value: unknown): string {
  const d = value ? new Date(String(value)) : null
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : new Date().toISOString()
}

function toIsoOrNull(value: unknown): string | null {
  if (value == null || value === '') return null
  const d = new Date(String(value))
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function textOrNull(value: unknown): string | null {
  if (value == null) return null
  const text = String(value).trim()
  return text || null
}

function mapOrderItems(raw: unknown): OrderItemDto[] {
  if (!Array.isArray(raw)) return []
  return (raw as Array<Record<string, unknown>>).map((item) => ({
    productId: item.productId != null ? String(item.productId) : null,
    name: String(item.name ?? ''),
    sku: item.sku != null ? String(item.sku) : null,
    size: item.size != null ? String(item.size) : '',
    qty: Number(item.qty ?? 0),
    price: Number(item.price ?? 0)
  }))
}

function mapOrderDto(data: Record<string, unknown>, items: unknown): OrderDto {
  const orderCode = String(data.order_code ?? data.id ?? '')
  return {
    id: orderCode,
    orderCode,
    customerName: String(data.customer_name ?? ''),
    phone: String(data.phone ?? ''),
    email: textOrNull(data.email),
    address: String(data.address ?? ''),
    city: String(data.city ?? ''),
    pinCode: String(data.pin_code ?? ''),
    paymentMethod: String(data.payment_method ?? 'COD'),
    paymentStatus: String(data.payment_status ?? 'pending'),
    subtotal: Number(data.subtotal ?? 0),
    discount: Number(data.discount ?? 0),
    delivery: Number(data.delivery ?? 0),
    total: Number(data.total ?? 0),
    coupon: textOrNull(data.coupon_code) ?? undefined,
    status: String(data.status ?? 'confirmed'),
    createdAt: toIso(data.created_at),
    packedAt: toIsoOrNull(data.packed_at),
    shippedAt: toIsoOrNull(data.shipped_at),
    deliveredAt: toIsoOrNull(data.delivered_at),
    cancelledAt: toIsoOrNull(data.cancelled_at),
    trackingCarrier: textOrNull(data.tracking_carrier),
    trackingNumber: textOrNull(data.tracking_number),
    items: mapOrderItems(items)
  }
}

function mapTrackedOrder(data: Record<string, unknown>, items: unknown): Record<string, unknown> {
  const orderCode = String(data.order_code ?? '')
  return {
    id: orderCode,
    orderCode,
    status: String(data.status ?? 'confirmed'),
    createdAt: toIso(data.created_at),
    packedAt: toIsoOrNull(data.packed_at),
    shippedAt: toIsoOrNull(data.shipped_at),
    deliveredAt: toIsoOrNull(data.delivered_at),
    cancelledAt: toIsoOrNull(data.cancelled_at),
    paymentMethod: String(data.payment_method ?? 'COD'),
    subtotal: Number(data.subtotal ?? 0),
    discount: Number(data.discount ?? 0),
    delivery: Number(data.delivery ?? 0),
    total: Number(data.total ?? 0),
    city: textOrNull(data.city),
    trackingCarrier: textOrNull(data.tracking_carrier),
    trackingNumber: textOrNull(data.tracking_number),
    items: mapOrderItems(items)
  }
}

/* ---------------------------------------------------------------- Status workflow */

const ORDER_UPDATE_TARGETS = ['packed', 'shipped', 'delivered', 'cancelled', 'refunded'] as const
type OrderUpdateInput = {
  orderCode: string
  status: OrderUpdateTarget
  trackingCarrier?: string
  trackingNumber?: string
}

const OrderStatusUpdateSchema = z.object({
  orderCode: z.string().trim().min(3).max(40),
  status: z.enum(ORDER_UPDATE_TARGETS),
  trackingCarrier: z.string().trim().max(80).optional(),
  trackingNumber: z.string().trim().max(120).optional()
})

const STATUS_LABELS: Record<string, string> = {
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded'
}

/** Legacy `processing` rows are treated as Packed for display, but we also allow
 * admins to "upgrade" a processing order to packed status so the timestamp is set
 * and the UI shows the consistent Packed state. */
function normalizeStoredStatus(raw: string): string {
  const status = (raw || '').trim().toLowerCase()
  return status === 'processing' ? 'packed' : status
}

/** When an order is stuck in legacy 'processing' status, allow 'packed' as a no-op
 * transition that just sets packed_at = created_at to bring it in line with the new schema. */
function isLegacyProcessing(rawStatus: string): boolean {
  return (rawStatus || '').trim().toLowerCase() === 'processing'
}

function statusLabel(status: string): string {
  return STATUS_LABELS[status] || status
}

const ORDER_TRANSITIONS: Record<string, string[]> = {
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: []
}

function transitionError(current: string, target: string): string | null {
  if (current === target) return `Order is already marked as ${statusLabel(target)}.`
  const allowed = ORDER_TRANSITIONS[current] || []
  if (!allowed.includes(target)) {
    if (current === 'cancelled' || current === 'refunded') {
      return `This order is ${statusLabel(current).toLowerCase()} and can no longer be updated.`
    }
    return `An order that is ${statusLabel(current).toLowerCase()} cannot be marked as ${statusLabel(target).toLowerCase()}.`
  }
  return null
}

/** Override for legacy orders: processing → packed is allowed as a cleanup transition. */
function canTransitionUnchecked(rawStatus: string, target: string): boolean {
  return rawStatus.trim().toLowerCase() === 'processing' && target === 'packed'
}

/** UUID for order lookup when order_code is not available (legacy orders).
 *  Matches RFC 4122 UUIDs (version 1, 3, 4, 5). */
const ORDER_ID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/

/** Legacy orders might have UUIDs starting with any hex digit (not just version 1-5).
 *  This looser pattern matches any 8-4-4-4-12 hex format. */
const UUID_LOOSE_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

/** Normalises the order code to the canonical `#FL-YYYY-NNNNNN` format.
 *  Also accepts raw order IDs (UUIDs) for legacy order lookup.
 *  Returns null if the input doesn't match any known format.
 */
function normalizeOrderCode(raw: string): string | null {
  /* First, try to match as UUID (case-insensitive, before upper-casing) */
  const trimmed = (raw || '').trim()
  if (trimmed) {
    if (ORDER_ID_RE.test(trimmed) || UUID_LOOSE_RE.test(trimmed)) return trimmed
  }
  /* Then check for new-style order codes */
  let code = trimmed.toUpperCase().replace(/\s+/g, '')
  if (!code) return null
  if (!code.startsWith('#')) code = `#${code}`
  /* New-style order codes: #FL-YYYY-NNNNNN */
  if (/^#FL-\d{4}-\d{6}$/.test(code)) return code
  return null
}

let orderTrackingSchemaReady: Promise<void> | null = null

/** Adds fulfilment columns and allows `packed` on databases created before it. */
function ensureOrderTrackingSchema(): Promise<void> {
  if (!orderTrackingSchemaReady) {
    orderTrackingSchemaReady = (async () => {
      await query(
        `ALTER TABLE public.orders
           ADD COLUMN IF NOT EXISTS packed_at timestamptz,
           ADD COLUMN IF NOT EXISTS shipped_at timestamptz,
           ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
           ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
           ADD COLUMN IF NOT EXISTS tracking_carrier text,
           ADD COLUMN IF NOT EXISTS tracking_number text`
      )
      try {
        await query(
          `DO $$
           BEGIN
             IF to_regclass('public.orders') IS NOT NULL AND NOT EXISTS (
               SELECT 1 FROM pg_constraint
               WHERE conrelid = 'public.orders'::regclass
                 AND conname = 'orders_status_check'
                 AND pg_get_constraintdef(oid) LIKE '%packed%'
             ) THEN
               ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
               ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
                 CHECK (status IN ('confirmed','processing','packed','shipped','delivered','cancelled','refunded'));
             END IF;
           END $$;`
        )
      } catch (err) {
        /* Two cold starts may race to add the constraint; one winning is enough. */
        if ((err as { code?: string }).code !== '42710') throw err
      }
    })().catch((err) => {
      orderTrackingSchemaReady = null
      throw err
    })
  }
  return orderTrackingSchemaReady
}

export default async function handler(
  req: ApiRequest,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = clientIp(req)
  const { allowed, remaining, resetAt } = rateLimit(ip, { limit: 60, windowMs: 60_000 })
  res.setHeader('X-RateLimit-Limit', '60')
  res.setHeader('X-RateLimit-Remaining', String(remaining))
  res.setHeader('X-RateLimit-Reset', String(resetAt))
  if (!allowed) {
    sendJson(res, 429, { error: 'Too many requests. Try again later.' })
    return
  }

  const url = new URL(req.url || '/', 'http://localhost')

  if (req.method === 'GET' && url.searchParams.get('resource') === 'track') {
    await handleTrackOrder(req, res, url, ip)
    return
  }

  if (req.method === 'GET') {
    const token = getBearerToken(req)
    const decoded = token ? verifyToken(token) : null
    if (!decoded) {
      sendJson(res, 401, { error: 'Authentication required' })
      return
    }
    const isAdmin = decoded.role === 'admin'
    const email = String(decoded.email || '').toLowerCase()
    const rawLimit =
      parseInt(url.searchParams.get('limit') || req.headers['x-limit']?.toString() || '50', 10) || 50
    /* Admins can pull larger date-bounded sets for the sales report export. */
    const limit = Math.min(Math.max(1, rawLimit), isAdmin ? 5000 : 100)
    const fromParam = parseOrderDateParam(url.searchParams.get('from'))
    const toParam = parseOrderDateParam(url.searchParams.get('to'))
    if (fromParam.invalid || toParam.invalid) {
      sendJson(res, 400, { error: 'Invalid date filter. Use an ISO date/time value.' })
      return
    }
    if (fromParam.value && toParam.value && fromParam.value.getTime() >= toParam.value.getTime()) {
      sendJson(res, 400, { error: '"from" must be earlier than "to"' })
      return
    }
    const qRaw = isAdmin ? (url.searchParams.get('q') || '').trim().slice(0, 100) : ''
    const qLower = qRaw.toLowerCase()
    const qDigits = qRaw.replace(/\D/g, '')

    if (neonConfigured()) {
      try {
        const conditions: string[] = []
        const params: unknown[] = []
        if (!isAdmin) {
          params.push(email)
          conditions.push(`lower(o.email) = $${params.length}`)
        } else if (qRaw) {
          params.push(qLower)
          const qParam = `$${params.length}`
          params.push(qDigits)
          const digitsParam = `$${params.length}`
          conditions.push(
            `(strpos(lower(o.order_code), ${qParam}) > 0
              OR strpos(lower(o.customer_name), ${qParam}) > 0
              OR strpos(lower(COALESCE(o.email, '')), ${qParam}) > 0
              OR (${digitsParam} <> '' AND strpos(regexp_replace(COALESCE(o.phone, ''), '\\D', '', 'g'), ${digitsParam}) > 0))`
          )
        }
        if (fromParam.value) {
          params.push(fromParam.value.toISOString())
          conditions.push(`o.created_at >= $${params.length}`)
        }
        if (toParam.value) {
          params.push(toParam.value.toISOString())
          conditions.push(`o.created_at < $${params.length}`)
        }
        params.push(limit)
        const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
        const dbRes = await query(
          `${ORDER_SELECT_SQL}
           ${whereSql}
           ORDER BY o.created_at DESC LIMIT $${params.length}`,
          params
        )
        const orderList = (dbRes.rows as Array<{ data: Record<string, unknown>; items: unknown }>).map(
          (row) => mapOrderDto(row.data || {}, row.items)
        )
        sendJson(res, 200, { orders: orderList, storage: 'neon' })
        return
      } catch (err) {
        console.error('[api/orders] GET failed, falling back to memory:', err)
      }
    }

    const fromMs = fromParam.value ? fromParam.value.getTime() : null
    const toMs = toParam.value ? toParam.value.getTime() : null
    const memoryOrders = orders
      .filter((o) => {
        if (!isAdmin && (o.email || '').toLowerCase() !== email) return false
        if (isAdmin && qRaw) {
          const hay = `${o.orderCode} ${o.customerName} ${o.email || ''}`.toLowerCase()
          const phoneDigits = (o.phone || '').replace(/\D/g, '')
          const matchesText = hay.includes(qLower)
          const matchesPhone = Boolean(qDigits) && phoneDigits.includes(qDigits)
          if (!matchesText && !matchesPhone) return false
        }
        const created = new Date(o.createdAt).getTime()
        if (fromMs != null && !(created >= fromMs)) return false
        if (toMs != null && !(created < toMs)) return false
        return true
      })
      .slice(0, limit)
      .map((o) => ({ ...o, items: o.items.map((item) => ({ ...item })) }))
    sendJson(res, 200, { orders: memoryOrders, storage: 'memory' })
    return
  }

  if (req.method === 'PATCH') {
    const auth = requireAdmin(req)
    if (!auth.ok) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }
    if (isProduction() && !neonConfigured()) {
      sendJson(res, 503, { error: 'Orders are temporarily unavailable' })
      return
    }
    const validation = await validateBody(req, OrderStatusUpdateSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const body = validation.data as OrderUpdateInput
    const orderCode = normalizeOrderCode(body.orderCode)
    if (!orderCode) {
      sendJson(res, 400, { error: 'Enter a valid order code (e.g. #FL-2026-227521).' })
      return
    }
    const carrier = (body.trackingCarrier || '').trim()
    const tracking = (body.trackingNumber || '').trim()
    try {
      const result = neonConfigured()
        ? await updateOrderStatusNeon(orderCode, body.status, carrier, tracking)
        : await updateOrderStatusMemory(orderCode, body.status, carrier, tracking)
      sendJson(res, 200, result)
    } catch (err) {
      if (err instanceof OrderError) {
        sendJson(res, err.status, { error: err.message })
      } else {
        console.error('[api/orders] PATCH failed:', err)
        sendJson(res, 502, { error: 'Could not update the order. Please try again.' })
      }
    }
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  if (isProduction() && !neonConfigured()) {
    console.error('[api/orders] DATABASE_URL is not configured in production')
    sendJson(res, 503, { error: 'Orders are temporarily unavailable' })
    return
  }

  const idempotencyKey = req.headers['idempotency-key']?.toString().slice(0, 100) || undefined

  try {
    const validation = await validateBody(req, OrderSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const body = validation.data

    if (neonConfigured()) {
      try {
        const result = await placeOrderNeon(body, idempotencyKey)
        sendJson(res, 201, result)
      } catch (err) {
        if (err instanceof OrderError) {
          sendJson(res, err.status, { error: err.message })
        } else {
          console.error('[api/orders] POST failed:', err)
          sendJson(res, 502, { error: 'Could not place order. Please try again.' })
        }
      }
      return
    }

    /* ---- Local-dev memory fallback (never reached in production) ---- */
    if (idempotencyKey) {
      const hit = idempotent(idempotencyKey)
      if (hit.hit && hit.response) {
        res.statusCode = hit.response.status
        res.setHeader('Content-Type', 'application/json')
        res.end(hit.response.body)
        return
      }
    }
    const subtotal = body.items.reduce((sum, item) => sum + item.price * item.qty, 0)
    const code = (body.coupon || '').trim().toUpperCase()
    const discount = code === 'FIRST10' ? Math.round(subtotal * 0.1) : 0
    const delivery = calculateDeliveryFee({
      items: body.items,
      district: body.district,
      city: body.city,
      pinCode: body.pinCode,
      settings: await loadDeliverySettings()
    }).fee
    const total = Math.max(0, subtotal - discount + delivery)
    const orderCode = newOrderCode()
    const createdAt = new Date().toISOString()
    orders.unshift({
      id: orderCode,
      orderCode,
      customerName: body.customerName.trim(),
      phone: body.phone.trim(),
      email: body.email ? String(body.email) : null,
      address: `${body.address.trim()}, ${body.city.trim()} ${body.pinCode.trim()}`,
      city: body.city.trim(),
      pinCode: body.pinCode.trim(),
      paymentMethod: body.paymentMethod,
      paymentStatus: 'pending',
      subtotal,
      discount,
      delivery,
      total,
      coupon: code || undefined,
      status: 'confirmed',
      createdAt,
      packedAt: null,
      shippedAt: null,
      deliveredAt: null,
      cancelledAt: null,
      trackingCarrier: null,
      trackingNumber: null,
      items: body.items.map((item) => ({
        productId: item.productId || null,
        name: item.name,
        sku: null,
        size: item.size,
        qty: item.qty,
        price: item.price
      }))
    })
    const response = {
      order: {
        id: orderCode,
        status: 'confirmed',
        createdAt,
        paymentMethod: body.paymentMethod,
        total
      },
      storage: 'memory'
    }
    if (idempotencyKey) setIdempotent(idempotencyKey, 201, JSON.stringify(response))
    sendJson(res, 201, response)
  } catch {
    sendJson(res, 400, { error: 'Invalid order payload' })
  }
}

/* ===================================================================== */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const LOYALTY_CODE_RE = /^FLT(5|10)([WM])-(\d{6}|\d{4})-([A-F0-9]{6})$/

/** Admin delivery settings live in site_settings under 'store_delivery'. */
async function loadDeliverySettings(): Promise<DeliverySettings> {
  if (!pool) return DEFAULT_DELIVERY_SETTINGS
  try {
    const res = await query(
      'SELECT value FROM public.site_settings WHERE key = $1 LIMIT 1',
      ['store_delivery']
    )
    return normalizeDeliverySettings(res.rows[0]?.value)
  } catch {
    return DEFAULT_DELIVERY_SETTINGS
  }
}

async function selectCouponForUpdate(
  client: PoolClient,
  code: string
): Promise<Record<string, unknown> | undefined> {
  try {
    const c = await client.query(
      `SELECT id, discount_type, discount_value, min_order, max_discount, max_uses, used_count,
              expires_at, is_active, COALESCE(eligibility, 'general') AS eligibility,
              COALESCE(min_items, 0) AS min_items,
              COALESCE(rule_options, '{}'::text[]) AS rule_options
       FROM public.coupons WHERE code = $1 FOR UPDATE`,
      [code]
    )
    return c.rows[0] as Record<string, unknown> | undefined
  } catch (err) {
    if ((err as { code?: string }).code !== '42703') throw err
    const c = await client.query(
      `SELECT id, discount_type, discount_value, min_order, max_discount, max_uses, used_count, expires_at, is_active
       FROM public.coupons WHERE code = $1 FOR UPDATE`,
      [code]
    )
    return c.rows[0] as Record<string, unknown> | undefined
  }
}

/**
 * Personal reward coupons (issued by /api/loyalty) embed the period bucket and
 * an owner hash of the customer's email or phone. Only the linked customer may
 * redeem them, even if the code is shared.
 */
function loyaltyCodeMatches(code: string, email?: string | null, phone?: string | null): boolean {
  const m = LOYALTY_CODE_RE.exec(code)
  if (!m) return false
  const prefix = `FLT${m[1]}${m[2]}`
  const bucket = m[3]
  const suffix = m[4]
  const owners = new Set<string>()
  const em = (email || '').trim().toLowerCase()
  if (em) owners.add(em)
  const ph = (phone || '').replace(/\D/g, '').slice(-10)
  if (ph) owners.add(ph)
  for (const owner of owners) {
    const hash = crypto
      .createHash('sha256')
      .update(`fl-loyalty-v1:${prefix}:${bucket}:${owner}`)
      .digest('hex')
      .slice(0, 6)
      .toUpperCase()
    if (hash === suffix) return true
  }
  return false
}

class OrderError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

function newOrderCode(): string {
  return `#FL-${new Date().getFullYear()}-${crypto.randomInt(100000, 1000000)}`
}

type OrderBody = import('zod').input<typeof OrderSchema>

type OrderResponse = {
  order: { id: string; status: string; createdAt: string; paymentMethod: string; total: number }
  storage: 'neon'
}

/**
 * Places an order in ONE transaction. Prices, names and SKUs come from the
 * database (client-sent prices are ignored), stock is locked and decremented,
 * the coupon is validated against the coupons table, and the idempotency key is
 * enforced by a unique index so retries / double-clicks never create duplicates.
 */
async function placeOrderNeon(body: OrderBody, idempotencyKey?: string): Promise<OrderResponse> {
  const existing = idempotencyKey ? await findByIdempotencyKey(idempotencyKey) : null
  if (existing) return existing

  const couponCode = (body.coupon || '').trim().toUpperCase()
  if (couponCode) {
    await ensureCouponColumns().catch(() => undefined)
  }
  const deliverySettings = await loadDeliverySettings()

  const client = await getClient()
  try {
    await client.query('BEGIN')

    /* ---- Resolve + price + reserve stock ---- */
    const lines: Array<{
      productId: string; name: string; sku: string; size: string; qty: number; unitPrice: number
    }> = []
    for (const item of body.items) {
      const prod = await client.query(
        UUID_RE.test(item.productId)
          ? `SELECT id, sku, name, base_price, stock, sizes FROM public.products
             WHERE is_active = true AND id = $1 FOR UPDATE`
          : `SELECT id, sku, name, base_price, stock, sizes FROM public.products
             WHERE is_active = true AND (sku = $1 OR slug = $1) FOR UPDATE`,
        [item.productId]
      )
      const p = prod.rows[0] as
        | { id: string; sku: string; name: string; base_price: string; stock: number; sizes: string[] | null }
        | undefined
      if (!p) throw new OrderError(400, `"${item.name}" is no longer available`)
      if (p.sizes && p.sizes.length > 0 && !p.sizes.includes(item.size)) {
        throw new OrderError(400, `Size ${item.size} is not available for "${p.name}"`)
      }

      const variant = await client.query(
        'SELECT id, stock FROM public.product_variants WHERE product_id = $1 AND size = $2 FOR UPDATE',
        [p.id, item.size]
      )
      const v = variant.rows[0] as { id: string; stock: number } | undefined
      const available = v ? v.stock : p.stock
      if (available < item.qty) {
        throw new OrderError(
          409,
          available > 0
            ? `Only ${available} left of "${p.name}" in size ${item.size}`
            : `"${p.name}" in size ${item.size} is out of stock`
        )
      }
      if (v) {
        await client.query('UPDATE public.product_variants SET stock = stock - $1, updated_at = now() WHERE id = $2', [item.qty, v.id])
        await client.query('UPDATE public.products SET stock = GREATEST(stock - $1, 0), sold = sold + $1, updated_at = now() WHERE id = $2', [item.qty, p.id])
      } else {
        await client.query('UPDATE public.products SET stock = stock - $1, sold = sold + $1, updated_at = now() WHERE id = $2', [item.qty, p.id])
      }
      lines.push({
        productId: p.id, name: p.name, sku: p.sku, size: item.size,
        qty: item.qty, unitPrice: Number(p.base_price)
      })
    }

    const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0)

    /* ---- Coupon (validated against DB, usage counted atomically) ---- */
    let discount = 0
    const itemCount = lines.reduce((sum, l) => sum + l.qty, 0)
    if (couponCode) {
      if (
        LOYALTY_CODE_RE.test(couponCode) &&
        !loyaltyCodeMatches(
          couponCode,
          typeof body.email === 'string' ? body.email : '',
          typeof body.phone === 'string' ? body.phone : ''
        )
      ) {
        throw new OrderError(400, 'This reward coupon is linked to another customer account')
      }
      const row = await selectCouponForUpdate(client, couponCode)
      const expired = row?.expires_at ? new Date(String(row.expires_at)) < new Date() : false
      const exhausted = row?.max_uses != null && Number(row.used_count ?? 0) >= Number(row.max_uses)
      if (!row || !row.is_active || expired || exhausted) {
        throw new OrderError(400, 'This coupon is invalid, expired or not applicable to your order')
      }
      const eligibility = row.eligibility === 'criteria' ? 'criteria' : 'general'
      const qualifies = meetsCouponCriteria(
        {
          eligibility,
          minOrder: Number(row.min_order ?? 0),
          minItems: Number(row.min_items ?? 0),
          ruleOptions: normalizeRuleOptions(row.rule_options)
        },
        { subtotal, itemCount }
      )
      if (!qualifies) {
        throw new OrderError(
          400,
          eligibility === 'criteria'
            ? 'This coupon is not applicable yet — complete its eligibility criteria to use it'
            : 'This coupon is invalid, expired or not applicable to your order'
        )
      }
      const value = Number(row.discount_value)
      discount = row.discount_type === 'fixed' ? value : Math.round((subtotal * value) / 100)
      if (row.max_discount != null) discount = Math.min(discount, Number(row.max_discount))
      discount = Math.max(0, Math.min(discount, subtotal))
      await client.query('UPDATE public.coupons SET used_count = used_count + 1 WHERE id = $1', [row.id])
    }

    /* ---- Delivery fee (weight slab + distance tariff + admin surcharge) ---- */
    const delivery = calculateDeliveryFee({
      items: lines,
      district: body.district,
      city: body.city,
      pinCode: body.pinCode,
      settings: deliverySettings
    }).fee

    const total = Math.max(0, subtotal - discount + delivery)

    /* ---- Insert order (retry on the rare order_code collision) ---- */
    const orderId = crypto.randomUUID()
    let orderCode = ''
    let createdAt = new Date().toISOString()
    for (let attempt = 0; attempt < 5; attempt++) {
      orderCode = newOrderCode()
      await client.query('SAVEPOINT order_insert')
      try {
        const ins = await client.query(
          `INSERT INTO public.orders
             (id, order_code, customer_name, phone, email, address, city, pin_code,
              payment_method, payment_status, subtotal, discount, delivery, total,
              coupon_code, status, idempotency_key)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',$10,$11,$12,$13,$14,'confirmed',$15)
           RETURNING created_at`,
          [
            orderId, orderCode, body.customerName.trim(), body.phone.trim(), body.email || null,
            `${body.address.trim()}, ${body.city.trim()} ${body.pinCode.trim()}`,
            body.city.trim(), body.pinCode.trim(), body.paymentMethod,
            subtotal, discount, delivery, total,
            couponCode || null, idempotencyKey ?? null
          ]
        )
        createdAt = new Date(ins.rows[0].created_at).toISOString()
        await client.query('RELEASE SAVEPOINT order_insert')
        break
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT order_insert')
        const e = err as { code?: string; constraint?: string }
        if (e.code === '23505' && e.constraint?.includes('order_code') && attempt < 4) continue
        throw err
      }
    }

    for (const l of lines) {
      await client.query(
        `INSERT INTO public.order_items
           (order_id, product_id, product_name, sku, size, qty, unit_price, total_price)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [orderId, l.productId, l.name, l.sku, l.size, l.qty, l.unitPrice, l.unitPrice * l.qty]
      )
    }

    await client.query('COMMIT')
    return {
      order: { id: orderCode, status: 'confirmed', createdAt, paymentMethod: body.paymentMethod, total },
      storage: 'neon'
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined)
    /* Lost an idempotency race: another request already created this order. */
    const e = err as { code?: string; constraint?: string }
    if (e.code === '23505' && e.constraint?.includes('idempotency') && idempotencyKey) {
      const again = await findByIdempotencyKey(idempotencyKey)
      if (again) return again
    }
    throw err
  } finally {
    client.release()
  }
}

async function findByIdempotencyKey(key: string): Promise<OrderResponse | null> {
  const r = await query(
    'SELECT order_code, status, created_at, payment_method, total FROM public.orders WHERE idempotency_key = $1',
    [key]
  )
  const row = r.rows[0] as Record<string, unknown> | undefined
  if (!row) return null
  return {
    order: {
      id: String(row.order_code),
      status: String(row.status),
      createdAt: new Date(String(row.created_at)).toISOString(),
      paymentMethod: String(row.payment_method),
      total: Number(row.total)
    },
    storage: 'neon'
  }
}

/* ===================================================================== */
/* Order fulfilment + public tracking                                    */
/* ===================================================================== */

type OrderUpdateResult = {
  order: OrderDto
  notification: NotificationRecord
  delivery: NotificationDelivery
  storage: 'neon' | 'memory'
}

async function updateOrderStatusNeon(
  orderCode: string,
  target: OrderUpdateTarget,
  carrier: string,
  tracking: string
): Promise<OrderUpdateResult> {
  await ensureOrderTrackingSchema()
  await ensureNotificationsSchema()

  const client = await getClient()
  let currentOrder: OrderDto | null = null
  let notificationDraft: NotificationRecord | null = null
  try {
    await client.query('BEGIN')
    /* Check if it's a legacy UUID order (without #FL- prefix). */
    const isUuidOrder = ORDER_ID_RE.test(orderCode) && !orderCode.startsWith('#')
    const currentRes = await client.query(
      isUuidOrder
        ? `SELECT id, order_code, customer_name, email, phone, total, status
           FROM public.orders WHERE id = $1::uuid FOR UPDATE`
        : `SELECT id, order_code, customer_name, email, phone, total, status
           FROM public.orders WHERE order_code = $1 FOR UPDATE`,
      [orderCode]
    )
    const current = currentRes.rows[0] as
      | {
          id: string
          order_code: string
          customer_name: string
          email: string | null
          phone: string | null
          total: string | number
          status: string
        }
      | undefined
    if (!current) throw new OrderError(404, 'Order not found')

    const rawStatus = String(current.status || '').trim().toLowerCase()
    const currentStatus = normalizeStoredStatus(rawStatus)

    /* Allow legacy processing → packed as a "reconciliation" transition. */
    const isLegacyProcessing = rawStatus === 'processing'
    const problem =
      isLegacyProcessing && target === 'packed'
        ? null
        : transitionError(currentStatus, target)
    if (problem) throw new OrderError(409, problem)

    const now = new Date()
    const nowIso = now.toISOString()
    const sets: string[] = ['status = $2']
    const params: unknown[] = [current.id, target]
    const setTimestamp = (column: string) => {
      params.push(now)
      sets.push(`${column} = $${params.length}`)
    }

    if (target === 'packed') {
      setTimestamp('packed_at')
    } else if (target === 'shipped') {
      setTimestamp('shipped_at')
      params.push(carrier || null)
      sets.push(`tracking_carrier = $${params.length}`)
      params.push(tracking || null)
      sets.push(`tracking_number = $${params.length}`)
      /* Legacy 'processing' orders were already packed before timestamps existed. */
      if (isLegacyProcessing) sets.push('packed_at = COALESCE(packed_at, created_at)')
    } else if (target === 'delivered') {
      setTimestamp('delivered_at')
    } else if (target === 'cancelled') {
      setTimestamp('cancelled_at')
    }

    params.push(current.id)
    await client.query(
      `UPDATE public.orders SET ${sets.join(', ')} WHERE id = $${params.length}`,
      params
    )

    const detailRes = await client.query(`${ORDER_SELECT_SQL} WHERE o.id = $1 LIMIT 1`, [current.id])
    const detailRow = detailRes.rows[0] as
      | { data: Record<string, unknown>; items: unknown }
      | undefined
    if (!detailRow) throw new Error('Updated order could not be reloaded')
    currentOrder = mapOrderDto(detailRow.data || {}, detailRow.items)

    const draft = buildOrderStatusNotification(
      {
        orderCode,
        customerName: String(current.customer_name || ''),
        total: Number(current.total ?? 0),
        trackingCarrier: target === 'shipped' ? carrier : '',
        trackingNumber: target === 'shipped' ? tracking : ''
      },
      target
    )
    const pendingDelivery: NotificationDelivery = {
      inApp: { status: 'available' },
      email: { status: 'pending' }
    }
    const ins = await client.query(
      `INSERT INTO public.notifications
         (id, type, title, message, recipient_email, recipient_phone, recipient_name, audience,
          status, metadata, order_code, delivery, sent_at, created_at, reviewed_at, reviewed_by)
       VALUES ($1, 'order_update', $2, $3, $4, $5, $6, 'customer',
               'approved', $7::jsonb, $8, $9::jsonb, NULL, $10, $10, 'system: order status')
       RETURNING *`,
      [
        crypto.randomUUID(),
        draft.title,
        draft.message,
        textOrNull(current.email),
        textOrNull(current.phone),
        textOrNull(current.customer_name),
        JSON.stringify(draft.metadata),
        orderCode,
        JSON.stringify(pendingDelivery),
        nowIso
      ]
    )
    notificationDraft = mapNotificationRow(ins.rows[0] as Record<string, unknown>)
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw err
  } finally {
    client.release()
  }

  if (!currentOrder || !notificationDraft) throw new Error('Order update did not complete')
  let notification = notificationDraft
  const delivery = await attemptNotificationDelivery({
    audience: 'customer',
    recipientEmail: notification.recipientEmail,
    recipientName: notification.recipientName,
    title: notification.title,
    message: notification.message,
    metadata: notification.metadata
  })
  const sentAt = delivery.email.status === 'sent' ? delivery.email.sentAt || new Date().toISOString() : null
  try {
    const upd = await query(
      `UPDATE public.notifications SET delivery = $1::jsonb, sent_at = $2
       WHERE id = $3 RETURNING *`,
      [JSON.stringify(delivery), sentAt, notification.id]
    )
    if (upd.rows[0]) notification = mapNotificationRow(upd.rows[0] as Record<string, unknown>)
    else notification = { ...notification, delivery, sentAt }
  } catch (err) {
    console.error('[api/orders] Could not store notification delivery result:', err)
    notification = { ...notification, delivery, sentAt }
  }

  return { order: currentOrder, notification, delivery, storage: 'neon' }
}

async function updateOrderStatusMemory(
  orderCode: string,
  target: OrderUpdateTarget,
  carrier: string,
  tracking: string
): Promise<OrderUpdateResult> {
  const order = orders.find((o) => o.orderCode === orderCode)
  if (!order) throw new OrderError(404, 'Order not found')

  const rawStatus = order.status.trim().toLowerCase()
  const currentStatus = normalizeStoredStatus(rawStatus)
  const isLegacyProcessing = rawStatus === 'processing'
  const problem =
    isLegacyProcessing && target === 'packed'
      ? null
      : transitionError(currentStatus, target)
  if (problem) throw new OrderError(409, problem)

  const now = new Date()
  const nowIso = now.toISOString()
  order.status = target
  if (target === 'packed') {
    order.packedAt = nowIso
  } else if (target === 'shipped') {
    order.shippedAt = nowIso
    order.trackingCarrier = carrier || null
    order.trackingNumber = tracking || null
  } else if (target === 'delivered') {
    order.deliveredAt = nowIso
  } else if (target === 'cancelled') {
    order.cancelledAt = nowIso
  }

  const draft = buildOrderStatusNotification(
    {
      orderCode,
      customerName: order.customerName,
      total: order.total,
      trackingCarrier: target === 'shipped' ? carrier : '',
      trackingNumber: target === 'shipped' ? tracking : ''
    },
    target
  )
  const pendingDelivery: NotificationDelivery = {
    inApp: { status: 'available' },
    email: { status: 'pending' }
  }
  let notification: NotificationRecord = {
    id: crypto.randomUUID(),
    type: 'order_update',
    title: draft.title,
    message: draft.message,
    recipientEmail: order.email || null,
    recipientPhone: order.phone || null,
    recipientName: order.customerName || null,
    audience: 'customer',
    status: 'approved',
    metadata: draft.metadata,
    orderCode,
    delivery: pendingDelivery,
    createdAt: nowIso,
    reviewedAt: nowIso,
    reviewedBy: 'system: order status',
    sentAt: null
  }
  const delivery = await attemptNotificationDelivery({
    audience: 'customer',
    recipientEmail: notification.recipientEmail,
    recipientName: notification.recipientName,
    title: notification.title,
    message: notification.message,
    metadata: notification.metadata
  })
  const sentAt = delivery.email.status === 'sent' ? delivery.email.sentAt || new Date().toISOString() : null
  notification = { ...notification, delivery, sentAt }
  memoryNotifications.unshift(notification)
  return {
    order: { ...order, items: order.items.map((item) => ({ ...item })) },
    notification,
    delivery,
    storage: 'memory'
  }
}

function parseTrackContact(
  raw: string
): { type: 'email'; value: string } | { type: 'phone'; value: string } | null {
  const trimmed = (raw || '').trim()
  if (!trimmed) return null
  if (trimmed.includes('@')) {
    const em = trimmed.toLowerCase()
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) ? { type: 'email', value: em } : null
  }
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) return null
  return { type: 'phone', value: digits.slice(-10) }
}

function contactMatchesOrder(
  order: { email?: unknown; phone?: unknown },
  contact: { type: 'email'; value: string } | { type: 'phone'; value: string }
): boolean {
  if (contact.type === 'email') {
    return String(order.email || '').trim().toLowerCase() === contact.value
  }
  return String(order.phone || '').replace(/\D/g, '').slice(-10) === contact.value
}

async function handleTrackOrder(
  req: ApiRequest,
  res: ServerResponse,
  url: URL,
  ip: string
): Promise<void> {
  const trackLimit = rateLimit(`track:${ip}`, { limit: 12, windowMs: 60_000 })
  if (!trackLimit.allowed) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((trackLimit.resetAt - Date.now()) / 1000))))
    sendJson(res, 429, { error: 'Too many tracking attempts. Please wait a minute and try again.' })
    return
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }
  if (isProduction() && !neonConfigured()) {
    sendJson(res, 503, { error: 'Order tracking is temporarily unavailable' })
    return
  }

  const code = normalizeOrderCode(url.searchParams.get('code') || '')
  const contact = parseTrackContact(url.searchParams.get('contact') || '')
  if (!code || !contact) {
    sendJson(res, 400, {
      error: 'Enter a valid order code (e.g. #FL-2026-227521) and the phone or email used at checkout.'
    })
    return
  }

  const notFound = () =>
    sendJson(res, 404, {
      error: 'Order not found. Check the order code and the phone or email used at checkout.'
    })

  if (neonConfigured()) {
    try {
      const dbRes = await query(`${ORDER_SELECT_SQL} WHERE o.order_code = $1 LIMIT 1`, [code])
      const row = dbRes.rows[0] as
        | { data: Record<string, unknown>; items: unknown }
        | undefined
      if (!row || !contactMatchesOrder(row.data || {}, contact)) {
        notFound()
        return
      }
      sendJson(res, 200, {
        order: mapTrackedOrder(row.data || {}, row.items),
        storage: 'neon'
      })
    } catch (err) {
      console.error('[api/orders] Track lookup failed:', err)
      sendJson(res, 502, { error: 'Could not look up the order right now. Please try again.' })
    }
    return
  }

  const order = orders.find((o) => o.orderCode === code)
  if (!order || !contactMatchesOrder(order, contact)) {
    notFound()
    return
  }
  sendJson(res, 200, {
    order: mapTrackedOrder(
      {
        order_code: order.orderCode,
        status: order.status,
        created_at: order.createdAt,
        packed_at: order.packedAt,
        shipped_at: order.shippedAt,
        delivered_at: order.deliveredAt,
        cancelled_at: order.cancelledAt,
        payment_method: order.paymentMethod,
        subtotal: order.subtotal,
        discount: order.discount,
        delivery: order.delivery,
        total: order.total,
        city: order.city,
        tracking_carrier: order.trackingCarrier,
        tracking_number: order.trackingNumber
      },
      order.items
    ),
    storage: 'memory'
  })
}

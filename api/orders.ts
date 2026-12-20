import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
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

const neonConfigured = () => Boolean(pool)

function parseOrderDateParam(raw: string | null): { value: Date | null; invalid: boolean } {
  if (!raw) return { value: null, invalid: false }
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return { value: null, invalid: true }
  return { value: parsed, invalid: false }
}

/* In-memory fallback store (used when Neon is not configured).
   In production, replace with Neon queries using the pool in api/_db.ts. */
const orders: Array<{
  id: string
  order_code: string
  customerName: string
  phone: string
  email?: string
  address: string
  city: string
  pinCode: string
  paymentMethod: 'UPI' | 'COD' | 'ONLINE'
  items: Array<{ productId: string; name: string; size: string; qty: number; price: number }>
  subtotal: number
  discount: number
  delivery: number
  total: number
  coupon?: string
  status: string
  createdAt: string
}> = []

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

  if (req.method === 'GET') {
    const token = getBearerToken(req)
    const decoded = token ? verifyToken(token) : null
    if (!decoded) {
      sendJson(res, 401, { error: 'Authentication required' })
      return
    }
    const isAdmin = decoded.role === 'admin'
    const email = String(decoded.email || '').toLowerCase()
    const url = new URL(req.url || '/', 'http://localhost')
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

    if (neonConfigured()) {
      try {
        const selectSql = `
          SELECT o.id, o.order_code, o.customer_name, o.phone, o.email, o.address, o.city,
                 o.pin_code, o.payment_method, o.payment_status, o.subtotal, o.discount,
                 o.delivery, o.total, o.coupon_code, o.status, o.created_at,
                 COALESCE(
                   json_agg(
                     json_build_object(
                       'productId', oi.product_id,
                       'name', oi.product_name,
                       'sku', oi.sku,
                       'size', oi.size,
                       'qty', oi.qty,
                       'price', oi.unit_price
                     )
                   ) FILTER (WHERE oi.id IS NOT NULL),
                   '[]'
                 ) AS items
          FROM public.orders o
          LEFT JOIN public.order_items oi ON oi.order_id = o.id
        `
        const conditions: string[] = []
        const params: unknown[] = []
        if (!isAdmin) {
          params.push(email)
          conditions.push(`lower(o.email) = $${params.length}`)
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
          `${selectSql}
           ${whereSql}
           GROUP BY o.id
           ORDER BY o.created_at DESC LIMIT $${params.length}`,
          params
        )
        const orders = (dbRes.rows as Array<Record<string, unknown>>).map((row) => ({
          id: row.order_code,
          orderCode: row.order_code,
          customerName: row.customer_name,
          phone: row.phone,
          email: row.email,
          address: row.address,
          city: row.city,
          pinCode: row.pin_code,
          paymentMethod: row.payment_method,
          paymentStatus: row.payment_status,
          subtotal: Number(row.subtotal ?? 0),
          discount: Number(row.discount ?? 0),
          delivery: Number(row.delivery ?? 0),
          total: Number(row.total ?? 0),
          coupon: row.coupon_code ?? undefined,
          status: row.status,
          createdAt: row.created_at,
          items: Array.isArray(row.items)
            ? (row.items as Array<Record<string, unknown>>).map((item) => ({
                productId: item.productId ?? null,
                name: item.name ?? '',
                sku: item.sku ?? null,
                size: item.size ?? '',
                qty: Number(item.qty ?? 0),
                price: Number(item.price ?? 0)
              }))
            : []
        }))
        sendJson(res, 200, { orders, storage: 'neon' })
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
        const created = new Date(o.createdAt).getTime()
        if (fromMs != null && !(created >= fromMs)) return false
        if (toMs != null && !(created < toMs)) return false
        return true
      })
      .slice(0, limit)
      .map((o) => ({
        id: o.order_code,
        orderCode: o.order_code,
        customerName: o.customerName,
        phone: o.phone,
        email: o.email,
        address: o.address,
        city: o.city,
        pinCode: o.pinCode,
        paymentMethod: o.paymentMethod,
        subtotal: o.subtotal,
        discount: o.discount,
        delivery: o.delivery,
        total: o.total,
        coupon: o.coupon,
        status: o.status,
        createdAt: o.createdAt,
        items: o.items
      }))
    sendJson(res, 200, { orders: memoryOrders, storage: 'memory' })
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
    orders.unshift({
      id: crypto.randomUUID(),
      order_code: orderCode,
      ...body,
      subtotal,
      discount,
      delivery,
      total,
      status: 'confirmed',
      createdAt: new Date().toISOString()
    } as never)
    const response = {
      order: {
        id: orderCode,
        status: 'confirmed',
        createdAt: new Date().toISOString(),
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

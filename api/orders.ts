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
  verifyToken,
  type ApiRequest
} from './_utils.js'

import { pool, query } from './db.js'

const neonConfigured = () => Boolean(pool)

/* In-memory fallback store (used when Neon is not configured).
   In production, replace with Neon queries using the pool in api/db.ts. */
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

  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || 'unknown'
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
    const limit = Math.min(
      parseInt(url.searchParams.get('limit') || req.headers['x-limit']?.toString() || '50', 10) || 50,
      100
    )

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
        const dbRes = isAdmin
          ? await query(
              `${selectSql}
               GROUP BY o.id
               ORDER BY o.created_at DESC LIMIT $1`,
              [limit]
            )
          : await query(
              `${selectSql}
               WHERE lower(o.email) = $1
               GROUP BY o.id
               ORDER BY o.created_at DESC LIMIT $2`,
              [email, limit]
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

    const memoryOrders = (isAdmin
      ? orders
      : orders.filter((o) => (o.email || '').toLowerCase() === email)
    ).slice(0, limit).map((o) => ({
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

  const idempotencyKey = req.headers['idempotency-key']?.toString()
  if (idempotencyKey) {
    const hit = idempotent(idempotencyKey)
    if (hit && hit.response) {
      res.statusCode = hit.response.status
      res.setHeader('Content-Type', 'application/json')
      res.end(hit.response.body)
      return
    }
  }

  try {
    const validation = await validateBody(req, OrderSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const body = validation.data

    /* ---- Server-side price recompute (never trust client totals) ---- */
    const recomputedSubtotal = body.items.reduce(
      (sum, item) => sum + item.price * item.qty,
      0
    )
    const couponCode = (body.coupon || '').trim().toUpperCase()
    const discount = couponCode === 'FIRST10' ? Math.round(recomputedSubtotal * 0.1) : 0
    const delivery = 99
    const total = Math.max(0, recomputedSubtotal - discount + delivery)

    const orderCode = `#FL-${new Date().getFullYear()}-${String(
      Math.floor(1000 + Math.random() * 9000)
    )}`
    const orderRecord = {
      id: crypto.randomUUID(),
      order_code: orderCode,
      ...body,
      subtotal: recomputedSubtotal,
      discount,
      delivery,
      total,
      status: 'confirmed',
      createdAt: new Date().toISOString()
    }

    if (neonConfigured()) {
      try {
        await query(
          `INSERT INTO public.orders
             (id, order_code, customer_name, phone, email, address, city, pin_code,
              payment_method, subtotal, discount, delivery, total, coupon_code, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            orderRecord.id,
            orderCode,
            body.customerName,
            body.phone,
            body.email || null,
            `${body.address}, ${body.city} ${body.pinCode}`,
            body.city,
            body.pinCode,
            body.paymentMethod,
            recomputedSubtotal,
            discount,
            delivery,
            total,
            body.coupon || null,
            'confirmed'
          ]
        )
        // Insert order items. Only link product_id when it is a valid UUID so
        // carts persisted from the client-seed fallback still place orders.
        const isUuid = (value: string) =>
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
        for (const item of body.items) {
          await query(
            `INSERT INTO public.order_items
               (order_id, product_id, product_name, sku, size, qty, unit_price, total_price)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
              orderRecord.id,
              isUuid(item.productId) ? item.productId : null,
              item.name,
              null,
              item.size,
              item.qty,
              item.price,
              item.price * item.qty
            ]
          )
        }
      } catch {
        sendJson(res, 502, { error: 'Database unavailable' })
        return
      }
    } else {
      orders.unshift(orderRecord as never)
    }

    const response = {
      order: {
        id: orderCode,
        status: 'confirmed',
        createdAt: orderRecord.createdAt,
        paymentMethod: body.paymentMethod,
        total
      },
      storage: neonConfigured() ? 'neon' : 'memory'
    }
    const bodyStr = JSON.stringify(response)
    if (idempotencyKey) setIdempotent(idempotencyKey, 201, bodyStr)
    sendJson(res, 201, response)
  } catch {
    sendJson(res, 400, { error: 'Invalid order payload' })
  }
}

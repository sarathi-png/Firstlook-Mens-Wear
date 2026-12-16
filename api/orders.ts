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
    const limit = Math.min(parseInt(req.headers['x-limit']?.toString() || '50', 10), 100)
    if (neonConfigured()) {
      try {
        const dbRes = await query(
          'SELECT * FROM public.orders ORDER BY created_at DESC LIMIT $1',
          [limit]
        )
        const rows = dbRes.rows
        sendJson(res, 200, { orders: rows, storage: 'neon' })
        return
      } catch {
        /* fall through to memory */
      }
    }
    sendJson(res, 200, { orders: orders.slice(0, limit), storage: 'memory' })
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
    const discount = body.discount || 0
    const delivery = body.delivery || 0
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
             (order_code, customer_name, phone, email, address, city, pin_code,
              payment_method, subtotal, discount, delivery, total, coupon_code, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [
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
        // Insert order items
        for (const item of body.items) {
          await query(
            `INSERT INTO public.order_items
               (order_id, product_id, product_name, sku, size, qty, unit_price, total_price)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
              orderRecord.id,
              item.productId,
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

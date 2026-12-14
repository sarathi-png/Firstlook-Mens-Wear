import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import {
  sendJson,
  readJsonBody,
  validateBody,
  OrderSchema,
  handleCorsPreflight,
  rateLimit,
  idempotent,
  setIdempotent,
  type ApiRequest
} from './_utils.js'

/* In-memory fallback store (used when Supabase is not configured).
   In production, replace with Supabase queries using the service-role client. */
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

const supabaseConfigured = () =>
  Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)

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
    if (supabaseConfigured()) {
      try {
        const baseUrl = process.env.SUPABASE_URL!.replace(/\/$/, '')
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
        const dbRes = await fetch(
          `${baseUrl}/rest/v1/orders?select=*&order=created_at.desc&limit=${limit}`,
          {
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`,
              'Content-Type': 'application/json'
            }
          }
        )
        if (dbRes.ok) {
          const rows = await dbRes.json()
          sendJson(res, 200, { orders: rows, storage: 'supabase' })
          return
        }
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
      sendJson(res, 400, { error: 'Validation failed', details: validation.errors })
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

    if (supabaseConfigured()) {
      try {
        const baseUrl = process.env.SUPABASE_URL!.replace(/\/$/, '')
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
        const dbRes = await fetch(`${baseUrl}/rest/v1/orders`, {
          method: 'POST',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation'
          },
          body: JSON.stringify({
            order_code: orderCode,
            customer_name: body.customerName,
            phone: body.phone,
            email: body.email || null,
            address: `${body.address}, ${body.city} ${body.pinCode}`,
            payment_method: body.paymentMethod,
            subtotal: recomputedSubtotal,
            discount,
            delivery,
            total,
            coupon_code: body.coupon || null,
            status: 'confirmed'
          })
        })
        if (!dbRes.ok) {
          const errText = await dbRes.text()
          sendJson(res, 502, { error: 'Failed to persist order', details: errText })
          return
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
      storage: supabaseConfigured() ? 'supabase' : 'memory'
    }
    const bodyStr = JSON.stringify(response)
    if (idempotencyKey) setIdempotent(idempotencyKey, 201, bodyStr)
    sendJson(res, 201, response)
  } catch {
    sendJson(res, 400, { error: 'Invalid order payload' })
  }
}

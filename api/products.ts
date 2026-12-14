import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import {
  sendJson,
  readJsonBody,
  validateBody,
  ProductSchema,
  ContactSchema,
  requireAdmin,
  handleCorsPreflight,
  rateLimit,
  idempotent,
  setIdempotent,
  type ApiRequest
} from './_utils.js'

const supabaseConfigured = () =>
  Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)

async function supabaseFetch(tablePath: string, init: RequestInit = {}): Promise<Response> {
  const baseUrl = process.env.SUPABASE_URL!.replace(/\/$/, '')
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  return fetch(`${baseUrl}/rest/v1/${tablePath}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  })
}

/* =========================================================================
   PRODUCTS
   ========================================================================= */
export default async function productsHandler(
  req: ApiRequest,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || 'unknown'
  const { allowed } = rateLimit(ip, { limit: 100, windowMs: 60_000 })
  if (!allowed) {
    sendJson(res, 429, { error: 'Too many requests. Try again later.' })
    return
  }

  if (req.method === 'GET') {
    const featured = req.headers['x-featured'] === 'true'
    if (supabaseConfigured()) {
      try {
        let url = 'products?select=*,product_variants(*)&order=created_at.desc'
        if (featured) url += '&is_featured=eq.is_active'
        const dbRes = await supabaseFetch(url)
        if (dbRes.ok) {
          const rows = await dbRes.json()
          sendJson(res, 200, { products: rows, storage: 'supabase' })
          return
        }
      } catch {
        /* fall through */
      }
    }
    /* Client-seeded fallback (catalog lives in frontend data.ts) */
    sendJson(res, 200, { products: null, storage: 'client-seed' })
    return
  }

  /* ---- Mutations require admin ---- */
  const admin = requireAdmin(req)
  if (!admin.ok) {
    sendJson(res, admin.status, { error: admin.error })
    return
  }

  if (req.method === 'POST') {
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
      const validation = await validateBody(req, ProductSchema)
      if (!validation.ok) {
        sendJson(res, 400, { error: 'Validation failed', details: validation.errors })
        return
      }
      const body = validation.data

      const payload = {
        sku: body.sku,
        name: body.name,
        slug: body.slug,
        description: body.description || null,
        category_id: body.categoryId || null,
        color: body.color || null,
        base_price: body.basePrice,
        original_price: body.originalPrice || null,
        stock: body.stock,
        sizes: body.sizes,
        image_url: body.imageUrl || null,
        images: body.images,
        model_3d_url: body.model3dUrl || null,
        is_active: body.isActive,
        is_featured: body.isFeatured,
        is_new_arrival: body.isNewArrival,
        is_trending: body.isTrending
      }

      if (supabaseConfigured()) {
        try {
          const dbRes = await supabaseFetch('products', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify(payload)
          })
          if (dbRes.ok) {
            const product = await dbRes.json()
            const response = { product, storage: 'supabase' }
            const bodyStr = JSON.stringify(response)
            if (idempotencyKey) setIdempotent(idempotencyKey, 201, bodyStr)
            sendJson(res, 201, response)
            return
          }
          const errText = await dbRes.text()
          sendJson(res, 502, { error: 'Failed to create product', details: errText })
          return
        } catch {
          sendJson(res, 502, { error: 'Database unavailable' })
          return
        }
      }

      const response = {
        product: { id: crypto.randomUUID(), ...payload, created_at: new Date().toISOString() },
        storage: 'memory'
      }
      const bodyStr = JSON.stringify(response)
      if (idempotencyKey) setIdempotent(idempotencyKey, 201, bodyStr)
      sendJson(res, 201, response)
      return
    } catch {
      sendJson(res, 400, { error: 'Invalid product payload' })
      return
    }
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}

/* =========================================================================
   CONTACT
   ========================================================================= */
export async function contactHandler(
  req: ApiRequest,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || 'unknown'
  const { allowed } = rateLimit(ip, { limit: 20, windowMs: 60_000 })
  if (!allowed) {
    sendJson(res, 429, { error: 'Too many requests. Try again later.' })
    return
  }

  if (req.method === 'GET') {
    const admin = requireAdmin(req)
    if (!admin.ok) {
      sendJson(res, admin.status, { error: admin.error })
      return
    }
    if (supabaseConfigured()) {
      try {
        const dbRes = await supabaseFetch('inquiries?select=*&order=created_at.desc&limit=50')
        if (dbRes.ok) {
          sendJson(res, 200, { inquiries: await dbRes.json() })
          return
        }
      } catch {
        /* fall through */
      }
    }
    sendJson(res, 200, { inquiries: [] })
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  try {
    const validation = await validateBody(req, ContactSchema)
    if (!validation.ok) {
      sendJson(res, 400, { error: 'Validation failed', details: validation.errors })
      return
    }
    const body = validation.data

    if (supabaseConfigured()) {
      const dbRes = await supabaseFetch('inquiries', {
        method: 'POST',
        body: JSON.stringify({
          name: body.name.trim(),
          phone: body.phone.trim(),
          email: body.email || null,
          message: body.message.trim()
        })
      })
      if (!dbRes.ok) {
        sendJson(res, 502, { error: 'Failed to store inquiry' })
        return
      }
    }

    sendJson(res, 201, {
      ok: true,
      message: 'Inquiry received. Our Sendurai store team will reach out shortly.'
    })
  } catch {
    sendJson(res, 400, { error: 'Invalid contact payload' })
  }
}

/* =========================================================================
   HEALTH
   ========================================================================= */
export function healthHandler(_req: ApiRequest, res: ServerResponse): void {
  sendJson(res, 200, {
    status: 'ok',
    service: 'firstlook-menswear-api',
    storage: supabaseConfigured() ? 'supabase' : 'memory',
    timestamp: new Date().toISOString(),
    env: {
      supabase: Boolean(process.env.SUPABASE_URL),
      auth: Boolean(process.env.AUTH_SECRET),
      payments: Boolean(process.env.RAZORPAY_KEY_ID)
    }
  })
}

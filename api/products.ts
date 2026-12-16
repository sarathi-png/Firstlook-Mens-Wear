import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import {
  sendJson,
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

import { pool, query } from './db.js'

const neonConfigured = () => Boolean(pool)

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
    if (neonConfigured()) {
      try {
        let sql = `
          SELECT p.*,
                 COALESCE(json_agg(v.*) FILTER (WHERE v.id IS NOT NULL), '[]') AS product_variants
          FROM public.products p
          LEFT JOIN public.product_variants v ON v.product_id = p.id
        `
        const params: unknown[] = []
        const where: string[] = []
        if (featured) {
          where.push('p.is_active = true AND p.is_featured = true')
        } else {
          where.push('p.is_active = true')
        }
        sql += ` WHERE ${where.join(' AND ')} GROUP BY p.id ORDER BY p.created_at DESC`
        const dbRes = await query(sql, params)
        const rows = dbRes.rows
        // Map DB column names to frontend Product interface field names
        const products = rows.map((row) => ({
          id: row.id,
          sku: row.sku,
          name: row.name,
          slug: row.slug,
          price: Number(row.base_price),
          originalPrice: row.original_price ? Number(row.original_price) : undefined,
          category: row.category_id,
          image: row.image_url,
          images: row.images || [],
          color: row.color || '',
          stock: row.stock,
          sizes: row.sizes || ['S', 'M', 'L', 'XL'],
          flags: row.flags || [],
          sold: row.sold || 0,
          model3dUrl: row.model_3d_url,
          isActive: row.is_active,
          isFeatured: row.is_featured,
          isNewArrival: row.is_new_arrival,
          isTrending: row.is_trending,
          product_variants: row.product_variants || []
        }))
        sendJson(res, 200, { products, storage: 'neon' })
        return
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
    const err = admin as { ok: false; status: number; error: string }
    sendJson(res, err.status, { error: err.error })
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
        const err = validation as { ok: false; errors: string[] }
        sendJson(res, 400, { error: 'Validation failed', details: err.errors })
        return
      }
      const body = validation.data

      if (neonConfigured()) {
        try {
          const dbRes = await query(
            `INSERT INTO public.products
               (sku, name, slug, description, category_id, color, base_price, original_price,
                stock, flags, sizes, image_url, images, model_3d_url, is_active, is_featured,
                is_new_arrival, is_trending)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
             RETURNING *`,
            [
              body.sku,
              body.name,
              body.slug,
              body.description || null,
              body.categoryId || null,
              body.color || null,
              body.basePrice,
              body.originalPrice || null,
              body.stock,
              body.flags || [],
              body.sizes,
              body.imageUrl || null,
              body.images,
              body.model3dUrl || null,
              body.isActive,
              body.isFeatured,
              body.isNewArrival,
              body.isTrending
            ]
          )
          const product = dbRes.rows[0]
          const response = { product, storage: 'neon' }
          const bodyStr = JSON.stringify(response)
          if (idempotencyKey) setIdempotent(idempotencyKey, 201, bodyStr)
          sendJson(res, 201, response)
          return
        } catch {
          sendJson(res, 502, { error: 'Database unavailable' })
          return
        }
      }

      const response = {
        product: { id: crypto.randomUUID(), ...body, created_at: new Date().toISOString() },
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
      const err = admin as { ok: false; status: number; error: string }
      sendJson(res, err.status, { error: err.error })
      return
    }
    if (neonConfigured()) {
      try {
        const dbRes = await query(
          'SELECT * FROM public.inquiries ORDER BY created_at DESC LIMIT 50'
        )
        sendJson(res, 200, { inquiries: dbRes.rows })
        return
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
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const body = validation.data

    if (neonConfigured()) {
      await query(
        `INSERT INTO public.inquiries (name, phone, email, message)
         VALUES ($1, $2, $3, $4)`,
        [body.name.trim(), body.phone.trim(), body.email || null, body.message.trim()]
      )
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
    storage: neonConfigured() ? 'neon' : 'memory',
    timestamp: new Date().toISOString(),
    env: {
      neon: Boolean(process.env.DATABASE_URL),
      auth: Boolean(process.env.AUTH_SECRET),
      payments: Boolean(process.env.RAZORPAY_KEY_ID)
    }
  })
}

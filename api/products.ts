import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import { z } from 'zod'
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
import { clientIp } from './_utils.js'

import { pool, query } from './_db.js'
import { COURIER_KEYS, DEFAULT_DELIVERY_SETTINGS, normalizeDeliverySettings, type DeliverySettings } from './_storeRules.js'

const neonConfigured = () => Boolean(pool)

type DbRow = Record<string, unknown>

function dbErrorCode(err: unknown): string | undefined {
  return (err as { code?: string } | null)?.code
}

function sendDbError(res: ServerResponse, err: unknown): void {
  const code = dbErrorCode(err)
  if (code === '23505') {
    sendJson(res, 409, { error: 'A product with this SKU or slug already exists' })
    return
  }
  if (code === '23514') {
    sendJson(res, 400, {
      error: 'Product data violates a database check (original price must be >= selling price, stock >= 0)'
    })
    return
  }
  if (code === '23503') {
    sendJson(res, 400, { error: 'Invalid category reference' })
    return
  }
  console.error('[api/products] database error:', err)
  sendJson(res, 502, { error: 'Database unavailable. Please try again.' })
}

function mapSizeStock(variants: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!Array.isArray(variants)) return out
  for (const v of variants) {
    const rec = v as { size?: unknown; stock?: unknown }
    if (rec && typeof rec.size === 'string') out[rec.size] = Number(rec.stock ?? 0)
  }
  return out
}

/** Keeps public.product_variants (stock per size) in sync with the product form. */
async function saveSizeStock(productId: string, sizeStock: Record<string, number>): Promise<void> {
  const entries = Object.entries(sizeStock).filter(([size]) => size.trim().length > 0)
  for (const [size, stock] of entries) {
    await query(
      `INSERT INTO public.product_variants (product_id, size, stock)
       VALUES ($1, $2, $3)
       ON CONFLICT (product_id, size)
       DO UPDATE SET stock = EXCLUDED.stock, updated_at = now()`,
      [productId, size, Math.max(0, Math.trunc(Number(stock) || 0))]
    )
  }
  if (entries.length > 0) {
    await query(
      'DELETE FROM public.product_variants WHERE product_id = $1 AND NOT (size = ANY($2::text[]))',
      [productId, entries.map(([size]) => size)]
    )
  } else {
    await query('DELETE FROM public.product_variants WHERE product_id = $1', [productId])
  }
}

const NEW_ARRIVAL_WINDOW_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Tags are derived automatically from the product's upload date and sales:
 *  - New Arrival: uploaded within the last 30 days
 *  - Trending: has at least one sale
 *  - Featured: everything else
 * Returns [] when there is no usable upload date (legacy rows keep stored flags).
 */
function deriveProductTags(createdAt: unknown, sold: number): string[] {
  const created = createdAt ? new Date(String(createdAt)).getTime() : NaN
  if (!Number.isFinite(created)) return []
  const now = Date.now()
  const isNew = created <= now + DAY_MS && now - created <= NEW_ARRIVAL_WINDOW_DAYS * DAY_MS
  const isTrending = sold > 0
  const tags: string[] = []
  if (isNew) tags.push('New Arrival')
  if (isTrending) tags.push('Trending')
  if (!isNew && !isTrending) tags.push('Featured')
  return tags
}

function mapProductRow(row: DbRow): Record<string, unknown> {
  const sold = Number(row.sold ?? 0)
  const autoTags = deriveProductTags(row.created_at, sold)
  const hasAutoTags = autoTags.length > 0
  const storedFlags = Array.isArray(row.flags) ? (row.flags as string[]) : []
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    slug: row.slug,
    description: row.description ?? '',
    categoryId: row.category_id ?? null,
    category: (row.category_name as string | null) || 'Uncategorised',
    color: row.color ?? '',
    price: Number(row.base_price ?? 0),
    basePrice: Number(row.base_price ?? 0),
    originalPrice: row.original_price != null ? Number(row.original_price) : undefined,
    stock: Number(row.stock ?? 0),
    flags: hasAutoTags ? autoTags : storedFlags,
    sizes:
      Array.isArray(row.sizes) && row.sizes.length ? row.sizes : ['S', 'M', 'L', 'XL'],
    image: row.image_url ?? '',
    imageUrl: row.image_url ?? '',
    images: Array.isArray(row.images) ? row.images : [],
    model3dUrl: row.model_3d_url ?? undefined,
    isActive: row.is_active,
    isFeatured: hasAutoTags ? autoTags.includes('Featured') : Boolean(row.is_featured),
    isNewArrival: hasAutoTags ? autoTags.includes('New Arrival') : Boolean(row.is_new_arrival),
    isTrending: hasAutoTags ? autoTags.includes('Trending') : Boolean(row.is_trending),
    sold,
    createdAt: row.created_at,
    sizeStock: mapSizeStock(row.product_variants),
    product_variants: Array.isArray(row.product_variants) ? row.product_variants : []
  }
}

/** Category-aware SKU for new products: Shirts → FL-SH-8K2M, Leather Jackets → FL-LJ-7Q9X. */
function generateProductSku(category?: string): string {
  const words = (category || '')
    .replace(/&/g, ' ')
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  const prefix =
    words.length > 1
      ? words.map((w) => w[0]).join('').toUpperCase().slice(0, 3)
      : (words[0] || 'FL').slice(0, 2).toUpperCase()
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let body = ''
  for (let i = 0; i < 4; i++) body += alphabet[crypto.randomInt(0, alphabet.length)]
  return `FL-${prefix || 'FL'}-${body}`
}

function slugifyServer(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function buildProductSlugServer(name: string, sku: string): string {
  const base = slugifyServer(name) || 'product'
  const suffix = slugifyServer(sku)
  return suffix ? `${base}-${suffix}` : base
}

async function resolveCategoryId(body: {
  categoryId?: string | null
  category?: string
}): Promise<string | null> {
  if (body.categoryId) return body.categoryId
  if (!body.category) return null
  const found = await query(
    'SELECT id FROM public.categories WHERE lower(name) = lower($1) LIMIT 1',
    [body.category.trim()]
  )
  return (found.rows[0]?.id as string | undefined) ?? null
}

/* =========================================================================
   PRODUCTS
   ========================================================================= */
export default async function productsHandler(
  req: ApiRequest,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = clientIp(req)
  const { allowed } = rateLimit(ip, { limit: 100, windowMs: 60_000 })
  if (!allowed) {
    sendJson(res, 429, { error: 'Too many requests. Try again later.' })
    return
  }

  const url = new URL(req.url || '/', 'http://localhost')

  if (url.searchParams.get('resource') === 'highlights') {
    await handleHighlights(req, res)
    return
  }
  if (url.searchParams.get('resource') === 'delivery') {
    await handleDeliverySettings(req, res)
    return
  }
  if (url.searchParams.get('resource') === 'contact') {
    await handleStoreContact(req, res)
    return
  }

  if (req.method === 'GET') {
    const featured =
      url.searchParams.get('featured') === 'true' || req.headers['x-featured'] === 'true'
    if (neonConfigured()) {
      try {
        const conditions = ['p.is_active = true']
        if (featured) {
          /* Featured = the rest of the catalog: not new (older than 30 days) and no sales yet. */
          conditions.push(`p.created_at < now() - interval '${NEW_ARRIVAL_WINDOW_DAYS} days'`)
          conditions.push('COALESCE(p.sold, 0) = 0')
        }
        const sql = `
          SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                 COALESCE(json_agg(v.*) FILTER (WHERE v.id IS NOT NULL), '[]') AS product_variants
          FROM public.products p
          LEFT JOIN public.categories c ON c.id = p.category_id
          LEFT JOIN public.product_variants v ON v.product_id = p.id
          WHERE ${conditions.join(' AND ')}
          GROUP BY p.id, c.name, c.slug
          ORDER BY p.created_at DESC
        `
        const dbRes = await query(sql)
        const products = dbRes.rows.map((row) => mapProductRow(row as DbRow))
        sendJson(res, 200, { products, storage: 'neon' })
        return
      } catch (err) {
        console.error('[api/products] GET failed, using client-seed fallback:', err)
      }
    }
    /* Client-seeded fallback (catalog lives in frontend data) */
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

  /* ---- DELETE (soft delete so order history stays intact) ---- */
  if (req.method === 'DELETE') {
    const id = url.searchParams.get('id')
    if (!id) {
      sendJson(res, 400, { error: 'Product id is required' })
      return
    }
    if (neonConfigured()) {
      try {
        const dbRes = await query(
          'UPDATE public.products SET is_active = false, updated_at = now() WHERE id = $1 RETURNING id',
          [id]
        )
        if (!dbRes.rowCount) {
          sendJson(res, 404, { error: 'Product not found' })
          return
        }
        sendJson(res, 200, { ok: true, storage: 'neon' })
        return
      } catch (err) {
        sendDbError(res, err)
        return
      }
    }
    sendJson(res, 200, { ok: true, storage: 'memory' })
    return
  }

  /* ---- PATCH / PUT (update existing product) ---- */
  if (req.method === 'PATCH' || req.method === 'PUT') {
    const id = url.searchParams.get('id')
    if (!id) {
      sendJson(res, 400, { error: 'Product id is required' })
      return
    }
    const validation = await validateBody(req, ProductSchema.partial())
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const body = validation.data

    if (!neonConfigured()) {
      sendJson(res, 503, { error: 'Database is not configured; changes cannot be saved.' })
      return
    }

    try {
      const sets: string[] = []
      const values: unknown[] = []
      const push = (column: string, value: unknown) => {
        values.push(value)
        sets.push(`${column} = $${values.length}`)
      }

      if (body.sku !== undefined) push('sku', body.sku.trim())
      if (body.name !== undefined) push('name', body.name.trim())
      if (body.slug !== undefined) push('slug', body.slug.trim())
      if (body.description !== undefined) push('description', body.description || null)
      if (body.category !== undefined || body.categoryId !== undefined) {
        const categoryId = await resolveCategoryId(body)
        if (body.category && !categoryId) {
          sendJson(res, 400, { error: `Unknown category: ${body.category}` })
          return
        }
        push('category_id', categoryId)
      }
      if (body.color !== undefined) push('color', body.color || null)
      if (body.basePrice !== undefined) push('base_price', body.basePrice)
      if (body.originalPrice !== undefined) push('original_price', body.originalPrice)
      if (body.stock !== undefined) push('stock', body.stock)
      if (body.flags !== undefined) push('flags', body.flags)
      if (body.sizes !== undefined) push('sizes', body.sizes)
      if (body.imageUrl !== undefined) push('image_url', body.imageUrl || null)
      if (body.images !== undefined) push('images', body.images)
      if (body.isActive !== undefined) push('is_active', body.isActive)
      if (body.isFeatured !== undefined) push('is_featured', body.isFeatured)
      if (body.isNewArrival !== undefined) push('is_new_arrival', body.isNewArrival)
      if (body.isTrending !== undefined) push('is_trending', body.isTrending)

      if (!sets.length) {
        sendJson(res, 400, { error: 'No fields to update' })
        return
      }

      values.push(id)
      const dbRes = await query(
        `UPDATE public.products SET ${sets.join(', ')}, updated_at = now()
         WHERE id = $${values.length} AND is_active = true
         RETURNING id`,
        values
      )
      if (!dbRes.rowCount) {
        sendJson(res, 404, { error: 'Product not found' })
        return
      }
      if (body.sizeStock !== undefined) {
        await saveSizeStock(id, body.sizeStock)
      }
      const full = await query(
        `SELECT p.*, c.name AS category_name,
                COALESCE(json_agg(v.*) FILTER (WHERE v.id IS NOT NULL), '[]') AS product_variants
         FROM public.products p
         LEFT JOIN public.categories c ON c.id = p.category_id
         LEFT JOIN public.product_variants v ON v.product_id = p.id
         WHERE p.id = $1
         GROUP BY p.id, c.name`,
        [id]
      )
      sendJson(res, 200, {
        product: mapProductRow(full.rows[0] as DbRow),
        storage: 'neon'
      })
      return
    } catch (err) {
      sendDbError(res, err)
      return
    }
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

    const validation = await validateBody(req, ProductSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const body = validation.data

    if (!neonConfigured()) {
      sendJson(res, 503, { error: 'Database is not configured; changes cannot be saved.' })
      return
    }

    try {
      const categoryId = await resolveCategoryId(body)
      if (body.category && !categoryId) {
        sendJson(res, 400, { error: `Unknown category: ${body.category}` })
        return
      }
      if (body.originalPrice != null && body.originalPrice < body.basePrice) {
        sendJson(res, 400, { error: 'Original price must be greater than or equal to selling price' })
        return
      }

      const autoSku = !body.sku?.trim()
      let sku = body.sku?.trim() || generateProductSku(body.category)
      let slug = body.slug?.trim() || buildProductSlugServer(body.name, sku)
      let inserted: DbRow | undefined
      for (let attempt = 0; attempt < 6; attempt++) {
        try {
          const dbRes = await query(
            `INSERT INTO public.products
               (sku, name, slug, description, category_id, color, base_price, original_price,
                stock, flags, sizes, image_url, images, model_3d_url, is_active, is_featured,
                is_new_arrival, is_trending)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
             RETURNING *`,
            [
              sku,
              body.name.trim(),
              slug,
              body.description || null,
              categoryId,
              body.color || null,
              body.basePrice,
              body.originalPrice ?? null,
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
          inserted = dbRes.rows[0] as DbRow
          break
        } catch (err) {
          const e = err as { code?: string; constraint?: string }
          const isDuplicate = e.code === '23505'
          const autoRetry =
            autoSku && isDuplicate && attempt < 5 && !e.constraint?.includes('slug')
          if (!autoRetry) throw err
          sku = generateProductSku(body.category)
          slug = body.slug?.trim() || buildProductSlugServer(body.name, sku)
        }
      }
      if (!inserted) {
        sendJson(res, 500, { error: 'Could not generate a unique product code. Please try again.' })
        return
      }
      if (body.sizeStock !== undefined && inserted?.id) {
        await saveSizeStock(String(inserted.id), body.sizeStock)
      }
      const product = mapProductRow({
        ...inserted,
        category_name: body.category ?? null,
        product_variants: Object.entries(body.sizeStock ?? {}).map(([size, stock]) => ({ size, stock }))
      })
      const response = { product, storage: 'neon' }
      const bodyStr = JSON.stringify(response)
      if (idempotencyKey) setIdempotent(idempotencyKey, 201, bodyStr)
      sendJson(res, 201, response)
      return
    } catch (err) {
      sendDbError(res, err)
      return
    }
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}

/* =========================================================================
   STORE HIGHLIGHTS (trust strip cards on the home page)
   Stored in public.site_settings under key 'store_highlights' so we don't
   add another serverless function beyond the Vercel Hobby 12-function limit.
   ========================================================================= */
const HIGHLIGHT_ICONS = [
  'truck',
  'banknote',
  'refresh',
  'shield',
  'badge',
  'sparkles',
  'star',
  'award',
  'clock',
  'headphones',
  'lock',
  'gift',
  'tag',
  'heart',
  'zap',
  'package'
] as const

const HighlightItemSchema = z.object({
  id: z.string().min(1).max(80),
  icon: z.enum(HIGHLIGHT_ICONS),
  title: z.string().trim().min(1).max(60),
  desc: z.string().trim().min(1).max(120)
})

const HighlightsPayloadSchema = z.object({
  highlights: z.array(HighlightItemSchema).max(12)
})

type HighlightItem = z.infer<typeof HighlightItemSchema>

const DEFAULT_HIGHLIGHTS: HighlightItem[] = [
  { id: 'fast-dispatch', icon: 'truck', title: 'Fast Dispatch', desc: 'Quick delivery across India' },
  { id: 'cod', icon: 'banknote', title: 'Cash on Delivery', desc: 'Pay when your order arrives' },
  { id: 'easy-returns', icon: 'refresh', title: '7-Day Easy Returns', desc: 'Simple, no-stress returns' },
  { id: 'quality-assured', icon: 'shield', title: 'Quality Assured', desc: 'Handpicked fabrics & fits' }
]

const HIGHLIGHTS_KEY = 'store_highlights'
let memoryHighlights: HighlightItem[] | null = null

async function ensureSiteSettingsTable(): Promise<void> {
  await query(
    `CREATE TABLE IF NOT EXISTS public.site_settings (
       key text primary key,
       value jsonb not null default '[]'::jsonb,
       updated_at timestamptz default now()
     )`
  )
}

async function handleHighlights(req: ApiRequest, res: ServerResponse): Promise<void> {
  if (req.method === 'GET') {
    if (neonConfigured()) {
      try {
        const dbRes = await query(
          'SELECT value FROM public.site_settings WHERE key = $1 LIMIT 1',
          [HIGHLIGHTS_KEY]
        )
        if (!dbRes.rowCount) {
          sendJson(res, 200, { highlights: DEFAULT_HIGHLIGHTS, customized: false, storage: 'neon' })
          return
        }
        const raw = dbRes.rows[0]?.value
        const parsed = z.array(HighlightItemSchema).safeParse(raw)
        if (parsed.success) {
          sendJson(res, 200, { highlights: parsed.data, customized: true, storage: 'neon' })
          return
        }
        sendJson(res, 200, { highlights: DEFAULT_HIGHLIGHTS, customized: false, storage: 'neon' })
        return
      } catch (err) {
        if (dbErrorCode(err) === '42P01') {
          sendJson(res, 200, { highlights: DEFAULT_HIGHLIGHTS, customized: false, storage: 'neon' })
          return
        }
        console.error('[api/products?resource=highlights] GET failed:', err)
      }
    }
    sendJson(res, 200, {
      highlights: memoryHighlights ?? DEFAULT_HIGHLIGHTS,
      customized: memoryHighlights !== null,
      storage: 'memory'
    })
    return
  }

  if (req.method === 'PUT') {
    const admin = requireAdmin(req)
    if (!admin.ok) {
      const err = admin as { ok: false; status: number; error: string }
      sendJson(res, err.status, { error: err.error })
      return
    }
    const validation = await validateBody(req, HighlightsPayloadSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const items = validation.data.highlights
    if (neonConfigured()) {
      try {
        const upsert = () =>
          query(
            `INSERT INTO public.site_settings (key, value, updated_at)
             VALUES ($1, $2::jsonb, now())
             ON CONFLICT (key)
             DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
            [HIGHLIGHTS_KEY, JSON.stringify(items)]
          )
        try {
          await upsert()
        } catch (err) {
          if (dbErrorCode(err) === '42P01') {
            await ensureSiteSettingsTable()
            await upsert()
          } else {
            throw err
          }
        }
        sendJson(res, 200, { highlights: items, storage: 'neon' })
        return
      } catch (err) {
        console.error('[api/products?resource=highlights] PUT failed:', err)
        sendJson(res, 502, { error: 'Database unavailable. Could not save highlight cards.' })
        return
      }
    }
    memoryHighlights = items
    sendJson(res, 200, { highlights: items, storage: 'memory' })
    return
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}

/* =========================================================================
   STORE DELIVERY SETTINGS (admin-selected courier + optional surcharge)
   Stored in public.site_settings under key 'store_delivery'.
   ========================================================================= */
const DELIVERY_SETTINGS_KEY = 'store_delivery'

const DeliverySettingsSchema = z.object({
  courier: z.enum(COURIER_KEYS),
  extraCharge: z.number().min(0).max(10000).default(0)
})

let memoryDelivery: DeliverySettings | null = null

async function readSiteSetting(key: string): Promise<{ found: boolean; value: unknown }> {
  if (!neonConfigured()) return { found: false, value: null }
  try {
    const dbRes = await query(
      'SELECT value FROM public.site_settings WHERE key = $1 LIMIT 1',
      [key]
    )
    if (!dbRes.rowCount) return { found: false, value: null }
    return { found: true, value: dbRes.rows[0]?.value }
  } catch (err) {
    if (dbErrorCode(err) === '42P01') return { found: false, value: null }
    throw err
  }
}

async function writeSiteSetting(key: string, value: unknown): Promise<void> {
  const upsert = () =>
    query(
      `INSERT INTO public.site_settings (key, value, updated_at)
       VALUES ($1, $2::jsonb, now())
       ON CONFLICT (key)
       DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [key, JSON.stringify(value)]
    )
  try {
    await upsert()
  } catch (err) {
    if (dbErrorCode(err) === '42P01') {
      await ensureSiteSettingsTable()
      await upsert()
    } else {
      throw err
    }
  }
}

async function handleDeliverySettings(req: ApiRequest, res: ServerResponse): Promise<void> {
  if (req.method === 'GET') {
    if (neonConfigured()) {
      try {
        const row = await readSiteSetting(DELIVERY_SETTINGS_KEY)
        if (!row.found) {
          sendJson(res, 200, {
            delivery: DEFAULT_DELIVERY_SETTINGS,
            customized: false,
            storage: 'neon'
          })
          return
        }
        sendJson(res, 200, {
          delivery: normalizeDeliverySettings(row.value),
          customized: true,
          storage: 'neon'
        })
        return
      } catch (err) {
        console.error('[api/products?resource=delivery] GET failed:', err)
      }
    }
    sendJson(res, 200, {
      delivery: memoryDelivery ?? DEFAULT_DELIVERY_SETTINGS,
      customized: memoryDelivery !== null,
      storage: 'memory'
    })
    return
  }

  if (req.method === 'PUT') {
    const admin = requireAdmin(req)
    if (!admin.ok) {
      const err = admin as { ok: false; status: number; error: string }
      sendJson(res, err.status, { error: err.error })
      return
    }
    const validation = await validateBody(req, DeliverySettingsSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const settings = normalizeDeliverySettings(validation.data)
    if (neonConfigured()) {
      try {
        await writeSiteSetting(DELIVERY_SETTINGS_KEY, settings)
        sendJson(res, 200, { delivery: settings, storage: 'neon' })
        return
      } catch (err) {
        console.error('[api/products?resource=delivery] PUT failed:', err)
        sendJson(res, 502, { error: 'Database unavailable. Could not save delivery charges.' })
        return
      }
    }
    memoryDelivery = settings
    sendJson(res, 200, { delivery: settings, storage: 'memory' })
    return
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}

/* =========================================================================
   STORE CONTACT DETAILS (mobile + email shown in footer and contact page)
   Stored in public.site_settings under key 'store_contact'.
   ========================================================================= */
const STORE_CONTACT_KEY = 'store_contact'

const StoreContactSchema = z.object({
  mobile: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === '' || /^[+0-9()\-\s]{6,20}$/.test(v), 'Enter a valid mobile number')
    .default(''),
  email: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email address')
    .default('')
})

type StoreContact = { mobile: string; email: string }
const EMPTY_CONTACT: StoreContact = { mobile: '', email: '' }
let memoryContact: StoreContact | null = null

async function handleStoreContact(req: ApiRequest, res: ServerResponse): Promise<void> {
  if (req.method === 'GET') {
    if (neonConfigured()) {
      try {
        const row = await readSiteSetting(STORE_CONTACT_KEY)
        if (row.found) {
          const parsed = StoreContactSchema.safeParse(row.value)
          if (parsed.success) {
            sendJson(res, 200, { contact: parsed.data, customized: true, storage: 'neon' })
            return
          }
        }
        sendJson(res, 200, { contact: EMPTY_CONTACT, customized: false, storage: 'neon' })
        return
      } catch (err) {
        console.error('[api/products?resource=contact] GET failed:', err)
      }
    }
    sendJson(res, 200, {
      contact: memoryContact ?? EMPTY_CONTACT,
      customized: memoryContact !== null,
      storage: 'memory'
    })
    return
  }

  if (req.method === 'PUT') {
    const admin = requireAdmin(req)
    if (!admin.ok) {
      const err = admin as { ok: false; status: number; error: string }
      sendJson(res, err.status, { error: err.error })
      return
    }
    const validation = await validateBody(req, StoreContactSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const contact: StoreContact = {
      mobile: String(validation.data.mobile ?? '').trim(),
      email: String(validation.data.email ?? '').trim()
    }
    if (neonConfigured()) {
      try {
        await writeSiteSetting(STORE_CONTACT_KEY, contact)
        sendJson(res, 200, { contact, storage: 'neon' })
        return
      } catch (err) {
        console.error('[api/products?resource=contact] PUT failed:', err)
        sendJson(res, 502, { error: 'Database unavailable. Could not save store contact details.' })
        return
      }
    }
    memoryContact = contact
    sendJson(res, 200, { contact, storage: 'memory' })
    return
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

  const ip = clientIp(req)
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
      const insert = () =>
        query(
          `INSERT INTO public.inquiries (name, phone, email, message)
           VALUES ($1, $2, $3, $4)`,
          [body.name.trim(), body.phone.trim(), body.email || null, body.message.trim()]
        )
      try {
        await insert()
      } catch (err) {
        if (dbErrorCode(err) === '42P01') {
          /* Table missing on an older database — create it lazily and retry once. */
          await query(
            `CREATE TABLE IF NOT EXISTS public.inquiries (
               id uuid default gen_random_uuid() primary key,
               name text not null,
               phone text not null,
               email text,
               message text not null,
               status text default 'new' check (status in ('new','replied','closed')),
               created_at timestamptz default now()
             )`
          )
          await insert()
        } else {
          console.error('[api/contact] failed to store inquiry:', err)
          sendJson(res, 503, { error: 'Could not save your inquiry right now. Please try again shortly.' })
          return
        }
      }
    }

    sendJson(res, 201, {
      ok: true,
      message: 'Inquiry received. Our Sendurai store team will reach out shortly.'
    })
  } catch (err) {
    console.error('[api/contact] failed:', err)
    sendJson(res, 400, { error: 'Invalid contact payload' })
  }
}

/* =========================================================================
   HEALTH
   ========================================================================= */
export async function healthHandler(_req: ApiRequest, res: ServerResponse): Promise<void> {
  let database: { connected: boolean; error?: string } = {
    connected: false,
    error: 'DATABASE_URL is not configured'
  }
  if (pool) {
    try {
      await query('SELECT 1')
      database = { connected: true }
    } catch (err) {
      database = {
        connected: false,
        error: err instanceof Error ? err.message : 'Database connection failed'
      }
    }
  }
  sendJson(res, 200, {
    status: 'ok',
    service: 'firstlook-menswear-api',
    storage: pool ? (database.connected ? 'neon' : 'neon-unreachable') : 'memory',
    database,
    env: {
      DATABASE_URL: Boolean(process.env.DATABASE_URL),
      AUTH_SECRET: Boolean(process.env.AUTH_SECRET),
      ADMIN_EMAIL: Boolean(process.env.ADMIN_EMAIL),
      ADMIN_PASSWORD: Boolean(process.env.ADMIN_PASSWORD)
    },
    timestamp: new Date().toISOString()
  })
}

/**
 * Categories API — create, list, update, delete categories (admin only).
 * Neon-backed with in-memory fallback.
 */
import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import { z } from 'zod'
import {
  sendJson,
  validateBody,
  handleCorsPreflight,
  rateLimit,
  requireAdmin,
  type ApiRequest
} from './_utils.js'
import { clientIp } from './_utils.js'
import { pool, query } from './_db.js'

const neonConfigured = () => Boolean(pool)

/* Category images can be an http(s) URL, an uploaded image data URL, or a site path. */
const CategoryImageSchema = z
  .string()
  .refine(
    (v) => v === '' || /^https?:\/\//i.test(v) || /^data:image\//i.test(v) || v.startsWith('/'),
    'Must be an http(s) URL, image data URL, or site-relative path'
  )

const CategorySchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  image_url: CategoryImageSchema.nullable().optional(),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().nonnegative().default(0)
})

type CategoryRecord = {
  id: string
  name: string
  slug: string
  description?: string | null
  image_url?: string | null
  is_active: boolean
  sort_order: number
  created_at: string
}

/* In-memory fallback */
const categories: CategoryRecord[] = []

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

  const auth = requireAdmin(req)
  if (!auth.ok) {
    const err = auth as { ok: false; status: number; error: string }
    sendJson(res, err.status, { error: err.error })
    return
  }

  if (req.method === 'GET') {
    const list = neonConfigured() ? await listCategoriesNeon() : categories
    sendJson(res, 200, { categories: list, storage: neonConfigured() ? 'neon' : 'memory' })
    return
  }

  if (req.method === 'POST') {
    const validation = await validateBody(req, CategorySchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const body = validation.data
    const slug = body.slug || body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const category: CategoryRecord = {
      id: crypto.randomUUID(),
      name: body.name.trim(),
      slug,
      description: body.description ?? null,
      image_url: body.image_url ?? null,
      is_active: Boolean(body.is_active ?? true),
      sort_order: Number(body.sort_order ?? 0),
      created_at: new Date().toISOString()
    }
    try {
      if (neonConfigured()) {
        await query(
          `INSERT INTO public.categories
             (id, name, slug, description, image_url, is_active, sort_order, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            category.id, category.name, category.slug, category.description,
            category.image_url, category.is_active, category.sort_order, category.created_at
          ]
        )
      } else {
        categories.unshift(category)
      }
      sendJson(res, 201, { category, storage: neonConfigured() ? 'neon' : 'memory' })
    } catch (err) {
      if ((err as { code?: string }).code === '23505') {
        sendJson(res, 409, { error: 'A category with this slug already exists' })
        return
      }
      console.error('[api/categories] create failed:', err)
      sendJson(res, 502, { error: 'Database unavailable' })
    }
    return
  }

  if (req.method === 'PATCH' || req.method === 'PUT') {
    const url = new URL(req.url || '/', 'http://localhost')
    const id = url.searchParams.get('id')
    if (!id) {
      sendJson(res, 400, { error: 'Category id is required' })
      return
    }
    const validation = await validateBody(req, CategorySchema.partial())
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    try {
      if (neonConfigured()) {
        const sets: string[] = []
        const values: unknown[] = []
        const push = (column: string, value: unknown) => {
          values.push(value)
          sets.push(`${column} = $${values.length}`)
        }
        if (validation.data.name !== undefined) push('name', validation.data.name.trim())
        if (validation.data.slug !== undefined) push('slug', validation.data.slug)
        if (validation.data.description !== undefined) push('description', validation.data.description ?? null)
        if (validation.data.image_url !== undefined) push('image_url', validation.data.image_url ?? null)
        if (validation.data.is_active !== undefined) push('is_active', validation.data.is_active)
        if (validation.data.sort_order !== undefined) push('sort_order', validation.data.sort_order)
        if (sets.length === 0) {
          sendJson(res, 400, { error: 'No fields to update' })
          return
        }
        values.push(id)
        const upd = await query(
          `UPDATE public.categories SET ${sets.join(', ')} WHERE id = $${values.length}`,
          values
        )
        if (upd.rowCount === 0) {
          sendJson(res, 404, { error: 'Category not found' })
          return
        }
      } else {
        const idx = categories.findIndex((c) => c.id === id)
        if (idx === -1) {
          sendJson(res, 404, { error: 'Category not found' })
          return
        }
        categories[idx] = { ...categories[idx], ...validation.data }
      }
      sendJson(res, 200, { ok: true, storage: neonConfigured() ? 'neon' : 'memory' })
    } catch {
      sendJson(res, 502, { error: 'Database unavailable' })
    }
    return
  }

  if (req.method === 'DELETE') {
    const url = new URL(req.url || '/', 'http://localhost')
    const id = url.searchParams.get('id')
    if (!id) {
      sendJson(res, 400, { error: 'Category id is required' })
      return
    }
    try {
      if (neonConfigured()) {
        await query('DELETE FROM public.categories WHERE id=$1', [id])
      } else {
        const idx = categories.findIndex((c) => c.id === id)
        if (idx === -1) {
          sendJson(res, 404, { error: 'Category not found' })
          return
        }
        categories.splice(idx, 1)
      }
      sendJson(res, 200, { ok: true, storage: neonConfigured() ? 'neon' : 'memory' })
    } catch {
      sendJson(res, 502, { error: 'Database unavailable' })
    }
    return
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}

async function listCategoriesNeon(): Promise<CategoryRecord[]> {
  const rows = await query(
    `SELECT id, name, slug, description, image_url, is_active, sort_order, created_at
     FROM public.categories
     ORDER BY sort_order ASC, created_at DESC`
  )
  return (rows.rows as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id ?? ''),
    name: String(r.name ?? ''),
    slug: String(r.slug ?? ''),
    description: r.description != null ? String(r.description) : null,
    image_url: r.image_url != null ? String(r.image_url) : null,
    is_active: Boolean(r.is_active),
    sort_order: Number(r.sort_order ?? 0),
    created_at: String(r.created_at ?? new Date().toISOString())
  }))
}

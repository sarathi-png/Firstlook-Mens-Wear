/**
 * Coupons API — create, list, update, delete coupons (admin only).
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
import { pool, query } from './db.js'

const neonConfigured = () => Boolean(pool)

const CouponSchema = z.object({
  code: z.string().min(2).max(30).toUpperCase(),
  type: z.enum(['percentage', 'fixed']),
  value: z.number().positive(),
  minOrder: z.number().nonnegative().default(0),
  maxDiscount: z.number().nonnegative().optional(),
  startsAt: z.string().datetime().optional(),
  expiresAt: z.string().datetime().optional(),
  isActive: z.boolean().default(true)
})

type Coupon = {
  id: string
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrder: number
  maxDiscount?: number | null
  startsAt?: string | null
  expiresAt?: string | null
  isActive: boolean
  createdAt: string
}

/* In-memory fallback */
const coupons: Coupon[] = []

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

  const auth = requireAdmin(req)
  if (!auth.ok) {
    const err = auth as { ok: false; status: number; error: string }
    sendJson(res, err.status, { error: err.error })
    return
  }

  if (req.method === 'GET') {
    const list = neonConfigured() ? await listCouponsNeon() : coupons
    sendJson(res, 200, { coupons: list, storage: neonConfigured() ? 'neon' : 'memory' })
    return
  }

  if (req.method === 'POST') {
    const validation = await validateBody(req, CouponSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const body = validation.data
    const coupon: Coupon = {
      id: crypto.randomUUID(),
      code: body.code,
      type: body.type,
      value: body.value,
      minOrder: Number(body.minOrder ?? 0),
      maxDiscount: body.maxDiscount != null ? Number(body.maxDiscount) : null,
      startsAt: body.startsAt ?? null,
      expiresAt: body.expiresAt ?? null,
      isActive: Boolean(body.isActive ?? true),
      createdAt: new Date().toISOString()
    }
    try {
      if (neonConfigured()) {
        await query(
          `INSERT INTO public.coupons
             (id, code, type, value, min_order, max_discount, starts_at, expires_at, is_active, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            coupon.id, coupon.code, coupon.type, coupon.value, coupon.minOrder,
            coupon.maxDiscount, coupon.startsAt, coupon.expiresAt, coupon.isActive, coupon.createdAt
          ]
        )
      } else {
        coupons.unshift(coupon)
      }
      sendJson(res, 201, { coupon, storage: neonConfigured() ? 'neon' : 'memory' })
    } catch {
      sendJson(res, 502, { error: 'Database unavailable' })
    }
    return
  }

  if (req.method === 'PATCH' || req.method === 'PUT') {
    const url = new URL(req.url || '/', 'http://localhost')
    const id = url.searchParams.get('id')
    if (!id) {
      sendJson(res, 400, { error: 'Coupon id is required' })
      return
    }
    const validation = await validateBody(req, CouponSchema.partial())
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    try {
      if (neonConfigured()) {
        await query(
          `UPDATE public.coupons SET
             code=$2, type=$3, value=$4, min_order=$5, max_discount=$6,
             starts_at=$7, expires_at=$8, is_active=$9
           WHERE id=$1`,
          [id, validation.data.code, validation.data.type, validation.data.value,
           validation.data.minOrder, validation.data.maxDiscount ?? null,
           validation.data.startsAt ?? null, validation.data.expiresAt ?? null,
           validation.data.isActive ?? true]
        )
      } else {
        const idx = coupons.findIndex((c) => c.id === id)
        if (idx === -1) {
          sendJson(res, 404, { error: 'Coupon not found' })
          return
        }
        coupons[idx] = { ...coupons[idx], ...validation.data }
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
      sendJson(res, 400, { error: 'Coupon id is required' })
      return
    }
    try {
      if (neonConfigured()) {
        await query('DELETE FROM public.coupons WHERE id=$1', [id])
      } else {
        const idx = coupons.findIndex((c) => c.id === id)
        if (idx === -1) {
          sendJson(res, 404, { error: 'Coupon not found' })
          return
        }
        coupons.splice(idx, 1)
      }
      sendJson(res, 200, { ok: true, storage: neonConfigured() ? 'neon' : 'memory' })
    } catch {
      sendJson(res, 502, { error: 'Database unavailable' })
    }
    return
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}

async function listCouponsNeon(): Promise<Coupon[]> {
  const rows = await query(
    `SELECT id, code, type, value, min_order AS minOrder, max_discount AS maxDiscount,
            starts_at AS startsAt, expires_at AS expiresAt, is_active AS isActive, created_at AS createdAt
     FROM public.coupons
     ORDER BY created_at DESC`
  )
  return (rows.rows as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id ?? ''),
    code: String(r.code ?? ''),
    type: (r.type === 'fixed' ? 'fixed' : 'percentage') as 'percentage' | 'fixed',
    value: Number(r.value ?? 0),
    minOrder: Number(r.minOrder ?? 0),
    maxDiscount: r.maxDiscount != null ? Number(r.maxDiscount) : null,
    startsAt: r.startsAt != null ? String(r.startsAt) : null,
    expiresAt: r.expiresAt != null ? String(r.expiresAt) : null,
    isActive: Boolean(r.isActive),
    createdAt: String(r.createdAt ?? new Date().toISOString())
  }))
}

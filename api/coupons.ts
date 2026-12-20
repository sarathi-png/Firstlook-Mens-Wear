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
import { clientIp } from './_utils.js'
import { pool, query } from './_db.js'
import { COUPON_RULE_KEYS, ensureCouponColumns } from './_storeRules.js'

const neonConfigured = () => Boolean(pool)

const CouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .transform((s) => s.toUpperCase()),
  type: z.enum(['percentage', 'fixed']),
  value: z.number().positive(),
  minOrder: z.number().nonnegative().default(0),
  maxDiscount: z.number().nonnegative().nullable().optional(),
  maxUses: z.number().int().positive().nullable().optional(),
  startsAt: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
  /* Eligibility: 'general' = all customers, 'criteria' = hidden until rules are met. */
  eligibility: z.enum(['general', 'criteria']).default('general'),
  minItems: z.number().int().nonnegative().default(0),
  ruleOptions: z.array(z.enum(COUPON_RULE_KEYS)).default([]),
  customRule: z.string().trim().max(160).nullable().optional()
})

/** Accepts either an ISO timestamp or a plain YYYY-MM-DD date (expires end-of-day UTC). */
function toTimestamp(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const endOfDay = new Date(`${trimmed}T23:59:59.999Z`)
    return Number.isNaN(endOfDay.getTime()) ? null : endOfDay.toISOString()
  }
  const d = new Date(trimmed)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

type Coupon = {
  id: string
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrder: number
  maxDiscount?: number | null
  maxUses?: number | null
  usedCount?: number
  startsAt?: string | null
  expiresAt?: string | null
  isActive: boolean
  eligibility?: 'general' | 'criteria'
  minItems?: number
  ruleOptions?: string[]
  customRule?: string | null
  createdAt: string
}

/* In-memory fallback */
const coupons: Coupon[] = []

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
      maxUses: body.maxUses ?? null,
      usedCount: 0,
      startsAt: body.startsAt ?? null,
      expiresAt: toTimestamp(body.expiresAt),
      isActive: Boolean(body.isActive ?? true),
      eligibility: body.eligibility ?? 'general',
      minItems: Number(body.minItems ?? 0),
      ruleOptions: body.ruleOptions ?? [],
      customRule: body.customRule?.trim() || null,
      createdAt: new Date().toISOString()
    }
    try {
      if (neonConfigured()) {
        await ensureCouponColumns().catch((err) =>
          console.warn('[api/coupons] could not ensure eligibility columns:', err)
        )
        await query(
          `INSERT INTO public.coupons
             (id, code, discount_type, discount_value, min_order, max_discount, max_uses, expires_at, is_active, created_at,
              eligibility, min_items, rule_options, custom_rule)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [
            coupon.id, coupon.code, toDbType(coupon.type), coupon.value, coupon.minOrder,
            coupon.maxDiscount, coupon.maxUses, coupon.expiresAt, coupon.isActive, coupon.createdAt,
            coupon.eligibility ?? 'general', coupon.minItems ?? 0, coupon.ruleOptions ?? [], coupon.customRule ?? null
          ]
        )
      } else {
        coupons.unshift(coupon)
      }
      sendJson(res, 201, { coupon, storage: neonConfigured() ? 'neon' : 'memory' })
    } catch (err) {
      if ((err as { code?: string }).code === '23505') {
        sendJson(res, 409, { error: 'A coupon with this code already exists' })
        return
      }
      console.error('[api/coupons] create failed:', err)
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
        await ensureCouponColumns().catch((err) =>
          console.warn('[api/coupons] could not ensure eligibility columns:', err)
        )
        const sets: string[] = []
        const values: unknown[] = []
        const push = (column: string, value: unknown) => {
          values.push(value)
          sets.push(`${column} = $${values.length}`)
        }
        if (validation.data.code !== undefined) push('code', validation.data.code)
        if (validation.data.type !== undefined) push('discount_type', toDbType(validation.data.type))
        if (validation.data.value !== undefined) push('discount_value', validation.data.value)
        if (validation.data.minOrder !== undefined) push('min_order', validation.data.minOrder)
        if (validation.data.maxDiscount !== undefined) push('max_discount', validation.data.maxDiscount ?? null)
        if (validation.data.maxUses !== undefined) push('max_uses', validation.data.maxUses ?? null)
        if (validation.data.expiresAt !== undefined) push('expires_at', toTimestamp(validation.data.expiresAt))
        if (validation.data.isActive !== undefined) push('is_active', validation.data.isActive)
        if (validation.data.eligibility !== undefined) push('eligibility', validation.data.eligibility)
        if (validation.data.minItems !== undefined) push('min_items', validation.data.minItems)
        if (validation.data.ruleOptions !== undefined) push('rule_options', validation.data.ruleOptions)
        if (validation.data.customRule !== undefined) push('custom_rule', validation.data.customRule?.trim() || null)
        if (sets.length === 0) {
          sendJson(res, 400, { error: 'No fields to update' })
          return
        }
        values.push(id)
        const upd = await query(
          `UPDATE public.coupons SET ${sets.join(', ')} WHERE id = $${values.length}`,
          values
        )
        if (upd.rowCount === 0) {
          sendJson(res, 404, { error: 'Coupon not found' })
          return
        }
      } else {
        const idx = coupons.findIndex((c) => c.id === id)
        if (idx === -1) {
          sendJson(res, 404, { error: 'Coupon not found' })
          return
        }
        coupons[idx] = {
          ...coupons[idx],
          ...validation.data,
          expiresAt:
            validation.data.expiresAt !== undefined
              ? toTimestamp(validation.data.expiresAt)
              : coupons[idx].expiresAt
        }
      }
      sendJson(res, 200, { ok: true, storage: neonConfigured() ? 'neon' : 'memory' })
    } catch (err) {
      if ((err as { code?: string }).code === '23505') {
        sendJson(res, 409, { error: 'A coupon with this code already exists' })
        return
      }
      console.error('[api/coupons] update failed:', err)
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

function toDbType(type: 'percentage' | 'fixed'): 'percent' | 'fixed' {
  return type === 'fixed' ? 'fixed' : 'percent'
}

async function listCouponsNeon(): Promise<Coupon[]> {
  await ensureCouponColumns().catch((err) =>
    console.warn('[api/coupons] could not ensure eligibility columns:', err)
  )
  try {
    const rows = await query(
      `SELECT id, code, discount_type AS "type", discount_value AS "value", min_order AS "minOrder",
              max_discount AS "maxDiscount", max_uses AS "maxUses", used_count AS "usedCount",
              expires_at AS "expiresAt", is_active AS "isActive", created_at AS "createdAt",
              COALESCE(eligibility, 'general') AS eligibility,
              COALESCE(min_items, 0) AS "minItems",
              COALESCE(rule_options, '{}'::text[]) AS "ruleOptions",
              custom_rule AS "customRule"
       FROM public.coupons
       ORDER BY created_at DESC`
    )
    return (rows.rows as Array<Record<string, unknown>>).map((r) => mapCouponRow(r))
  } catch (err) {
    if ((err as { code?: string }).code !== '42703') throw err
    const rows = await query(
      `SELECT id, code, discount_type AS "type", discount_value AS "value", min_order AS "minOrder",
              max_discount AS "maxDiscount", max_uses AS "maxUses", used_count AS "usedCount",
              expires_at AS "expiresAt", is_active AS "isActive", created_at AS "createdAt"
       FROM public.coupons
       ORDER BY created_at DESC`
    )
    return (rows.rows as Array<Record<string, unknown>>).map((r) => mapCouponRow(r))
  }
}

function mapCouponRow(r: Record<string, unknown>): Coupon {
  return {
    id: String(r.id ?? ''),
    code: String(r.code ?? ''),
    type: (r.type === 'fixed' ? 'fixed' : 'percentage') as 'percentage' | 'fixed',
    value: Number(r.value ?? 0),
    minOrder: Number(r.minOrder ?? 0),
    maxDiscount: r.maxDiscount != null ? Number(r.maxDiscount) : null,
    maxUses: r.maxUses != null ? Number(r.maxUses) : null,
    usedCount: Number(r.usedCount ?? 0),
    startsAt: null,
    expiresAt: r.expiresAt != null ? new Date(String(r.expiresAt)).toISOString() : null,
    isActive: Boolean(r.isActive),
    eligibility: r.eligibility === 'criteria' ? 'criteria' : 'general',
    minItems: Number(r.minItems ?? 0),
    ruleOptions: Array.isArray(r.ruleOptions) ? (r.ruleOptions as unknown[]).map(String) : [],
    customRule: r.customRule != null ? String(r.customRule) : null,
    createdAt: r.createdAt != null ? new Date(String(r.createdAt)).toISOString() : new Date().toISOString()
  }
}

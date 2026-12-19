/**
 * Admin customers API — lists registered customer accounts (public.profiles)
 * with their order count, lifetime spend and last order date.
 */
import type { ServerResponse } from 'node:http'
import {
  sendJson,
  handleCorsPreflight,
  rateLimit,
  requireAdmin,
  clientIp,
  type ApiRequest
} from './_utils.js'
import { pool, query } from './_db.js'

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = clientIp(req)
  const { allowed } = rateLimit(ip, { limit: 60, windowMs: 60_000 })
  if (!allowed) {
    sendJson(res, 429, { error: 'Too many requests. Try again later.' })
    return
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  const auth = requireAdmin(req)
  if (!auth.ok) {
    const err = auth as { ok: false; status: number; error: string }
    sendJson(res, err.status, { error: err.error })
    return
  }

  if (!pool) {
    sendJson(res, 200, { customers: [], storage: 'memory' })
    return
  }

  try {
    const dbRes = await query(`
      SELECT p.id, p.email, p.full_name, p.phone, p.role, p.created_at,
             COUNT(o.id)::int AS orders,
             COALESCE(SUM(o.total), 0)::numeric AS total_spent,
             MAX(o.created_at) AS last_order_at
      FROM public.profiles p
      LEFT JOIN public.orders o ON lower(o.email) = lower(p.email)
      WHERE p.role = 'customer'
      GROUP BY p.id
      ORDER BY p.created_at DESC
      LIMIT 500
    `)
    const customers = (dbRes.rows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id ?? ''),
      email: String(row.email ?? ''),
      fullName: row.full_name != null ? String(row.full_name) : '',
      phone: row.phone != null ? String(row.phone) : '',
      role: 'customer' as const,
      createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : new Date().toISOString(),
      orders: Number(row.orders ?? 0),
      totalSpent: Number(row.total_spent ?? 0),
      lastOrderAt: row.last_order_at ? new Date(String(row.last_order_at)).toISOString() : null
    }))
    sendJson(res, 200, { customers, storage: 'neon' })
  } catch (err) {
    console.error('[api/customers] failed:', err)
    sendJson(res, 502, { error: 'Could not load registered customers' })
  }
}

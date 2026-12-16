/**
 * Analytics API — record events and get aggregated stats (admin only for reads).
 * Self-hosted: no GA4/Plausible needed. Stores events in Neon with memory fallback.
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

const EventSchema = z.object({
  event: z.enum([
    'page_view',
    'order_placed',
    'product_view',
    'add_to_cart',
    'checkout_started',
    'coupon_applied',
    'signup',
    'signin'
  ]),
  path: z.string().max(500),
  referrer: z.string().max(500).optional(),
  value: z.number().nonnegative().optional(),
  metadata: z.record(z.string(), z.string().or(z.number())).optional()
})

type AnalyticsEvent = {
  id: string
  event: string
  path: string
  referrer?: string | null
  value?: number | null
  metadata?: Record<string, unknown> | null
  created_at: string
}

/* In-memory fallback (resets on server restart — fine for low-traffic stores) */
const events: AnalyticsEvent[] = []

export default async function handler(
  req: ApiRequest,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || 'unknown'
  const { allowed, remaining, resetAt } = rateLimit(ip, { limit: 120, windowMs: 60_000 })
  res.setHeader('X-RateLimit-Limit', '120')
  res.setHeader('X-RateLimit-Remaining', String(remaining))
  res.setHeader('X-RateLimit-Reset', String(resetAt))
  if (!allowed) {
    sendJson(res, 429, { error: 'Too many requests. Try again later.' })
    return
  }

  if (req.method === 'POST') {
    /* Public write — no auth required so the storefront can fire events */
    const validation = await validateBody(req, EventSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const body = validation.data
    const event: AnalyticsEvent = {
      id: crypto.randomUUID(),
      event: body.event,
      path: body.path,
      referrer: body.referrer ?? null,
      value: body.value ?? null,
      metadata: body.metadata ?? null,
      created_at: new Date().toISOString()
    }
    try {
      if (neonConfigured()) {
        await query(
          `INSERT INTO public.analytics_events
             (id, event, path, referrer, value, metadata, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [event.id, event.event, event.path, event.referrer, event.value, JSON.stringify(event.metadata), event.created_at]
        )
      } else {
        events.unshift(event)
        if (events.length > 10_000) events.pop()
      }
      sendJson(res, 201, { ok: true, storage: neonConfigured() ? 'neon' : 'memory' })
    } catch {
      sendJson(res, 502, { error: 'Database unavailable' })
    }
    return
  }

  /* GET stats — admin only */
  const auth = requireAdmin(req)
  if (!auth.ok) {
    const err = auth as { ok: false; status: number; error: string }
    sendJson(res, err.status, { error: err.error })
    return
  }

  if (req.method === 'GET') {
    const url = new URL(req.url || '/', 'http://localhost')
    const range = url.searchParams.get('range') || '7d'
    const now = new Date()
    const cutoff =
      range === '30d' ? new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
        : range === '90d' ? new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
        : new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

    try {
      let list: AnalyticsEvent[]
      if (neonConfigured()) {
        const rows = await query(
          `SELECT id, event, path, referrer, value, metadata, created_at
           FROM public.analytics_events
           WHERE created_at >= $1
           ORDER BY created_at DESC`,
          [cutoff]
        )
        list = (rows.rows as Array<Record<string, unknown>>).map((r) => ({
          id: String(r.id ?? ''),
          event: String(r.event ?? ''),
          path: String(r.path ?? ''),
          referrer: r.referrer != null ? String(r.referrer) : null,
          value: r.value != null ? Number(r.value) : null,
          metadata: r.metadata ? (typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata) : null,
          created_at: String(r.created_at ?? new Date().toISOString())
        }))
      } else {
        list = events.filter((e) => new Date(e.created_at) >= cutoff)
      }
      sendJson(res, 200, { stats: computeStats(list), storage: neonConfigured() ? 'neon' : 'memory', range })
      return
    } catch {
      sendJson(res, 502, { error: 'Database unavailable' })
    }
    return
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}

function computeStats(list: AnalyticsEvent[]) {
  const byEvent: Record<string, { count: number; totalValue: number }> = {}
  for (const e of list) {
    if (!byEvent[e.event]) byEvent[e.event] = { count: 0, totalValue: 0 }
    byEvent[e.event].count += 1
    if (e.value != null) byEvent[e.event].totalValue += e.value
  }
  const totalEvents = list.length
  const totalRevenue = list.reduce((sum, e) => sum + (e.event === 'order_placed' ? (e.value ?? 0) : 0), 0)
  const pageViews = byEvent.page_view?.count || 0
  const orders = byEvent.order_placed?.count || 0
  const conversionRate = pageViews > 0 ? (orders / pageViews) * 100 : 0

  return {
    totalEvents,
    pageViews,
    orders,
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    conversionRate: Math.round(conversionRate * 100) / 100,
    byEvent: Object.entries(byEvent)
      .map(([event, data]) => ({ event, ...data }))
      .sort((a, b) => b.count - a.count)
  }
}

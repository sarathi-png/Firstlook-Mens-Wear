/**
 * Loyalty / Discount Zone API.
 *
 * GET /api/loyalty?period=weekly|monthly&limit=5|10
 *   Public, optional auth:
 *   - active public coupons (excludes personal FLT reward codes)
 *   - top buyers for the current week / month (names masked for privacy)
 *   - signed-in customer's rank, progress and personal reward coupon
 *
 * GET /api/loyalty?...&view=admin  (admin token)
 *   - top buyers with contact details and their issued reward codes
 *
 * Rewards:
 *   Top 5 buyers  -> 15% off (max ₹750, min order ₹999)
 *   Top 10 buyers -> 10% off (max ₹500, min order ₹799)
 * Codes are bound to the customer's email/phone so only they can redeem them,
 * one use per period. Ranks are based on non-cancelled order value since the
 * start of the UTC week (Monday) or month.
 */
import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import { z } from 'zod'
import {
  sendJson,
  handleCorsPreflight,
  rateLimit,
  clientIp,
  getBearerToken,
  verifyToken,
  requireAdmin,
  validateBody,
  type ApiRequest
} from './_utils.js'
import { pool, query } from './_db.js'
import {
  ensureCouponColumns,
  isCriteriaCoupon,
  meetsCouponCriteria,
  normalizeRuleOptions,
  type CouponCartContext
} from './_storeRules.js'
import {
  attemptNotificationDelivery,
  emptyDelivery,
  ensureNotificationsSchema,
  mapNotificationRow,
  memoryNotifications,
  type NotificationRecord,
  type NotificationStatus
} from './_notify.js'

type Period = 'weekly' | 'monthly'
type TierKey = 'top5' | 'top10'

const PERIOD_CONFIG: Record<Period, { letter: 'W' | 'M'; validDays: number; label: string }> = {
  weekly: { letter: 'W', validDays: 10, label: 'week' },
  monthly: { letter: 'M', validDays: 40, label: 'month' }
}

const TIERS: Record<
  TierKey,
  { prefix: string; value: number; maxDiscount: number; minOrder: number; label: string }
> = {
  top5: { prefix: 'FLT5', value: 15, maxDiscount: 750, minOrder: 999, label: 'Top 5 Buyer Reward' },
  top10: { prefix: 'FLT10', value: 10, maxDiscount: 500, minOrder: 799, label: 'Top 10 Buyer Reward' }
}

const LOYALTY_CODE_RE = /^FLT(5|10)([WM])-(\d{6}|\d{4})-([A-F0-9]{6})$/

type RankedBuyer = {
  buyerKey: string
  name: string
  email: string
  phone: string
  orders: number
  spent: number
  rank: number
}

type Reward = {
  code: string
  label: string
  type: 'percentage'
  value: number
  maxDiscount: number
  minOrder: number
  expiresAt: string
  used: boolean
  period: Period
}

type PublicCoupon = {
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrder: number
  maxDiscount: number | null
  expiresAt: string | null
  eligibility: 'general' | 'criteria'
  minItems: number
  ruleOptions: string[]
  customRule: string | null
}

type AuthProfile = {
  id: string
  role: string
  email: string
  phone: string
  fullName: string
}

/* Local-dev fallback when Neon is not configured. */
const memoryRewards = new Map<string, { expiresAt: string; used: boolean }>()

const CreateNotificationSchema = z.object({
  type: z.enum(['reward', 'order_update', 'offer', 'announcement']).default('announcement'),
  title: z.string().trim().min(1).max(120),
  message: z.string().trim().min(1).max(800),
  audience: z.enum(['customer', 'all']).default('customer'),
  recipientEmail: z.string().trim().max(180).nullable().optional(),
  recipientPhone: z.string().trim().max(30).nullable().optional(),
  recipientName: z.string().trim().max(120).nullable().optional(),
  metadata: z.record(z.unknown()).optional()
})

const ReviewNotificationSchema = z.object({
  action: z.enum(['approve', 'reject', 'resend'])
})

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

async function loadAllNotifications(): Promise<NotificationRecord[]> {
  if (!pool) return [...memoryNotifications]
  try {
    const res = await query(
      `SELECT * FROM public.notifications
       ORDER BY
         CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
         created_at DESC
       LIMIT 200`
    )
    return (res.rows as Array<Record<string, unknown>>).map(mapNotificationRow)
  } catch (err) {
    if ((err as { code?: string }).code === '42P01') return []
    throw err
  }
}

async function handleNotifications(req: ApiRequest, res: ServerResponse): Promise<void> {
  const url = new URL(req.url || '/', 'http://localhost')
  if (pool) {
    try {
      await ensureNotificationsSchema()
    } catch (err) {
      console.error('[api/loyalty?resource=notifications] schema check failed:', err)
    }
  }

  if (req.method === 'GET') {
    const scope = url.searchParams.get('scope')
    if (scope === 'customer') {
      const decoded = decodeTokenSafe(req)
      const profile = decoded ? await loadProfile(decoded) : null
      if (!profile) {
        sendJson(res, 401, { error: 'Authentication required' })
        return
      }
      const em = profile.email.trim().toLowerCase()
      const ph = phoneKey(profile.phone)
      if (!pool) {
        const own = memoryNotifications.filter((n) => {
          if (n.status !== 'approved') return false
          if (n.audience === 'all') return true
          if (em && n.recipientEmail?.toLowerCase() === em) return true
          if (ph && phoneKey(n.recipientPhone) === ph) return true
          return false
        })
        sendJson(res, 200, { notifications: own, storage: 'memory' })
        return
      }
      try {
        const dbRes = await query(
          `SELECT * FROM public.notifications
           WHERE status = 'approved'
             AND (
               audience = 'all'
               OR ($1 <> '' AND lower(COALESCE(recipient_email, '')) = $1)
               OR ($2 <> '' AND right(regexp_replace(COALESCE(recipient_phone, ''), '\\D', '', 'g'), 10) = $2)
             )
           ORDER BY COALESCE(reviewed_at, created_at) DESC
           LIMIT 50`,
          [em, ph]
        )
        sendJson(res, 200, {
          notifications: (dbRes.rows as Array<Record<string, unknown>>).map(mapNotificationRow),
          storage: 'neon'
        })
      } catch (err) {
        if ((err as { code?: string }).code === '42P01') {
          sendJson(res, 200, { notifications: [], storage: 'neon' })
          return
        }
        console.error('[api/loyalty?resource=notifications] customer GET failed:', err)
        sendJson(res, 502, { error: 'Could not load notifications' })
      }
      return
    }

    const auth = requireAdmin(req)
    if (!auth.ok) {
      const err = auth as { ok: false; status: number; error: string }
      sendJson(res, err.status, { error: err.error })
      return
    }
    const list = await loadAllNotifications()
    const counts = {
      pending: list.filter((n) => n.status === 'pending').length,
      approved: list.filter((n) => n.status === 'approved').length,
      rejected: list.filter((n) => n.status === 'rejected').length
    }
    sendJson(res, 200, { notifications: list, counts, storage: pool ? 'neon' : 'memory' })
    return
  }

  /* All mutations require admin approval permissions. */
  const auth = requireAdmin(req)
  if (!auth.ok) {
    const err = auth as { ok: false; status: number; error: string }
    sendJson(res, err.status, { error: err.error })
    return
  }

  if (req.method === 'POST') {
    const validation = await validateBody(req, CreateNotificationSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const body = validation.data
    if (body.audience === 'customer' && !body.recipientEmail?.trim() && !body.recipientPhone?.trim()) {
      sendJson(res, 400, { error: 'Provide a customer email or phone, or select All Customers' })
      return
    }
    const record: NotificationRecord = {
      id: crypto.randomUUID(),
      type: body.type ?? 'announcement',
      title: body.title,
      message: body.message,
      recipientEmail: body.audience === 'all' ? null : (body.recipientEmail?.trim().toLowerCase() || null),
      recipientPhone: body.audience === 'all' ? null : (body.recipientPhone?.trim() || null),
      recipientName: body.audience === 'all' ? 'All Customers' : (body.recipientName?.trim() || null),
      audience: body.audience ?? 'customer',
      status: 'pending', // ALWAYS queued for explicit admin confirmation before sending
      metadata: body.metadata ?? {},
      orderCode: null,
      delivery: emptyDelivery(),
      createdAt: new Date().toISOString(),
      reviewedAt: null,
      reviewedBy: null,
      sentAt: null
    }

    if (!pool) {
      memoryNotifications.unshift(record)
      sendJson(res, 201, { notification: record, storage: 'memory' })
      return
    }
    const insert = () =>
      query(
        `INSERT INTO public.notifications
           (id, type, title, message, recipient_email, recipient_phone, recipient_name, audience,
            status, metadata, order_code, delivery, created_at, reviewed_at, reviewed_by, sent_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9::jsonb,NULL,$10::jsonb,$11,NULL,NULL,NULL)`,
        [
          record.id,
          record.type,
          record.title,
          record.message,
          record.recipientEmail,
          record.recipientPhone,
          record.recipientName,
          record.audience,
          JSON.stringify(record.metadata),
          JSON.stringify(record.delivery),
          record.createdAt
        ]
      )
    try {
      await insert()
    } catch (err) {
      if (['42P01', '42703'].includes((err as { code?: string }).code || '')) {
        await ensureNotificationsSchema()
        await insert()
      } else {
        console.error('[api/loyalty?resource=notifications] POST failed:', err)
        sendJson(res, 502, { error: 'Could not queue notification' })
        return
      }
    }
    sendJson(res, 201, { notification: record, storage: 'neon' })
    return
  }

  if (req.method === 'PATCH') {
    const id = url.searchParams.get('id')
    if (!id) {
      sendJson(res, 400, { error: 'Notification id is required' })
      return
    }
    if (!UUID_RE.test(id)) {
      sendJson(res, 404, { error: 'Notification not found' })
      return
    }
    const validation = await validateBody(req, ReviewNotificationSchema)
    if (!validation.ok) {
      const err = validation as { ok: false; errors: string[] }
      sendJson(res, 400, { error: 'Validation failed', details: err.errors })
      return
    }
    const action = validation.data.action

    const loadOne = async (): Promise<NotificationRecord | null> => {
      if (!pool) return memoryNotifications.find((n) => n.id === id) || null
      const r = await query('SELECT * FROM public.notifications WHERE id = $1 LIMIT 1', [id])
      return r.rows[0] ? mapNotificationRow(r.rows[0] as Record<string, unknown>) : null
    }

    /* Resend attempts email delivery again for an already-approved notification. */
    if (action === 'resend') {
      let existing: NotificationRecord | null = null
      try {
        existing = await loadOne()
      } catch (err) {
        console.error('[api/loyalty?resource=notifications] resend load failed:', err)
        sendJson(res, 502, { error: 'Could not load the notification' })
        return
      }
      if (!existing) {
        sendJson(res, 404, { error: 'Notification not found' })
        return
      }
      if (existing.status !== 'approved') {
        sendJson(res, 400, { error: 'Approve this notification before sending it.' })
        return
      }
      if (existing.audience === 'all') {
        sendJson(res, 400, {
          error: 'Broadcast notifications are shown in-app and have no single recipient email.'
        })
        return
      }
      if (!existing.recipientEmail) {
        sendJson(res, 400, { error: 'This notification has no customer email address to resend to.' })
        return
      }

      const delivery = await attemptNotificationDelivery({
        audience: 'customer',
        recipientEmail: existing.recipientEmail,
        recipientName: existing.recipientName,
        title: existing.title,
        message: existing.message,
        metadata: existing.metadata
      })
      const sentAt =
        delivery.email.status === 'sent'
          ? delivery.email.sentAt || new Date().toISOString()
          : existing.sentAt

      let updated: NotificationRecord
      if (!pool) {
        const idx = memoryNotifications.findIndex((n) => n.id === id)
        if (idx === -1) {
          sendJson(res, 404, { error: 'Notification not found' })
          return
        }
        updated = { ...memoryNotifications[idx], delivery, sentAt }
        memoryNotifications[idx] = updated
        sendJson(res, 200, { notification: updated, issuedCouponCode: null, storage: 'memory' })
        return
      }
      try {
        const upd = await query(
          `UPDATE public.notifications
           SET delivery = $1::jsonb, sent_at = COALESCE($2, sent_at)
           WHERE id = $3
           RETURNING *`,
          [JSON.stringify(delivery), delivery.email.status === 'sent' ? sentAt : null, id]
        )
        if (!upd.rows[0]) {
          sendJson(res, 404, { error: 'Notification not found' })
          return
        }
        updated = mapNotificationRow(upd.rows[0] as Record<string, unknown>)
        sendJson(res, 200, { notification: updated, issuedCouponCode: null, storage: 'neon' })
      } catch (err) {
        console.error('[api/loyalty?resource=notifications] resend failed:', err)
        sendJson(res, 502, { error: 'Could not resend the notification email' })
      }
      return
    }

    const nextStatus: NotificationStatus = action === 'approve' ? 'approved' : 'rejected'
    const reviewedAt = new Date().toISOString()
    const reviewedBy = auth.user.email || 'admin'

    let current: NotificationRecord | null = null
    if (!pool) {
      const idx = memoryNotifications.findIndex((n) => n.id === id)
      if (idx === -1) {
        sendJson(res, 404, { error: 'Notification not found' })
        return
      }
      memoryNotifications[idx] = {
        ...memoryNotifications[idx],
        status: nextStatus,
        reviewedAt,
        reviewedBy
      }
      current = memoryNotifications[idx]
    } else {
      try {
        const upd = await query(
          `UPDATE public.notifications
           SET status = $1, reviewed_at = $2, reviewed_by = $3
           WHERE id = $4
           RETURNING *`,
          [nextStatus, reviewedAt, reviewedBy, id]
        )
        if (!upd.rowCount) {
          sendJson(res, 404, { error: 'Notification not found' })
          return
        }
        current = mapNotificationRow(upd.rows[0] as Record<string, unknown>)
      } catch (err) {
        console.error('[api/loyalty?resource=notifications] PATCH failed:', err)
        sendJson(res, 502, { error: 'Could not update notification status' })
        return
      }
    }
    if (!current) {
      sendJson(res, 404, { error: 'Notification not found' })
      return
    }

    /* Only issue the personal reward coupon once the admin explicitly approves it. */
    let issuedCouponCode: string | null = null
    if (nextStatus === 'approved' && current.type === 'reward') {
      const rewardMeta = current.metadata.reward as Partial<Reward> | undefined
      if (rewardMeta?.code && rewardMeta.value && rewardMeta.expiresAt) {
        if (pool) {
          await query(
            `INSERT INTO public.coupons
               (id, code, discount_type, discount_value, min_order, max_discount, max_uses, used_count,
                expires_at, is_active, created_at)
             VALUES ($1, $2, 'percent', $3, $4, $5, 1, 0, $6, true, now())
             ON CONFLICT (code) DO UPDATE SET is_active = true`,
            [
              crypto.randomUUID(),
              String(rewardMeta.code).toUpperCase(),
              Number(rewardMeta.value),
              Number(rewardMeta.minOrder ?? 0),
              rewardMeta.maxDiscount != null ? Number(rewardMeta.maxDiscount) : null,
              String(rewardMeta.expiresAt)
            ]
          )
        } else {
          memoryRewards.set(String(rewardMeta.code).toUpperCase(), {
            expiresAt: String(rewardMeta.expiresAt),
            used: false
          })
        }
        issuedCouponCode = String(rewardMeta.code).toUpperCase()
      }
    }

    /* Approval makes the message visible in-app; email is sent when possible. */
    if (nextStatus === 'approved') {
      const delivery = await attemptNotificationDelivery({
        audience: current.audience,
        recipientEmail: current.recipientEmail,
        recipientName: current.recipientName,
        title: current.title,
        message: current.message,
        metadata: current.metadata
      })
      const sentAt =
        delivery.email.status === 'sent' ? delivery.email.sentAt || new Date().toISOString() : null
      let stored = false
      if (pool) {
        try {
          const updDelivery = await query(
            `UPDATE public.notifications
             SET delivery = $1::jsonb, sent_at = $2
             WHERE id = $3
             RETURNING *`,
            [JSON.stringify(delivery), sentAt, id]
          )
          if (updDelivery.rows[0]) {
            current = mapNotificationRow(updDelivery.rows[0] as Record<string, unknown>)
            stored = true
          }
        } catch (err) {
          console.error('[api/loyalty?resource=notifications] delivery save failed:', err)
        }
      } else {
        const idx = memoryNotifications.findIndex((n) => n.id === id)
        if (idx !== -1) {
          memoryNotifications[idx] = { ...memoryNotifications[idx], delivery, sentAt }
          current = memoryNotifications[idx]
          stored = true
        }
      }
      if (!stored) current = { ...current, delivery, sentAt }
    }

    sendJson(res, 200, {
      notification: current,
      issuedCouponCode,
      storage: pool ? 'neon' : 'memory'
    })
    return
  }

  if (req.method === 'DELETE') {
    const id = url.searchParams.get('id')
    if (!id) {
      sendJson(res, 400, { error: 'Notification id is required' })
      return
    }
    if (!pool) {
      const idx = memoryNotifications.findIndex((n) => n.id === id)
      if (idx === -1) {
        sendJson(res, 404, { error: 'Notification not found' })
        return
      }
      memoryNotifications.splice(idx, 1)
      sendJson(res, 200, { ok: true, storage: 'memory' })
      return
    }
    try {
      await query('DELETE FROM public.notifications WHERE id = $1', [id])
      sendJson(res, 200, { ok: true, storage: 'neon' })
    } catch (err) {
      console.error('[api/loyalty?resource=notifications] DELETE failed:', err)
      sendJson(res, 502, { error: 'Could not delete notification' })
    }
    return
  }

  sendJson(res, 405, { error: 'Method not allowed' })
}

function phoneKey(raw?: string | null): string {
  return (raw || '').replace(/\D/g, '').slice(-10)
}

function startOfWeekUTC(now: Date): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const daysSinceMonday = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - daysSinceMonday)
  return d
}

function startOfMonthUTC(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}

function periodWindow(period: Period, now: Date): { start: Date; bucket: string } {
  const start = period === 'weekly' ? startOfWeekUTC(now) : startOfMonthUTC(now)
  const yy = String(start.getUTCFullYear()).slice(-2)
  const mm = String(start.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(start.getUTCDate()).padStart(2, '0')
  return { start, bucket: period === 'weekly' ? `${yy}${mm}${dd}` : `${yy}${mm}` }
}

function hashOwner(prefix: string, bucket: string, owner: string): string {
  return crypto
    .createHash('sha256')
    .update(`fl-loyalty-v1:${prefix}:${bucket}:${owner}`)
    .digest('hex')
    .slice(0, 6)
    .toUpperCase()
}

function rewardCodeFor(
  tier: TierKey,
  period: Period,
  bucket: string,
  email?: string | null,
  phone?: string | null
): string | null {
  const owner = (email || '').trim().toLowerCase() || phoneKey(phone)
  if (!owner) return null
  const prefix = `${TIERS[tier].prefix}${PERIOD_CONFIG[period].letter}`
  return `${prefix}-${bucket}-${hashOwner(prefix, bucket, owner)}`
}

function tierForRank(rank: number | null): TierKey | null {
  if (!rank) return null
  if (rank <= 5) return 'top5'
  if (rank <= 10) return 'top10'
  return null
}

function maskName(name: string): string {
  const clean = (name || '').trim().replace(/\s+/g, ' ')
  if (!clean) return 'Customer'
  if (clean.includes('@')) {
    const [user, domain] = clean.split('@')
    return `${user.slice(0, 2)}***@${domain}`
  }
  if (/^\+?\d[\d\s-]{5,}$/.test(clean)) {
    return `******${clean.replace(/\D/g, '').slice(-4)}`
  }
  const parts = clean.split(' ')
  if (parts.length === 1) return `${parts[0].slice(0, 2)}***`
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`
}

function decodeTokenSafe(req: ApiRequest): Record<string, unknown> | null {
  const token = getBearerToken(req)
  if (!token) return null
  try {
    return verifyToken(token)
  } catch {
    return null
  }
}

async function loadProfile(decoded: Record<string, unknown>): Promise<AuthProfile | null> {
  const id = String(decoded.sub || decoded.id || '')
  const tokenEmail = String(decoded.email || '').trim().toLowerCase()
  const tokenRole = String(decoded.role || 'customer')
  if (!id && !tokenEmail) return null
  if (pool) {
    const res = await query(
      `SELECT id::text AS id, email, full_name, phone, role
       FROM public.profiles
       WHERE id::text = $1 OR lower(email) = $2
       LIMIT 1`,
      [id, tokenEmail]
    )
    const row = res.rows[0] as Record<string, unknown> | undefined
    if (row) {
      return {
        id: String(row.id ?? id),
        role: String(row.role ?? tokenRole),
        email: String(row.email ?? tokenEmail).trim().toLowerCase(),
        phone: String(row.phone ?? ''),
        fullName: String(row.full_name ?? '')
      }
    }
  }
  return { id, role: tokenRole, email: tokenEmail, phone: '', fullName: '' }
}

async function fetchRankedBuyers(since: string): Promise<RankedBuyer[]> {
  const res = await query(
    `WITH buyers AS (
       SELECT
         lower(
           COALESCE(
             NULLIF(trim(email), ''),
             NULLIF(right(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10), ''),
             NULLIF(trim(customer_name), ''),
             'unknown'
           )
         ) AS buyer_key,
         MAX(customer_name) AS name,
         MAX(NULLIF(trim(email), '')) AS email,
         MAX(right(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10)) AS phone,
         COUNT(*)::int AS orders,
         COALESCE(SUM(total), 0)::numeric AS spent
       FROM public.orders
       WHERE created_at >= $1
         AND lower(COALESCE(status, '')) NOT IN ('cancelled', 'refunded')
         AND COALESCE(total, 0) > 0
       GROUP BY 1
     ), ranked AS (
       SELECT buyer_key, name, email, phone, orders, spent,
              RANK() OVER (ORDER BY spent DESC, orders DESC, buyer_key ASC) AS rank_no
       FROM buyers
     )
     SELECT buyer_key, name, email, phone, orders, spent, rank_no
     FROM ranked
     ORDER BY rank_no ASC
     LIMIT 1000`,
    [since]
  )
  return (res.rows as Array<Record<string, unknown>>).map((row) => ({
    buyerKey: String(row.buyer_key ?? ''),
    name: String(row.name ?? ''),
    email: String(row.email ?? '').trim().toLowerCase(),
    phone: String(row.phone ?? ''),
    orders: Number(row.orders ?? 0),
    spent: Number(row.spent ?? 0),
    rank: Number(row.rank_no ?? 0)
  }))
}

function mapPublicCouponRow(row: Record<string, unknown>): PublicCoupon {
  return {
    code: String(row.code ?? ''),
    type: row.type === 'fixed' ? 'fixed' : 'percentage',
    value: Number(row.value ?? 0),
    minOrder: Number(row.minOrder ?? 0),
    maxDiscount: row.maxDiscount != null ? Number(row.maxDiscount) : null,
    expiresAt: row.expiresAt != null ? new Date(String(row.expiresAt)).toISOString() : null,
    eligibility: row.eligibility === 'criteria' ? 'criteria' : 'general',
    minItems: Number(row.minItems ?? 0),
    ruleOptions: normalizeRuleOptions(row.ruleOptions),
    customRule: row.customRule != null ? String(row.customRule) : null
  }
}

function isPubliclyVisible(coupon: PublicCoupon, ctx?: CouponCartContext | null): boolean {
  if (!isCriteriaCoupon(coupon)) return true
  if (!ctx) return false
  return meetsCouponCriteria(coupon, ctx)
}

async function listPublicCoupons(
  ctx?: CouponCartContext | null,
  includeAllCriteria = false
): Promise<PublicCoupon[]> {
  if (!pool) return []
  await ensureCouponColumns().catch(() => undefined)
  let rows: Array<Record<string, unknown>>
  try {
    const res = await query(
      `SELECT code, discount_type AS type, discount_value AS value, min_order AS "minOrder",
              max_discount AS "maxDiscount", expires_at AS "expiresAt",
              COALESCE(eligibility, 'general') AS eligibility,
              COALESCE(min_items, 0) AS "minItems",
              COALESCE(rule_options, '{}'::text[]) AS "ruleOptions",
              custom_rule AS "customRule"
       FROM public.coupons
       WHERE is_active = true
         AND code NOT LIKE 'FLT%'
         AND (expires_at IS NULL OR expires_at > now())
         AND (max_uses IS NULL OR used_count < max_uses)
       ORDER BY created_at DESC
       LIMIT 20`
    )
    rows = res.rows as Array<Record<string, unknown>>
  } catch (err) {
    if ((err as { code?: string }).code !== '42703') throw err
    const res = await query(
      `SELECT code, discount_type AS type, discount_value AS value, min_order AS "minOrder",
              max_discount AS "maxDiscount", expires_at AS "expiresAt"
       FROM public.coupons
       WHERE is_active = true
         AND code NOT LIKE 'FLT%'
         AND (expires_at IS NULL OR expires_at > now())
         AND (max_uses IS NULL OR used_count < max_uses)
       ORDER BY created_at DESC
       LIMIT 20`
    )
    rows = res.rows as Array<Record<string, unknown>>
  }
  const coupons = rows.map(mapPublicCouponRow)
  if (includeAllCriteria) return coupons
  return coupons.filter((c) => isPubliclyVisible(c, ctx))
}

async function findPublicCoupon(
  rawCode: string,
  ctx?: CouponCartContext | null
): Promise<PublicCoupon | null> {
  const code = rawCode.trim().toUpperCase()
  if (!pool || !/^[A-Z0-9_-]{2,40}$/.test(code) || code.startsWith('FLT')) return null
  await ensureCouponColumns().catch(() => undefined)
  let rows: Array<Record<string, unknown>>
  try {
    const res = await query(
      `SELECT code, discount_type AS type, discount_value AS value, min_order AS "minOrder",
              max_discount AS "maxDiscount", expires_at AS "expiresAt",
              COALESCE(eligibility, 'general') AS eligibility,
              COALESCE(min_items, 0) AS "minItems",
              COALESCE(rule_options, '{}'::text[]) AS "ruleOptions",
              custom_rule AS "customRule"
       FROM public.coupons
       WHERE code = $1 AND is_active = true
         AND (expires_at IS NULL OR expires_at > now())
         AND (max_uses IS NULL OR used_count < max_uses)
       LIMIT 1`,
      [code]
    )
    rows = res.rows as Array<Record<string, unknown>>
  } catch (err) {
    if ((err as { code?: string }).code !== '42703') throw err
    const res = await query(
      `SELECT code, discount_type AS type, discount_value AS value, min_order AS "minOrder",
              max_discount AS "maxDiscount", expires_at AS "expiresAt"
       FROM public.coupons
       WHERE code = $1 AND is_active = true
         AND (expires_at IS NULL OR expires_at > now())
         AND (max_uses IS NULL OR used_count < max_uses)
       LIMIT 1`,
      [code]
    )
    rows = res.rows as Array<Record<string, unknown>>
  }
  const row = rows[0]
  if (!row) return null
  const coupon = mapPublicCouponRow({ ...row, code: row.code ?? code })
  if (!isPubliclyVisible(coupon, ctx)) return null
  return coupon
}

function buildSuggestedReward(
  tier: TierKey,
  period: Period,
  bucket: string,
  now: Date,
  email: string,
  phone: string
): Reward | null {
  const code = rewardCodeFor(tier, period, bucket, email, phone)
  if (!code) return null
  const cfg = TIERS[tier]
  const expiresAt = new Date(
    now.getTime() + PERIOD_CONFIG[period].validDays * 24 * 60 * 60 * 1000
  ).toISOString()
  return {
    code,
    label: cfg.label,
    type: 'percentage',
    value: cfg.value,
    maxDiscount: cfg.maxDiscount,
    minOrder: cfg.minOrder,
    expiresAt,
    used: false,
    period
  }
}

/** Read-only lookup: only returns a reward coupon if the admin has already approved & issued it. */
async function lookupIssuedRewardCoupon(
  tier: TierKey,
  period: Period,
  bucket: string,
  now: Date,
  email: string,
  phone: string
): Promise<Reward | null> {
  const suggested = buildSuggestedReward(tier, period, bucket, now, email, phone)
  if (!suggested) return null

  if (pool) {
    const res = await query(
      `SELECT expires_at, max_uses, used_count, is_active
       FROM public.coupons WHERE code = $1`,
      [suggested.code]
    )
    const row = res.rows[0] as Record<string, unknown> | undefined
    if (!row || row.is_active === false) return null
    const used = row.max_uses != null && Number(row.used_count ?? 0) >= Number(row.max_uses)
    const storedExpiry =
      row.expires_at != null ? new Date(String(row.expires_at)).toISOString() : suggested.expiresAt
    return {
      ...suggested,
      expiresAt: storedExpiry,
      used
    }
  }

  const mem = memoryRewards.get(suggested.code)
  if (!mem) return null
  return { ...suggested, expiresAt: mem.expiresAt, used: mem.used }
}

function findBuyer(buyers: RankedBuyer[], email: string, phone: string): RankedBuyer | null {
  const em = email.trim().toLowerCase()
  const ph = phoneKey(phone)
  if (em) {
    const byEmail = buyers.find((b) => b.email && b.email.toLowerCase() === em)
    if (byEmail) return byEmail
  }
  if (ph) {
    const byPhone = buyers.find((b) => b.phone && b.phone.slice(-10) === ph && !b.email)
    if (byPhone) return byPhone
  }
  return null
}

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = clientIp(req)
  const { allowed } = rateLimit(ip, { limit: 120, windowMs: 60_000 })
  if (!allowed) {
    sendJson(res, 429, { error: 'Too many requests. Try again later.' })
    return
  }

  const url = new URL(req.url || '/', 'http://localhost')

  if (url.searchParams.get('resource') === 'notifications') {
    await handleNotifications(req, res)
    return
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }
  const periodParam = url.searchParams.get('period')
  const period: Period = periodParam === 'monthly' ? 'monthly' : 'weekly'
  const limit: 5 | 10 = url.searchParams.get('limit') === '5' ? 5 : 10
  const adminView = url.searchParams.get('view') === 'admin'
  const codeParam = (url.searchParams.get('code') || '').trim().toUpperCase()

  if (adminView) {
    const auth = requireAdmin(req)
    if (!auth.ok) {
      const err = auth as { ok: false, status: number; error: string }
      sendJson(res, err.status, { error: err.error })
      return
    }
  }

  const now = new Date()
  const { start, bucket } = periodWindow(period, now)
  const hasCouponContext = url.searchParams.has('subtotal') || url.searchParams.has('items')
  const subtotalParam = Number(url.searchParams.get('subtotal'))
  const itemsParam = Number(url.searchParams.get('items'))
  const couponContext: CouponCartContext | null = hasCouponContext
    ? {
        subtotal: Number.isFinite(subtotalParam) ? Math.max(0, subtotalParam) : 0,
        itemCount: Number.isFinite(itemsParam) ? Math.max(0, Math.floor(itemsParam)) : 0
      }
    : null

  try {
    const buyers = pool ? await fetchRankedBuyers(start.toISOString()) : []
    const publicCoupons = await listPublicCoupons(couponContext, adminView)
    const lookup = codeParam ? await findPublicCoupon(codeParam, couponContext) : null
    const threshold5 = buyers.length >= 5 ? buyers[4].spent : null
    const threshold10 = buyers.length >= 10 ? buyers[9].spent : null

    if (adminView) {
      const top = buyers.slice(0, limit)
      const allNotifs = await loadAllNotifications().catch(() => [])
      const statusByCode = new Map<string, NotificationStatus>()
      for (const n of allNotifs) {
        const rewardMeta = n.metadata.reward as { code?: string } | undefined
        if (rewardMeta?.code) statusByCode.set(rewardMeta.code.toUpperCase(), n.status)
      }
      const topCustomers = []
      for (const b of top) {
        const tier = tierForRank(b.rank)
        const suggestedReward = tier
          ? buildSuggestedReward(tier, period, bucket, now, b.email, b.phone)
          : null
        const reward = tier
          ? await lookupIssuedRewardCoupon(tier, period, bucket, now, b.email, b.phone)
          : null
        const notificationStatus = suggestedReward
          ? statusByCode.get(suggestedReward.code.toUpperCase()) ?? null
          : null
        topCustomers.push({
          rank: b.rank,
          name: b.name || b.email || 'Customer',
          email: b.email,
          phone: b.phone,
          orders: b.orders,
          totalSpent: b.spent,
          tier,
          reward,
          suggestedReward,
          notificationStatus
        })
      }
      sendJson(res, 200, {
        period,
        limit,
        windowStart: start.toISOString(),
        generatedAt: now.toISOString(),
        topCustomers,
        top5Cutoff: threshold5,
        top10Cutoff: threshold10,
        coupons: publicCoupons,
        currentUser: null,
        signedIn: false,
        adminView: true,
        storage: pool ? 'neon' : 'memory'
      })
      return
    }

    const decoded = decodeTokenSafe(req)
    const profile = decoded ? await loadProfile(decoded) : null
    const found =
      profile && buyers.length > 0 ? findBuyer(buyers, profile.email, profile.phone) : null

    let reward: Reward | null = null
    if (profile) {
      const tier = tierForRank(found?.rank ?? null)
      if (tier) {
        /* Only expose reward coupons after explicit admin approval in the Notifications panel. */
        reward = await lookupIssuedRewardCoupon(tier, period, bucket, now, profile.email, profile.phone)
      }
    }

    const mySpent = found?.spent ?? 0
    const rank = found?.rank ?? null
    const extraFor = (threshold: number | null, position: number): number | null => {
      if (rank != null && rank <= position) return 0
      if (threshold == null) return 0
      return Math.max(0, Math.ceil(threshold - mySpent + 1))
    }

    const topCustomers = buyers.slice(0, limit).map((b) => ({
      rank: b.rank,
      name: maskName(b.name || b.email || b.phone),
      orders: b.orders,
      totalSpent: b.spent,
      isCurrentUser: Boolean(found && b.buyerKey === found.buyerKey)
    }))

    sendJson(res, 200, {
      period,
      limit,
      windowStart: start.toISOString(),
      generatedAt: now.toISOString(),
      topCustomers,
      top5Cutoff: threshold5,
      top10Cutoff: threshold10,
      coupons: publicCoupons,
      lookup,
      signedIn: Boolean(profile),
      currentUser: profile
        ? {
            rank,
            orders: found?.orders ?? 0,
            totalSpent: mySpent,
            tier: tierForRank(rank),
            qualified: Boolean(reward && !reward.used),
            reward,
            toTop5: extraFor(threshold5, 5),
            toTop10: extraFor(threshold10, 10)
          }
        : null,
      adminView: false,
      storage: pool ? 'neon' : 'memory'
    })
  } catch (err) {
    console.error('[api/loyalty] failed:', err)
    sendJson(res, 502, { error: 'Could not load the discount zone right now' })
  }
}

/* Exposed for parity checks; the orders API has the matching verification. */
export const LOYALTY_CODE_PATTERN = LOYALTY_CODE_RE

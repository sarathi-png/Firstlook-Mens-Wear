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
import {
  sendJson,
  handleCorsPreflight,
  rateLimit,
  clientIp,
  getBearerToken,
  verifyToken,
  requireAdmin,
  type ApiRequest
} from './_utils.js'
import { pool, query } from './_db.js'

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

async function listPublicCoupons(): Promise<PublicCoupon[]> {
  if (!pool) return []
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
  return (res.rows as Array<Record<string, unknown>>).map((row) => ({
    code: String(row.code ?? ''),
    type: row.type === 'fixed' ? 'fixed' : 'percentage',
    value: Number(row.value ?? 0),
    minOrder: Number(row.minOrder ?? 0),
    maxDiscount: row.maxDiscount != null ? Number(row.maxDiscount) : null,
    expiresAt: row.expiresAt != null ? new Date(String(row.expiresAt)).toISOString() : null
  }))
}

async function findPublicCoupon(rawCode: string): Promise<PublicCoupon | null> {
  const code = rawCode.trim().toUpperCase()
  if (!pool || !/^[A-Z0-9_-]{2,40}$/.test(code) || code.startsWith('FLT')) return null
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
  const row = res.rows[0] as Record<string, unknown> | undefined
  if (!row) return null
  return {
    code: String(row.code ?? code),
    type: row.type === 'fixed' ? 'fixed' : 'percentage',
    value: Number(row.value ?? 0),
    minOrder: Number(row.minOrder ?? 0),
    maxDiscount: row.maxDiscount != null ? Number(row.maxDiscount) : null,
    expiresAt: row.expiresAt != null ? new Date(String(row.expiresAt)).toISOString() : null
  }
}

async function ensureRewardCoupon(
  tier: TierKey,
  period: Period,
  bucket: string,
  now: Date,
  email: string,
  phone: string
): Promise<Reward | null> {
  const code = rewardCodeFor(tier, period, bucket, email, phone)
  if (!code) return null
  const cfg = TIERS[tier]
  const expiresAt = new Date(
    now.getTime() + PERIOD_CONFIG[period].validDays * 24 * 60 * 60 * 1000
  ).toISOString()

  if (pool) {
    await query(
      `INSERT INTO public.coupons
         (id, code, discount_type, discount_value, min_order, max_discount, max_uses, used_count,
          expires_at, is_active, created_at)
       VALUES ($1, $2, 'percent', $3, $4, $5, 1, 0, $6, true, now())
       ON CONFLICT (code) DO NOTHING`,
      [crypto.randomUUID(), code, cfg.value, cfg.minOrder, cfg.maxDiscount, expiresAt]
    )
    const res = await query(
      `SELECT expires_at, max_uses, used_count, is_active
       FROM public.coupons WHERE code = $1`,
      [code]
    )
    const row = res.rows[0] as Record<string, unknown> | undefined
    if (!row || row.is_active === false) return null
    const used = row.max_uses != null && Number(row.used_count ?? 0) >= Number(row.max_uses)
    const storedExpiry =
      row.expires_at != null ? new Date(String(row.expires_at)).toISOString() : expiresAt
    return {
      code,
      label: cfg.label,
      type: 'percentage',
      value: cfg.value,
      maxDiscount: cfg.maxDiscount,
      minOrder: cfg.minOrder,
      expiresAt: storedExpiry,
      used,
      period
    }
  }

  let mem = memoryRewards.get(code)
  if (!mem) {
    mem = { expiresAt, used: false }
    memoryRewards.set(code, mem)
  }
  return {
    code,
    label: cfg.label,
    type: 'percentage',
    value: cfg.value,
    maxDiscount: cfg.maxDiscount,
    minOrder: cfg.minOrder,
    expiresAt: mem.expiresAt,
    used: mem.used,
    period
  }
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

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  const url = new URL(req.url || '/', 'http://localhost')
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

  try {
    const buyers = pool ? await fetchRankedBuyers(start.toISOString()) : []
    const publicCoupons = await listPublicCoupons()
    const lookup = codeParam ? await findPublicCoupon(codeParam) : null
    const threshold5 = buyers.length >= 5 ? buyers[4].spent : null
    const threshold10 = buyers.length >= 10 ? buyers[9].spent : null

    if (adminView) {
      const top = buyers.slice(0, limit)
      const topCustomers = []
      for (const b of top) {
        const tier = tierForRank(b.rank)
        const reward = tier
          ? await ensureRewardCoupon(tier, period, bucket, now, b.email, b.phone)
          : null
        topCustomers.push({
          rank: b.rank,
          name: b.name || b.email || 'Customer',
          email: b.email,
          phone: b.phone,
          orders: b.orders,
          totalSpent: b.spent,
          reward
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
        reward = await ensureRewardCoupon(tier, period, bucket, now, profile.email, profile.phone)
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

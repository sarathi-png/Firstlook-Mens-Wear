/**
 * Coupon / reward discount maths shared by the bag, checkout and tests.
 * The server re-computes the discount authoritatively inside the order
 * transaction, so this helper only mirrors the same rules for the estimate.
 */

export type CouponEligibility = 'general' | 'criteria'

export const COUPON_RULE_OPTIONS = [
  { key: 'spend_above_2000', label: 'Cart total above ₹2,000' },
  { key: 'spend_above_5000', label: 'Cart total above ₹5,000' },
  { key: 'items_above_5', label: 'More than 5 products in bag' },
  { key: 'items_above_10', label: 'More than 10 products in bag' }
] as const

export type CouponRuleKey = (typeof COUPON_RULE_OPTIONS)[number]['key']

const RULE_KEYS = COUPON_RULE_OPTIONS.map((r) => r.key) as CouponRuleKey[]

export function normalizeRuleOptions(raw: unknown): CouponRuleKey[] {
  const list = Array.isArray(raw) ? raw : []
  return RULE_KEYS.filter((key) => list.includes(key))
}

export function ruleLabel(key: string): string {
  return COUPON_RULE_OPTIONS.find((r) => r.key === key)?.label || key
}

export function couponRuleLabels(coupon: { ruleOptions?: string[] | null }): string[] {
  return normalizeRuleOptions(coupon.ruleOptions).map(ruleLabel)
}

export type AppliedCoupon = {
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrder: number
  maxDiscount?: number | null
  expiresAt?: string | null
  /** Personal FLT reward coupon tied to the signed-in customer's account. */
  isReward?: boolean
  /** 'general' = open to all customers, 'criteria' = only shown/applicable once rules are met. */
  eligibility?: CouponEligibility
  minItems?: number
  ruleOptions?: string[]
  customRule?: string | null
}

export type DiscountResult =
  | { ok: true; discount: number; code: string }
  | { ok: false; discount: 0; code: string; reason: string }

export const APPLIED_COUPON_KEY = 'fl_applied_coupon'

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase()
}

/**
 * Checks whether a cart meets every enforced coupon criterion: minimum spend,
 * minimum product count and the selected predefined rule options.
 */
export function meetsCouponCriteria(
  coupon: Pick<AppliedCoupon, 'minOrder' | 'minItems' | 'ruleOptions'>,
  ctx: { subtotal: number; itemCount: number }
): boolean {
  const subtotal = Math.max(0, Number(ctx.subtotal) || 0)
  const itemCount = Math.max(0, Number(ctx.itemCount) || 0)
  if (subtotal < Number(coupon.minOrder || 0)) return false
  if (itemCount < Number(coupon.minItems || 0)) return false
  for (const rule of normalizeRuleOptions(coupon.ruleOptions)) {
    if (rule === 'spend_above_2000' && !(subtotal > 2000)) return false
    if (rule === 'spend_above_5000' && !(subtotal > 5000)) return false
    if (rule === 'items_above_5' && !(itemCount > 5)) return false
    if (rule === 'items_above_10' && !(itemCount > 10)) return false
  }
  return true
}

function criteriaReason(coupon: AppliedCoupon, subtotal: number, itemCount: number): string | null {
  const code = normalizeCode(coupon.code)
  const minOrder = Number(coupon.minOrder || 0)
  if (subtotal < minOrder) {
    return `Add ₹${(minOrder - subtotal).toLocaleString('en-IN')} more to use ${code} (min order ₹${minOrder.toLocaleString('en-IN')}).`
  }
  const minItems = Number(coupon.minItems || 0)
  if (itemCount < minItems) {
    const need = minItems - itemCount
    return `Add ${need} more product${need === 1 ? '' : 's'} to use ${code} (minimum ${minItems} products).`
  }
  for (const rule of normalizeRuleOptions(coupon.ruleOptions)) {
    if (rule === 'spend_above_2000' && !(subtotal > 2000)) {
      return `${code} needs a cart total above ₹2,000. Add ₹${(2001 - subtotal).toLocaleString('en-IN')} more.`
    }
    if (rule === 'spend_above_5000' && !(subtotal > 5000)) {
      return `${code} needs a cart total above ₹5,000. Add ₹${(5001 - subtotal).toLocaleString('en-IN')} more.`
    }
    if (rule === 'items_above_5' && !(itemCount > 5)) {
      const need = 6 - itemCount
      return `${code} needs more than 5 products in your bag. Add ${need} more product${need === 1 ? '' : 's'}.`
    }
    if (rule === 'items_above_10' && !(itemCount > 10)) {
      const need = 11 - itemCount
      return `${code} needs more than 10 products in your bag. Add ${need} more product${need === 1 ? '' : 's'}.`
    }
  }
  return null
}

export function computeCouponDiscount(
  subtotal: number,
  coupon: AppliedCoupon,
  itemCount = 0
): DiscountResult {
  const code = normalizeCode(coupon.code)
  const safeSubtotal = Math.max(0, Number.isFinite(subtotal) ? subtotal : 0)
  const safeItems = Math.max(0, Math.floor(Number(itemCount) || 0))
  const value = Number(coupon.value)
  if (!code) return { ok: false, discount: 0, code, reason: 'Enter a coupon code.' }
  if (!Number.isFinite(value) || value <= 0) {
    return { ok: false, discount: 0, code, reason: 'This coupon is invalid.' }
  }
  if (coupon.expiresAt) {
    const expiry = new Date(coupon.expiresAt).getTime()
    if (Number.isFinite(expiry) && expiry < Date.now()) {
      return { ok: false, discount: 0, code, reason: `This coupon has expired.` }
    }
  }
  const reason = criteriaReason(coupon, safeSubtotal, safeItems)
  if (reason) {
    return { ok: false, discount: 0, code, reason }
  }
  let discount = coupon.type === 'fixed' ? Math.round(value) : Math.round((safeSubtotal * value) / 100)
  if (coupon.maxDiscount != null && Number.isFinite(Number(coupon.maxDiscount))) {
    discount = Math.min(discount, Number(coupon.maxDiscount))
  }
  discount = Math.max(0, Math.min(discount, safeSubtotal))
  return { ok: true, discount, code }
}

export function describeCoupon(coupon: {
  type: 'percentage' | 'fixed'
  value: number
  minOrder?: number
  maxDiscount?: number | null
}): string {
  const base = coupon.type === 'fixed' ? `₹${coupon.value} OFF` : `${coupon.value}% OFF`
  const cap =
    coupon.type === 'percentage' && coupon.maxDiscount != null
      ? ` up to ₹${Number(coupon.maxDiscount).toLocaleString('en-IN')}`
      : ''
  const min = coupon.minOrder ? ` on ₹${Number(coupon.minOrder).toLocaleString('en-IN')}+` : ''
  return `${base}${cap}${min}`
}

/** Human-readable criteria summary for admin lists and checkout hints. */
export function describeCouponCriteria(coupon: {
  eligibility?: CouponEligibility | null
  minOrder?: number
  minItems?: number
  ruleOptions?: string[] | null
  customRule?: string | null
}): string[] {
  if (coupon.eligibility !== 'criteria') return []
  const parts: string[] = []
  if (Number(coupon.minOrder) > 0) parts.push(`Min spend ₹${Number(coupon.minOrder).toLocaleString('en-IN')}`)
  if (Number(coupon.minItems) > 0) parts.push(`Min ${Number(coupon.minItems)} products`)
  for (const label of couponRuleLabels(coupon)) parts.push(label)
  if (coupon.customRule?.trim()) parts.push(coupon.customRule.trim())
  return parts
}

export function loadAppliedCoupon(): AppliedCoupon | null {
  try {
    const raw = sessionStorage.getItem(APPLIED_COUPON_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AppliedCoupon> | null
    if (!parsed || typeof parsed.code !== 'string') return null
    if (parsed.type !== 'percentage' && parsed.type !== 'fixed') return null
    const code = normalizeCode(parsed.code)
    if (!code) return null
    const rules = normalizeRuleOptions(parsed.ruleOptions)
    const customRule = typeof parsed.customRule === 'string' && parsed.customRule.trim() ? parsed.customRule.trim() : undefined
    return {
      code,
      type: parsed.type,
      value: Number(parsed.value) || 0,
      minOrder: Number(parsed.minOrder) || 0,
      maxDiscount: parsed.maxDiscount != null ? Number(parsed.maxDiscount) : null,
      expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : null,
      isReward: Boolean(parsed.isReward),
      ...(parsed.eligibility === 'criteria' || parsed.eligibility === 'general'
        ? { eligibility: parsed.eligibility }
        : {}),
      ...(Number(parsed.minItems) > 0 ? { minItems: Math.floor(Number(parsed.minItems)) } : {}),
      ...(rules.length > 0 ? { ruleOptions: rules } : {}),
      ...(customRule ? { customRule } : {})
    }
  } catch {
    return null
  }
}

export function saveAppliedCoupon(coupon: AppliedCoupon | null): void {
  try {
    if (!coupon) {
      sessionStorage.removeItem(APPLIED_COUPON_KEY)
      return
    }
    sessionStorage.setItem(APPLIED_COUPON_KEY, JSON.stringify({ ...coupon, code: normalizeCode(coupon.code) }))
  } catch {
    /* storage unavailable */
  }
}

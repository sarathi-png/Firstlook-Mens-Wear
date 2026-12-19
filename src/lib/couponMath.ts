/**
 * Coupon / reward discount maths shared by the bag, checkout and tests.
 * The server re-computes the discount authoritatively inside the order
 * transaction, so this helper only mirrors the same rules for the estimate.
 */

export type AppliedCoupon = {
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrder: number
  maxDiscount?: number | null
  expiresAt?: string | null
  /** Personal FLT reward coupon tied to the signed-in customer's account. */
  isReward?: boolean
}

export type DiscountResult =
  | { ok: true; discount: number; code: string }
  | { ok: false; discount: 0; code: string; reason: string }

export const DELIVERY_FEE = 99
export const APPLIED_COUPON_KEY = 'fl_applied_coupon'

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase()
}

export function computeCouponDiscount(subtotal: number, coupon: AppliedCoupon): DiscountResult {
  const code = normalizeCode(coupon.code)
  const safeSubtotal = Math.max(0, Number.isFinite(subtotal) ? subtotal : 0)
  const value = Number(coupon.value)
  const minOrder = Number(coupon.minOrder || 0)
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
  if (safeSubtotal < minOrder) {
    return {
      ok: false,
      discount: 0,
      code,
      reason: `Add ₹${(minOrder - safeSubtotal).toLocaleString('en-IN')} more to use ${code} (min order ₹${minOrder.toLocaleString('en-IN')}).`
    }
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

export function loadAppliedCoupon(): AppliedCoupon | null {
  try {
    const raw = sessionStorage.getItem(APPLIED_COUPON_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AppliedCoupon> | null
    if (!parsed || typeof parsed.code !== 'string') return null
    if (parsed.type !== 'percentage' && parsed.type !== 'fixed') return null
    const code = normalizeCode(parsed.code)
    if (!code) return null
    return {
      code,
      type: parsed.type,
      value: Number(parsed.value) || 0,
      minOrder: Number(parsed.minOrder) || 0,
      maxDiscount: parsed.maxDiscount != null ? Number(parsed.maxDiscount) : null,
      expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : null,
      isReward: Boolean(parsed.isReward)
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

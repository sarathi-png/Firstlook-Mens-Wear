import { describe, expect, it, beforeEach } from 'vitest'
import {
  APPLIED_COUPON_KEY,
  computeCouponDiscount,
  describeCoupon,
  describeCouponCriteria,
  loadAppliedCoupon,
  meetsCouponCriteria,
  normalizeCode,
  saveAppliedCoupon
} from './couponMath'

describe('coupon discount maths', () => {
  it('computes percentage discounts rounded to the rupee', () => {
    const res = computeCouponDiscount(1499, {
      code: 'welcome10',
      type: 'percentage',
      value: 10,
      minOrder: 0
    })
    expect(res).toEqual({ ok: true, discount: 150, code: 'WELCOME10' })
  })

  it('caps percentage discounts at maxDiscount', () => {
    const res = computeCouponDiscount(5000, {
      code: 'FLT5W-261219-ABCDEF',
      type: 'percentage',
      value: 15,
      minOrder: 999,
      maxDiscount: 750
    })
    expect(res.ok && res.discount).toBe(750)
  })

  it('computes fixed discounts without exceeding the subtotal', () => {
    expect(
      computeCouponDiscount(400, {
        code: 'FLAT200',
        type: 'fixed',
        value: 200,
        minOrder: 0
      })
    ).toMatchObject({ ok: true, discount: 200 })
    expect(
      computeCouponDiscount(150, {
        code: 'FLAT500',
        type: 'fixed',
        value: 500,
        minOrder: 0
      })
    ).toMatchObject({ ok: true, discount: 150 })
  })

  it('rejects orders below minOrder with the gap amount', () => {
    const res = computeCouponDiscount(700, {
      code: 'TOP10',
      type: 'percentage',
      value: 10,
      minOrder: 799,
      maxDiscount: 500
    })
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.discount).toBe(0)
      expect(res.reason).toContain('₹99')
      expect(res.reason).toContain('TOP10')
    }
  })

  it('rejects empty, invalid and expired coupons', () => {
    expect(computeCouponDiscount(1000, { code: ' ', type: 'fixed', value: 10, minOrder: 0 }).ok).toBe(false)
    expect(computeCouponDiscount(1000, { code: 'BAD', type: 'percentage', value: 0, minOrder: 0 }).ok).toBe(false)
    expect(
      computeCouponDiscount(1000, {
        code: 'OLD',
        type: 'fixed',
        value: 10,
        minOrder: 0,
        expiresAt: '2000-01-01T00:00:00.000Z'
      }).ok
    ).toBe(false)
  })

  it('describes coupon offers for chips', () => {
    expect(describeCoupon({ type: 'percentage', value: 15, minOrder: 999, maxDiscount: 750 })).toBe(
      '15% OFF up to ₹750 on ₹999+'
    )
    expect(describeCoupon({ type: 'fixed', value: 200, minOrder: 0 })).toBe('₹200 OFF')
  })

  it('normalises codes', () => {
    expect(normalizeCode('  save10 ')).toBe('SAVE10')
  })

  it('enforces criteria coupons: min spend, min products and preset rule options', () => {
    const spendCoupon = {
      code: 'SPEND2000',
      type: 'percentage' as const,
      value: 10,
      minOrder: 0,
      eligibility: 'criteria' as const,
      ruleOptions: ['spend_above_2000']
    }
    expect(computeCouponDiscount(2000, spendCoupon, 3).ok).toBe(false)
    expect(computeCouponDiscount(2001, spendCoupon, 3)).toMatchObject({ ok: true, discount: 200 })
    expect(
      meetsCouponCriteria(spendCoupon, { subtotal: 2001, itemCount: 3 })
    ).toBe(true)

    const itemsCoupon = {
      code: 'TENPLUS',
      type: 'fixed' as const,
      value: 150,
      minOrder: 0,
      eligibility: 'criteria' as const,
      ruleOptions: ['items_above_10']
    }
    const below = computeCouponDiscount(1500, itemsCoupon, 10)
    expect(below.ok).toBe(false)
    if (!below.ok) expect(below.reason).toContain('more than 10 products')
    expect(computeCouponDiscount(1500, itemsCoupon, 11)).toMatchObject({ ok: true, discount: 150 })

    const minItemsCoupon = {
      code: 'BUNDLE3',
      type: 'fixed' as const,
      value: 100,
      minOrder: 0,
      eligibility: 'criteria' as const,
      minItems: 3
    }
    expect(computeCouponDiscount(900, minItemsCoupon, 2).ok).toBe(false)
    expect(computeCouponDiscount(900, minItemsCoupon, 3)).toMatchObject({ ok: true, discount: 100 })
  })

  it('describes eligibility criteria for admin and chips', () => {
    expect(
      describeCouponCriteria({
        eligibility: 'criteria',
        minOrder: 1000,
        minItems: 2,
        ruleOptions: ['spend_above_2000', 'items_above_5'],
        customRule: 'Valid on shirts'
      })
    ).toEqual([
      'Min spend ₹1,000',
      'Min 2 products',
      'Cart total above ₹2,000',
      'More than 5 products in bag',
      'Valid on shirts'
    ])
    expect(describeCouponCriteria({ eligibility: 'general', minOrder: 999 })).toEqual([])
  })

  it('persists eligibility fields across a session', () => {
    sessionStorage.clear()
    const coupon = {
      code: 'TENPLUS',
      type: 'fixed' as const,
      value: 150,
      minOrder: 500,
      eligibility: 'criteria' as const,
      minItems: 10,
      ruleOptions: ['items_above_10'],
      customRule: 'Applies to full-price items'
    }
    saveAppliedCoupon(coupon)
    expect(loadAppliedCoupon()).toMatchObject(coupon)
  })
})

describe('applied coupon persistence', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('round-trips through sessionStorage', () => {
    const offer = {
      code: 'flt5w-261219-abcdef',
      type: 'percentage' as const,
      value: 15,
      minOrder: 999,
      maxDiscount: 750,
      expiresAt: '2027-01-01T00:00:00.000Z',
      isReward: true
    }
    saveAppliedCoupon(offer)
    expect(loadAppliedCoupon()).toEqual({ ...offer, code: 'FLT5W-261219-ABCDEF' })
    saveAppliedCoupon(null)
    expect(sessionStorage.getItem(APPLIED_COUPON_KEY)).toBeNull()
    expect(loadAppliedCoupon()).toBeNull()
  })

  it('ignores corrupt stored values', () => {
    sessionStorage.setItem(APPLIED_COUPON_KEY, '{not json')
    expect(loadAppliedCoupon()).toBeNull()
    sessionStorage.setItem(APPLIED_COUPON_KEY, JSON.stringify({ code: 'X', type: 'weird', value: 1 }))
    expect(loadAppliedCoupon()).toBeNull()
  })
})

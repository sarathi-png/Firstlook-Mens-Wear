/**
 * useDiscountZone — data + coupon state shared by the bag and checkout.
 *
 * Loads the Discount Zone (weekly/monthly top buyers + rewards + public
 * coupons), applies coupon codes against the live catalogue of known
 * offers, persists the applied coupon across the bag → checkout step and
 * keeps the discount estimate in sync with the server's rules.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import {
  fetchLoyalty,
  type LoyaltyLimit,
  type LoyaltyPeriod,
  type LoyaltyResponse
} from '@/lib/api'
import {
  DELIVERY_FEE,
  computeCouponDiscount,
  loadAppliedCoupon,
  normalizeCode,
  saveAppliedCoupon,
  type AppliedCoupon
} from '@/lib/couponMath'

export type CouponMessage = { kind: 'ok' | 'error' | 'info'; text: string } | null

type LookupResult = {
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrder: number
  maxDiscount?: number | null
  expiresAt?: string | null
}

function fromPublic(c: LookupResult): AppliedCoupon {
  return {
    code: c.code,
    type: c.type,
    value: c.value,
    minOrder: c.minOrder,
    maxDiscount: c.maxDiscount ?? null,
    expiresAt: c.expiresAt ?? null,
    isReward: false
  }
}

function fromResponse(code: string, data: LoyaltyResponse | null): AppliedCoupon | null {
  if (!data) return null
  const normalized = normalizeCode(code)
  const reward = data.currentUser?.reward
  if (reward && reward.code === normalized) {
    if (reward.used) return null
    return {
      code: reward.code,
      type: 'percentage',
      value: reward.value,
      minOrder: reward.minOrder,
      maxDiscount: reward.maxDiscount,
      expiresAt: reward.expiresAt,
      isReward: true
    }
  }
  const pub = data.coupons?.find((c) => c.code === normalized)
  if (pub) return fromPublic(pub)
  if (data.lookup && data.lookup.code === normalized) return fromPublic(data.lookup)
  return null
}

function sameCoupon(a: AppliedCoupon, b: AppliedCoupon): boolean {
  return (
    a.code === b.code &&
    a.type === b.type &&
    a.value === b.value &&
    a.minOrder === b.minOrder &&
    (a.maxDiscount ?? null) === (b.maxDiscount ?? null) &&
    (a.expiresAt ?? null) === (b.expiresAt ?? null) &&
    Boolean(a.isReward) === Boolean(b.isReward)
  )
}

export function useDiscountZone(subtotal: number) {
  const { user } = useAuth()
  const [period, setPeriodRaw] = useState<LoyaltyPeriod>('weekly')
  const [limit, setLimit] = useState<LoyaltyLimit>(10)
  const [reloadTick, setReloadTick] = useState(0)

  const authKey = user?.email ?? ''
  const requestKey = `${period}|${limit}|${authKey}`
  const [result, setResult] = useState<{
    key: string
    data: LoyaltyResponse | null
    error: string | null
  }>({ key: '', data: null, error: null })

  useEffect(() => {
    let cancelled = false
    fetchLoyalty({ period, limit })
      .then((data) => {
        if (!cancelled) setResult({ key: requestKey, data, error: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            data: null,
            error: err instanceof Error ? err.message : 'Could not load the discount zone.'
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [period, limit, authKey, requestKey, reloadTick])

  const loading = result.key !== requestKey
  const data = result.key === requestKey ? result.data : null
  const error = result.key === requestKey ? result.error : null
  const reload = useCallback(() => setReloadTick((t) => t + 1), [])

  const [savedCoupon, setSavedCoupon] = useState<AppliedCoupon | null>(() => loadAppliedCoupon())
  const [couponInput, setCouponInputRaw] = useState(() => loadAppliedCoupon()?.code ?? '')
  const [message, setMessage] = useState<CouponMessage>(null)
  const [checking, setChecking] = useState(false)

  const setCouponInput = useCallback((value: string) => {
    setCouponInputRaw(value.toUpperCase())
    setMessage(null)
  }, [])

  /* Reconcile the stored coupon with fresh server data during render. */
  const applied = useMemo<AppliedCoupon | null>(() => {
    if (!savedCoupon) return null
    if (!data) return savedCoupon
    const fresh = fromResponse(savedCoupon.code, data)
    if (fresh) return fresh
    return savedCoupon.isReward ? null : savedCoupon
  }, [savedCoupon, data])

  useEffect(() => {
    if (savedCoupon && !applied) saveAppliedCoupon(null)
  }, [savedCoupon, applied])

  const setPeriod = useCallback(
    (next: LoyaltyPeriod) => {
      setPeriodRaw(next)
      setMessage(null)
      if (applied?.isReward) {
        setSavedCoupon(null)
        setCouponInputRaw('')
        saveAppliedCoupon(null)
      }
    },
    [applied]
  )

  const applyOffer = useCallback(
    (coupon: AppliedCoupon) => {
      const calc = computeCouponDiscount(subtotal, coupon)
      setCouponInputRaw(coupon.code)
      if (!calc.ok) {
        setSavedCoupon(null)
        saveAppliedCoupon(null)
        setMessage({ kind: 'error', text: calc.reason })
        return
      }
      setSavedCoupon(coupon)
      saveAppliedCoupon(coupon)
      setMessage({
        kind: 'ok',
        text: `${coupon.code} applied — you save ₹${calc.discount.toLocaleString('en-IN')}.`
      })
    },
    [subtotal]
  )

  const applyCoupon = useCallback(
    async (rawCode?: string) => {
      const code = normalizeCode(rawCode ?? couponInput)
      setCouponInputRaw(code)
      if (!code) {
        setSavedCoupon(null)
        setMessage({ kind: 'error', text: 'Enter a coupon code.' })
        return
      }
      let found = fromResponse(code, data)
      if (!found) {
        setChecking(true)
        try {
          const fresh = await fetchLoyalty({ period, limit, code })
          found = fromResponse(code, fresh)
          if (found) {
            setResult((prev) =>
              prev.key === requestKey ? { key: requestKey, data: fresh, error: null } : prev
            )
          }
        } catch (err) {
          setMessage({
            kind: 'error',
            text: err instanceof Error ? err.message : 'Could not verify that coupon right now.'
          })
          return
        } finally {
          setChecking(false)
        }
      }
      if (!found) {
        setSavedCoupon(null)
        saveAppliedCoupon(null)
        setMessage({
          kind: 'error',
          text: `"${code}" is not an active coupon. Check the code or pick an offer below.`
        })
        return
      }
      const calc = computeCouponDiscount(subtotal, found)
      setSavedCoupon(found)
      if (!calc.ok) {
        saveAppliedCoupon(null)
        setMessage({ kind: 'error', text: calc.reason })
        return
      }
      saveAppliedCoupon(found)
      setMessage({
        kind: 'ok',
        text: `${found.code} applied — you save ₹${calc.discount.toLocaleString('en-IN')}.`
      })
    },
    [couponInput, data, period, limit, requestKey, subtotal]
  )

  const clearCoupon = useCallback(() => {
    setCouponInputRaw('')
    setSavedCoupon(null)
    saveAppliedCoupon(null)
    setMessage(null)
  }, [])

  const calc = useMemo(
    () => (applied ? computeCouponDiscount(subtotal, applied) : null),
    [applied, subtotal]
  )
  const discount = calc && calc.ok ? calc.discount : 0
  const total = Math.max(0, subtotal - discount + DELIVERY_FEE)

  /* Reflect live changes in the bag (e.g. subtotal falls below the coupon's min order). */
  const visibleMessage: CouponMessage = useMemo(() => {
    if (applied && calc && !calc.ok) return { kind: 'error', text: calc.reason }
    if (!message) return null
    if (message.kind === 'ok' && !applied) return null
    if (message.kind === 'ok' && applied && !sameCoupon(applied, savedCoupon ?? applied)) return null
    return message
  }, [message, applied, calc, savedCoupon])

  return {
    period,
    setPeriod,
    limit,
    setLimit,
    data,
    loading,
    error,
    reload,
    couponInput,
    setCouponInput,
    applyCoupon,
    applyOffer,
    clearCoupon,
    applied,
    discount,
    total,
    message: visibleMessage,
    checking
  }
}

export type DiscountZoneState = ReturnType<typeof useDiscountZone>

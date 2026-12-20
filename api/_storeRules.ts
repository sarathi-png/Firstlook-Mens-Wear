/**
 * Shared server-side store rules: delivery tariff maths and coupon eligibility.
 *
 * Vercel serverless functions in api/ cannot import from src/, so the client
 * mirrors these tables in src/lib/delivery.ts and src/lib/couponMath.ts. Keep
 * both copies in sync (unit tests cover the client copy and parity checks).
 *
 * Delivery tariff structure (researched courier rate cards):
 *  - DTDC Express GPI w.e.f. 01 Jan 2026: Local 250g ₹30 / 500g ₹35 / addl 500g ₹25;
 *    metro/ROI slabs scale with distance (approximated with a per-km line-haul rate).
 *  - India Post Speed Post (revised tariff): Local up to 500g ₹28, 501–1000g ₹48,
 *    each additional 500g ₹20; distance component approximated per km.
 *  - ST Courier: domestic surface base ~₹35 per 500g, addl ₹25 per 500g.
 *  - Professional Courier: local/intra-city ₹30–₹60, interstate ₹120–₹250+;
 *    base ₹40 per 500g, addl ₹30 per 500g.
 *  - Blue Dart Domestic Priority: minimum chargeable weight 0.5 kg, base ₹55 +
 *    addl ₹45 per 500g, distance component per km.
 * Distance is approximate road distance (km) from the Sendurai, Ariyalur store
 * to each of Tamil Nadu's 38 districts (covering the 37 districts + Chennai).
 */
import { query } from './_db.js'

/* ------------------------------------------------------------------ Delivery */

export const COURIER_KEYS = ['st', 'professional', 'dtdc', 'bluedart', 'indiapost'] as const
export type CourierKey = (typeof COURIER_KEYS)[number]

export interface CourierSlab {
  upToKg: number
  price: number
}

export interface CourierConfig {
  key: CourierKey
  name: string
  /** Base weight slabs (applied to chargeable weight, rounded to 0.5 kg). */
  slabs: CourierSlab[]
  /** Charge for each additional 500 g beyond the last slab. */
  addlPer500g: number
  /** Line-haul charge per km of distance from the Sendurai store. */
  perKm: number
  note: string
}

export interface DistrictInfo {
  name: string
  distanceKm: number
  pinPrefixes: string[]
}

export interface DeliverySettings {
  courier: CourierKey
  extraCharge: number
}

export interface DeliveryQuote {
  fee: number
  courier: CourierKey
  courierName: string
  weightKg: number
  district: string
  distanceKm: number
  slabPrice: number
  distanceCharge: number
  extraCharge: number
}

export const COURIERS: Record<CourierKey, CourierConfig> = {
  st: {
    key: 'st',
    name: 'ST Courier',
    slabs: [{ upToKg: 0.5, price: 35 }],
    addlPer500g: 25,
    perKm: 0.24,
    note: 'Base ₹35 per 500 g, additional 500 g ₹25, plus distance charge.'
  },
  professional: {
    key: 'professional',
    name: 'Professional Courier',
    slabs: [{ upToKg: 0.5, price: 40 }],
    addlPer500g: 30,
    perKm: 0.28,
    note: 'Base ₹40 per 500 g, additional 500 g ₹30, plus distance charge.'
  },
  dtdc: {
    key: 'dtdc',
    name: 'DTDC Express',
    slabs: [
      { upToKg: 0.25, price: 30 },
      { upToKg: 0.5, price: 35 }
    ],
    addlPer500g: 25,
    perKm: 0.22,
    note: 'Local 250 g ₹30 / 500 g ₹35, additional 500 g ₹25, plus distance charge.'
  },
  bluedart: {
    key: 'bluedart',
    name: 'Blue Dart',
    slabs: [{ upToKg: 0.5, price: 55 }],
    addlPer500g: 45,
    perKm: 0.28,
    note: 'Domestic Priority base ₹55 per 500 g, additional 500 g ₹45, plus distance charge.'
  },
  indiapost: {
    key: 'indiapost',
    name: 'India Post Speed Post',
    slabs: [
      { upToKg: 0.5, price: 28 },
      { upToKg: 1, price: 48 }
    ],
    addlPer500g: 20,
    perKm: 0.16,
    note: 'Speed Post retail up to 500 g ₹28 / 1 kg ₹48, additional 500 g ₹20, plus distance charge.'
  }
}

export const DEFAULT_DELIVERY_SETTINGS: DeliverySettings = { courier: 'dtdc', extraCharge: 0 }

/** Every Tamil Nadu district (38, including Chennai) with road distance from Sendurai. */
export const TN_DISTRICTS: DistrictInfo[] = [
  { name: 'Ariyalur', distanceKm: 0, pinPrefixes: ['621'] },
  { name: 'Perambalur', distanceKm: 45, pinPrefixes: [] },
  { name: 'Thanjavur', distanceKm: 70, pinPrefixes: ['613', '612'] },
  { name: 'Tiruchirappalli', distanceKm: 75, pinPrefixes: ['620'] },
  { name: 'Pudukkottai', distanceKm: 85, pinPrefixes: ['614', '615', '622'] },
  { name: 'Kallakurichi', distanceKm: 85, pinPrefixes: [] },
  { name: 'Cuddalore', distanceKm: 95, pinPrefixes: ['607', '608', '605'] },
  { name: 'Mayiladuthurai', distanceKm: 100, pinPrefixes: ['609'] },
  { name: 'Viluppuram', distanceKm: 105, pinPrefixes: ['604'] },
  { name: 'Karur', distanceKm: 110, pinPrefixes: ['639'] },
  { name: 'Tiruvarur', distanceKm: 115, pinPrefixes: ['610'] },
  { name: 'Namakkal', distanceKm: 115, pinPrefixes: ['637'] },
  { name: 'Salem', distanceKm: 130, pinPrefixes: ['636'] },
  { name: 'Nagapattinam', distanceKm: 140, pinPrefixes: ['611'] },
  { name: 'Dindigul', distanceKm: 150, pinPrefixes: ['624'] },
  { name: 'Erode', distanceKm: 190, pinPrefixes: ['638'] },
  { name: 'Tiruvannamalai', distanceKm: 190, pinPrefixes: ['606'] },
  { name: 'Madurai', distanceKm: 190, pinPrefixes: ['625'] },
  { name: 'Dharmapuri', distanceKm: 205, pinPrefixes: [] },
  { name: 'Tiruppur', distanceKm: 220, pinPrefixes: ['641'] },
  { name: 'Sivaganga', distanceKm: 225, pinPrefixes: ['630'] },
  { name: 'Theni', distanceKm: 235, pinPrefixes: [] },
  { name: 'Tirupathur', distanceKm: 240, pinPrefixes: ['635', '633'] },
  { name: 'Krishnagiri', distanceKm: 245, pinPrefixes: [] },
  { name: 'Virudhunagar', distanceKm: 250, pinPrefixes: ['626'] },
  { name: 'Vellore', distanceKm: 255, pinPrefixes: ['632'] },
  { name: 'Ranipet', distanceKm: 265, pinPrefixes: ['631'] },
  { name: 'Coimbatore', distanceKm: 265, pinPrefixes: ['642'] },
  { name: 'Ramanathapuram', distanceKm: 285, pinPrefixes: ['623'] },
  { name: 'Chengalpattu', distanceKm: 295, pinPrefixes: ['603'] },
  { name: 'Kanchipuram', distanceKm: 295, pinPrefixes: [] },
  { name: 'Chennai', distanceKm: 320, pinPrefixes: ['600'] },
  { name: 'Tiruvallur', distanceKm: 330, pinPrefixes: ['601', '602'] },
  { name: 'Nilgiris', distanceKm: 335, pinPrefixes: ['643'] },
  { name: 'Thoothukudi', distanceKm: 340, pinPrefixes: ['628'] },
  { name: 'Tenkasi', distanceKm: 355, pinPrefixes: [] },
  { name: 'Tirunelveli', distanceKm: 375, pinPrefixes: ['627'] },
  { name: 'Kanyakumari', distanceKm: 425, pinPrefixes: ['629'] }
]

const DISTRICT_ALIASES: Record<string, string[]> = {
  chennai: ['madras'],
  tiruchirappalli: ['trichy', 'tiruchi'],
  thanjavur: ['tanjore'],
  thoothukudi: ['tuticorin'],
  tirunelveli: ['nellai'],
  kanyakumari: ['kanniyakumari', 'nagercoil'],
  nilgiris: ['ooty', 'udhagamandalam'],
  kanchipuram: ['kancheepuram'],
  viluppuram: ['villupuram'],
  tiruppur: ['tirupur'],
  tiruvallur: ['thiruvallur'],
  tiruvannamalai: ['thiruvannamalai'],
  tiruvarur: ['thiruvarur'],
  tirupathur: ['thirupathur', 'tirupattur'],
  mayiladuthurai: ['mayuram'],
  ranipet: ['ranipettai'],
  sivaganga: ['sivagangai'],
  virudhunagar: ['virudunagar']
}

function normName(value: string): string {
  return value.toLowerCase().replace(/[^a-z]/g, '')
}

export function resolveDistrictName(input?: string | null): DistrictInfo | null {
  const raw = (input || '').trim()
  if (!raw) return null
  const norm = normName(raw)
  if (!norm) return null
  for (const d of TN_DISTRICTS) {
    const candidates = [d.name, ...(DISTRICT_ALIASES[d.name.toLowerCase()] || [])].map(normName)
    for (const c of candidates) {
      if (norm === c) return d
      if (norm.includes(c) || (norm.length >= 4 && c.includes(norm))) return d
    }
  }
  return null
}

export function resolveDistrictByPin(pin?: string | null): DistrictInfo | null {
  const digits = (pin || '').replace(/\D/g, '')
  if (digits.length < 3) return null
  const prefix = digits.slice(0, 3)
  return TN_DISTRICTS.find((d) => d.pinPrefixes.includes(prefix)) || null
}

export function resolveDeliveryDistrict(input: {
  district?: string | null
  city?: string | null
  pinCode?: string | null
}): DistrictInfo {
  const byName =
    resolveDistrictName(input.district) || resolveDistrictName(input.city)
  if (byName) return byName
  const byPin = resolveDistrictByPin(input.pinCode)
  if (byPin) return byPin
  /* Unknown location: charge the farthest district rather than undercharging. */
  return TN_DISTRICTS.reduce((far, d) => (d.distanceKm > far.distanceKm ? d : far), TN_DISTRICTS[0])
}

export function normalizeDeliverySettings(raw: unknown): DeliverySettings {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const courier = COURIER_KEYS.includes(rec.courier as CourierKey)
    ? (rec.courier as CourierKey)
    : DEFAULT_DELIVERY_SETTINGS.courier
  const extraRaw = Number(rec.extraCharge ?? 0)
  const extraCharge = Number.isFinite(extraRaw) ? Math.min(10000, Math.max(0, Math.round(extraRaw))) : 0
  return { courier, extraCharge }
}

/** Each garment line item is packed as 0.5 kg; minimum billable weight is 0.5 kg. */
export function billableWeightKg(itemCount: number): number {
  const count = Math.max(1, Math.floor(Number(itemCount) || 0))
  return Math.round(count * 0.5 * 2) / 2
}

export function slabPriceFor(weightKg: number, courier: CourierConfig): number {
  const weight = Math.max(0.5, weightKg)
  const slabs = [...courier.slabs].sort((a, b) => a.upToKg - b.upToKg)
  for (const slab of slabs) {
    if (weight <= slab.upToKg) return slab.price
  }
  const last = slabs[slabs.length - 1]
  const extraHalfKg = Math.ceil((weight - last.upToKg) / 0.5)
  return last.price + extraHalfKg * courier.addlPer500g
}

export function calculateDeliveryFee(input: {
  items: Array<{ qty: number }>
  district?: string | null
  city?: string | null
  pinCode?: string | null
  settings?: Partial<DeliverySettings> | null
}): DeliveryQuote {
  const settings = normalizeDeliverySettings(input.settings)
  const courier = COURIERS[settings.courier] || COURIERS[DEFAULT_DELIVERY_SETTINGS.courier]
  const itemCount = input.items.reduce((sum, item) => sum + Math.max(0, Math.floor(Number(item.qty) || 0)), 0)
  const weightKg = billableWeightKg(itemCount)
  const district = resolveDeliveryDistrict({
    district: input.district,
    city: input.city,
    pinCode: input.pinCode
  })
  const slabPrice = slabPriceFor(weightKg, courier)
  const distanceCharge = Math.round(district.distanceKm * courier.perKm)
  const extraCharge = settings.extraCharge
  return {
    fee: Math.max(0, Math.round(slabPrice + distanceCharge + extraCharge)),
    courier: courier.key,
    courierName: courier.name,
    weightKg,
    district: district.name,
    distanceKm: district.distanceKm,
    slabPrice,
    distanceCharge,
    extraCharge
  }
}

/* -------------------------------------------------------------- Coupon rules */

export const COUPON_RULE_KEYS = [
  'spend_above_2000',
  'spend_above_5000',
  'items_above_5',
  'items_above_10'
] as const

export type CouponRuleKey = (typeof COUPON_RULE_KEYS)[number]

export interface CouponCriteriaShape {
  eligibility?: string | null
  minOrder?: number | null
  minItems?: number | null
  ruleOptions?: string[] | null
}

export interface CouponCartContext {
  subtotal: number
  itemCount: number
}

export function normalizeRuleOptions(raw: unknown): CouponRuleKey[] {
  const list = Array.isArray(raw) ? raw : []
  return COUPON_RULE_KEYS.filter((key) => list.includes(key))
}

export function isCriteriaCoupon(coupon: { eligibility?: string | null }): boolean {
  return coupon.eligibility === 'criteria'
}

/** All enforced criteria: min spend, min product count and every selected rule option. */
export function meetsCouponCriteria(coupon: CouponCriteriaShape, ctx: CouponCartContext): boolean {
  const subtotal = Math.max(0, Number(ctx.subtotal) || 0)
  const itemCount = Math.max(0, Number(ctx.itemCount) || 0)
  if (subtotal < Number(coupon.minOrder ?? 0)) return false
  if (itemCount < Number(coupon.minItems ?? 0)) return false
  for (const rule of normalizeRuleOptions(coupon.ruleOptions)) {
    if (rule === 'spend_above_2000' && !(subtotal > 2000)) return false
    if (rule === 'spend_above_5000' && !(subtotal > 5000)) return false
    if (rule === 'items_above_5' && !(itemCount > 5)) return false
    if (rule === 'items_above_10' && !(itemCount > 10)) return false
  }
  return true
}

/* ------------------------------------------------------- Lazy schema upgrade */

let couponColumnsReady: Promise<void> | null = null

/** Ensure the coupon eligibility columns exist on older Neon databases. */
export function ensureCouponColumns(): Promise<void> {
  if (!couponColumnsReady) {
    couponColumnsReady = (async () => {
      await query(`ALTER TABLE IF EXISTS public.coupons ADD COLUMN IF NOT EXISTS eligibility text DEFAULT 'general'`)
      await query(`ALTER TABLE IF EXISTS public.coupons ADD COLUMN IF NOT EXISTS min_items int DEFAULT 0`)
      await query(`ALTER TABLE IF EXISTS public.coupons ADD COLUMN IF NOT EXISTS rule_options text[] DEFAULT '{}'`)
      await query(`ALTER TABLE IF EXISTS public.coupons ADD COLUMN IF NOT EXISTS custom_rule text`)
    })().catch((err) => {
      couponColumnsReady = null
      throw err
    })
  }
  return couponColumnsReady
}

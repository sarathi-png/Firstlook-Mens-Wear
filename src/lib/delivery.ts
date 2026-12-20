/**
 * Client-side delivery tariff tables & maths.
 *
 * Mirrors api/_storeRules.ts (serverless functions cannot import from src/).
 * Keep the courier slabs, per-km rates and district distances in sync — the
 * server recomputes the delivery fee authoritatively when an order is placed.
 */

export type CourierKey = 'st' | 'professional' | 'dtdc' | 'bluedart' | 'indiapost'

export interface CourierSlab {
  upToKg: number
  price: number
}

export interface CourierConfig {
  key: CourierKey
  name: string
  slabs: CourierSlab[]
  addlPer500g: number
  perKm: number
  note: string
}

export interface DistrictInfo {
  name: string
  distanceKm: number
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

export const COURIER_KEYS: CourierKey[] = ['st', 'professional', 'dtdc', 'bluedart', 'indiapost']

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

export const COURIER_OPTIONS: CourierConfig[] = COURIER_KEYS.map((key) => COURIERS[key])

export const DEFAULT_DELIVERY_SETTINGS: DeliverySettings = { courier: 'dtdc', extraCharge: 0 }

/** All 38 Tamil Nadu districts (incl. Chennai) with approx. road distance from Sendurai. */
export const TN_DISTRICTS: DistrictInfo[] = [
  { name: 'Ariyalur', distanceKm: 0 },
  { name: 'Perambalur', distanceKm: 45 },
  { name: 'Thanjavur', distanceKm: 70 },
  { name: 'Tiruchirappalli', distanceKm: 75 },
  { name: 'Pudukkottai', distanceKm: 85 },
  { name: 'Kallakurichi', distanceKm: 85 },
  { name: 'Cuddalore', distanceKm: 95 },
  { name: 'Mayiladuthurai', distanceKm: 100 },
  { name: 'Viluppuram', distanceKm: 105 },
  { name: 'Karur', distanceKm: 110 },
  { name: 'Tiruvarur', distanceKm: 115 },
  { name: 'Namakkal', distanceKm: 115 },
  { name: 'Salem', distanceKm: 130 },
  { name: 'Nagapattinam', distanceKm: 140 },
  { name: 'Dindigul', distanceKm: 150 },
  { name: 'Erode', distanceKm: 190 },
  { name: 'Tiruvannamalai', distanceKm: 190 },
  { name: 'Madurai', distanceKm: 190 },
  { name: 'Dharmapuri', distanceKm: 205 },
  { name: 'Tiruppur', distanceKm: 220 },
  { name: 'Sivaganga', distanceKm: 225 },
  { name: 'Theni', distanceKm: 235 },
  { name: 'Tirupathur', distanceKm: 240 },
  { name: 'Krishnagiri', distanceKm: 245 },
  { name: 'Virudhunagar', distanceKm: 250 },
  { name: 'Vellore', distanceKm: 255 },
  { name: 'Ranipet', distanceKm: 265 },
  { name: 'Coimbatore', distanceKm: 265 },
  { name: 'Ramanathapuram', distanceKm: 285 },
  { name: 'Chengalpattu', distanceKm: 295 },
  { name: 'Kanchipuram', distanceKm: 295 },
  { name: 'Chennai', distanceKm: 320 },
  { name: 'Tiruvallur', distanceKm: 330 },
  { name: 'Nilgiris', distanceKm: 335 },
  { name: 'Thoothukudi', distanceKm: 340 },
  { name: 'Tenkasi', distanceKm: 355 },
  { name: 'Tirunelveli', distanceKm: 375 },
  { name: 'Kanyakumari', distanceKm: 425 }
]

export const DEFAULT_DELIVERY_DISTRICT = 'Ariyalur'

const PIN_PREFIX_DISTRICT: Record<string, string> = {
  '600': 'Chennai',
  '601': 'Tiruvallur',
  '602': 'Tiruvallur',
  '603': 'Chengalpattu',
  '604': 'Viluppuram',
  '605': 'Cuddalore',
  '606': 'Tiruvannamalai',
  '607': 'Cuddalore',
  '608': 'Cuddalore',
  '609': 'Mayiladuthurai',
  '610': 'Tiruvarur',
  '611': 'Nagapattinam',
  '612': 'Thanjavur',
  '613': 'Thanjavur',
  '614': 'Pudukkottai',
  '615': 'Pudukkottai',
  '620': 'Tiruchirappalli',
  '621': 'Ariyalur',
  '622': 'Pudukkottai',
  '623': 'Ramanathapuram',
  '624': 'Dindigul',
  '625': 'Madurai',
  '626': 'Virudhunagar',
  '627': 'Tirunelveli',
  '628': 'Thoothukudi',
  '629': 'Kanyakumari',
  '630': 'Sivaganga',
  '631': 'Ranipet',
  '632': 'Vellore',
  '633': 'Tirupathur',
  '635': 'Krishnagiri',
  '636': 'Salem',
  '637': 'Namakkal',
  '638': 'Erode',
  '639': 'Karur',
  '641': 'Tiruppur',
  '642': 'Coimbatore',
  '643': 'Nilgiris'
}

const DISTRICT_ALIASES: Record<string, string[]> = {
  Chennai: ['Madras'],
  Tiruchirappalli: ['Trichy', 'Tiruchi'],
  Thanjavur: ['Tanjore'],
  Thoothukudi: ['Tuticorin'],
  Tirunelveli: ['Nellai'],
  Kanyakumari: ['Kanniyakumari', 'Nagercoil'],
  Nilgiris: ['Ooty', 'Udhagamandalam'],
  Kanchipuram: ['Kancheepuram'],
  Viluppuram: ['Villupuram'],
  Tiruppur: ['Tirupur'],
  Tiruvallur: ['Thiruvallur'],
  Tiruvannamalai: ['Thiruvannamalai'],
  Tiruvarur: ['Thiruvarur'],
  Tirupathur: ['Thirupathur', 'Tirupattur'],
  Mayiladuthurai: ['Mayuram'],
  Ranipet: ['Ranipettai'],
  Sivaganga: ['Sivagangai'],
  Virudhunagar: ['Virudunagar']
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
    const candidates = [d.name, ...(DISTRICT_ALIASES[d.name] || [])].map(normName)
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
  const name = PIN_PREFIX_DISTRICT[digits.slice(0, 3)]
  return name ? TN_DISTRICTS.find((d) => d.name === name) || null : null
}

export function resolveDeliveryDistrict(input: {
  district?: string | null
  city?: string | null
  pinCode?: string | null
}): DistrictInfo {
  const byName = resolveDistrictName(input.district) || resolveDistrictName(input.city)
  if (byName) return byName
  const byPin = resolveDistrictByPin(input.pinCode)
  if (byPin) return byPin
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

/* ------------------------------------------------ Selected district (persisted) */

export const DELIVERY_DISTRICT_KEY = 'fl_delivery_district'
export const DELIVERY_DISTRICT_EVENT = 'fl-delivery-district-updated'

export function getDeliveryDistrict(): string {
  try {
    const saved = localStorage.getItem(DELIVERY_DISTRICT_KEY)
    if (saved && TN_DISTRICTS.some((d) => d.name === saved)) return saved
  } catch {
    /* ignore */
  }
  return DEFAULT_DELIVERY_DISTRICT
}

export function setDeliveryDistrict(name: string): void {
  const resolved = resolveDistrictName(name)?.name || DEFAULT_DELIVERY_DISTRICT
  try {
    localStorage.setItem(DELIVERY_DISTRICT_KEY, resolved)
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(new Event(DELIVERY_DISTRICT_EVENT))
  } catch {
    /* ignore */
  }
}

import type { IncomingMessage, ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import { z } from 'zod'

export interface ApiRequest extends IncomingMessage {
  body?: unknown
  user?: { id: string; email: string; role: string }
}

/* ---------------------------------------------------------------- JSON helpers */

export function sendJson(
  res: ServerResponse,
  status: number,
  data: unknown,
  headers: Record<string, string> = {}
): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
  for (const [key, value] of Object.entries(headers)) {
    res.setHeader(key, value)
  }
  res.end(JSON.stringify(data))
}

const PARSED_BODY = Symbol('firstlook.parsedBody')

export async function readJsonBody<T = Record<string, unknown>>(
  req: ApiRequest
): Promise<T> {
  const holder = req as unknown as Record<symbol, unknown>
  if (holder[PARSED_BODY] !== undefined) {
    return holder[PARSED_BODY] as T
  }

  let parsed: T
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    parsed = req.body as T
  } else if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
    /* Some runtimes hand the raw body over as a string/Buffer with the stream
       already consumed — use it directly instead of re-reading the request. */
    const raw = (Buffer.isBuffer(req.body) ? req.body.toString('utf8') : req.body).trim()
    parsed = raw ? (JSON.parse(raw) as T) : ({} as T)
  } else {
    const chunks: Buffer[] = []
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim()
    parsed = raw ? (JSON.parse(raw) as T) : ({} as T)
  }

  /* Handlers call readJsonBody once directly and again via validateBody(req, schema).
     Cache the parsed body on the request so the stream is only read once. */
  try {
    Object.defineProperty(req, PARSED_BODY, { value: parsed, configurable: true })
  } catch {
    /* non-extensible request object: the body was still parsed successfully */
  }
  return parsed
}

/* ---------------------------------------------------------------- Auth (JWT) */

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('AUTH_SECRET must be set to 32+ random characters')
  }
  return secret
}

/** True on Vercel production / NODE_ENV=production. Used to refuse in-memory fallbacks. */
export function isProduction(): boolean {
  return process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production'
}

export const CUSTOMER_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const ADMIN_TOKEN_TTL_MS = 12 * 60 * 60 * 1000

export function signToken(
  payload: Record<string, unknown>,
  ttlMs: number = CUSTOMER_TOKEN_TTL_MS
): string {
  const encoded = Buffer.from(
    JSON.stringify({ iat: Date.now(), exp: Date.now() + ttlMs, ...payload })
  ).toString('base64url')
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url')
  return `${encoded}.${sig}`
}

export function verifyToken(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 2) return null
    const [encoded, sig] = parts
    const expected = crypto
      .createHmac('sha256', getAuthSecret())
      .update(encoded)
      .digest('base64url')
    const sigBuf = Buffer.from(sig)
    const expBuf = Buffer.from(expected)
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null
    }
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Record<string, unknown>
    // Explicit expiry (new tokens), plus legacy cap: iat older than 30 days
    const exp = Number(decoded.exp)
    if (exp && Date.now() > exp) return null
    const iat = Number(decoded.iat)
    if (iat && Date.now() - iat > 30 * 24 * 60 * 60 * 1000) return null
    return decoded
  } catch {
    return null
  }
}

export function getBearerToken(req: ApiRequest): string | null {
  const auth = req.headers.authorization || ''
  const match = auth.match(/^Bearer\s+(.+)$/i)
  return match ? match[1] : null
}

export function requireAdmin(req: ApiRequest): { ok: true; user: { id: string; email: string; role: string } } | { ok: false; status: number; error: string } {
  const token = getBearerToken(req)
  if (!token) {
    return { ok: false, status: 401, error: 'Authentication required' }
  }
  const decoded = verifyToken(token)
  if (!decoded) {
    return { ok: false, status: 401, error: 'Invalid or expired token' }
  }
  if (decoded.role !== 'admin') {
    return { ok: false, status: 403, error: 'Admin access required' }
  }
  return {
    ok: true,
    user: {
      id: String(decoded.sub || decoded.id || ''),
      email: String(decoded.email || ''),
      role: 'admin'
    }
  }
}

/* ---------------------------------------------------------------- Validation (Zod) */

export const AdminLoginSchema = z.object({
  action: z.literal('admin_login'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters')
})

export const RegisterSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
  full_name: z.string().trim().min(1, 'Enter your full name').max(120).optional(),
  phone: z
    .string()
    .trim()
    .max(32)
    .optional()
    .refine(
      (v) => v === undefined || v === '' || /^\+?[0-9][0-9\s()-]{5,19}$/.test(v),
      'Enter a valid mobile number'
    )
})

export const RequestOtpSchema = z.object({
  action: z.literal('request_otp'),
  identifier: z.string().trim().min(3).max(120)
})

export const ResetPasswordSchema = z.object({
  action: z.literal('reset_password'),
  identifier: z.string().trim().min(3).max(120),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters').max(200)
})

export const OrderItemSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  size: z.string().min(1),
  qty: z.number().int().positive().max(10),
  price: z.number().nonnegative()
})

/* Empty optional email inputs are treated as "not provided". */
const optionalEmail = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().email().optional()
)

export const OrderSchema = z.object({
  customerName: z.string().min(1),
  phone: z.string().min(5),
  email: optionalEmail,
  address: z.string().min(1),
  city: z.string().min(1),
  state: z.string().optional(),
  district: z.string().trim().max(80).optional(),
  pinCode: z.string().min(3),
  paymentMethod: z.enum(['UPI', 'COD', 'ONLINE']),
  items: z.array(OrderItemSchema).min(1).max(50),
  subtotal: z.number().nonnegative(),
  discount: z.number().nonnegative().default(0),
  delivery: z.number().nonnegative().default(0),
  total: z.number().nonnegative(),
  coupon: z.string().optional()
})

const ImageRefSchema = z
  .string()
  .refine(
    (v) =>
      v === '' ||
      /^https?:\/\//i.test(v) ||
      /^data:image\//i.test(v) ||
      v.startsWith('/'),
    'Must be an http(s) URL, image data URL, or site-relative path'
  )

export const ProductSchema = z.object({
  /* Optional: the API auto-generates a category-aware SKU for new products. */
  sku: z.string().trim().max(80).optional(),
  name: z.string().min(1).max(200),
  /* Optional: the API builds a slug from name + SKU when omitted. */
  slug: z.string().trim().max(220).optional(),
  description: z.string().max(5000).optional(),
  category: z.string().max(100).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  color: z.string().max(80).optional(),
  basePrice: z.number().nonnegative(),
  originalPrice: z.number().nonnegative().nullable().optional(),
  stock: z.number().int().nonnegative().default(0),
  flags: z.array(z.string()).default([]),
  sizes: z.array(z.string().min(1)).default(['S', 'M', 'L', 'XL']),
  sizeStock: z.record(z.string(), z.number().int().nonnegative()).optional(),
  imageUrl: ImageRefSchema.nullable().optional(),
  images: z.array(ImageRefSchema).default([]),
  model3dUrl: z.string().url().nullable().optional(),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  isTrending: z.boolean().default(false)
})

export const ContactSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(5),
  email: optionalEmail,
  message: z.string().min(5).max(2000)
})

export type Validated<T> = { ok: true; data: T } | { ok: false; errors: string[] }

export function validateData<T>(schema: z.ZodSchema<T>, raw: unknown): Validated<T> {
  const result = schema.safeParse(raw)
  if (result.success) return { ok: true, data: result.data }
  const errors = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
  return { ok: false, errors }
}

export function validateBody<T>(
  req: ApiRequest,
  schema: z.ZodSchema<T>
): Promise<Validated<T>> {
  return readJsonBody<Record<string, unknown>>(req).then((raw) => validateData(schema, raw))
}

/* ---------------------------------------------------------------- Rate limiting (memory, per-IP) */

const rateLimitStore = new Map<string, { count: number; resetAt: number }>()

export function rateLimit(
  ip: string,
  { limit = 60, windowMs = 60_000 }: { limit?: number; windowMs?: number } = {}
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now()
  const entry = rateLimitStore.get(ip)
  if (!entry || now > entry.resetAt) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: limit - 1, resetAt: now + windowMs }
  }
  if (entry.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt }
  }
  entry.count += 1
  return { allowed: true, remaining: limit - entry.count, resetAt: entry.resetAt }
}

/* ---------------------------------------------------------------- Idempotency */

const idempotencyStore = new Map<string, { status: number; body: string; createdAt: number }>()

export function idempotent(key: string): { hit: boolean; response?: { status: number; body: string } } {
  const entry = idempotencyStore.get(key)
  if (entry && Date.now() - entry.createdAt < 24 * 60 * 60 * 1000) {
    return { hit: true, response: { status: entry.status, body: entry.body } }
  }
  return { hit: false }
}

export function setIdempotent(key: string, status: number, body: string): void {
  idempotencyStore.set(key, { status, body, createdAt: Date.now() })
}

/* ---------------------------------------------------------------- CORS preflight */

function allowedOrigin(req: ApiRequest): string {
  /* Set SITE_ORIGIN (e.g. https://firstlook-mens-wear.vercel.app) to lock CORS down. */
  const site = process.env.SITE_ORIGIN
  if (!site) return '*'
  const origin = req.headers.origin
  return origin && origin === site ? origin : site
}

export function handleCorsPreflight(req: ApiRequest, res: ServerResponse): boolean {
  const origin = allowedOrigin(req)
  res.setHeader('Vary', 'Origin')
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key')
    res.setHeader('Access-Control-Max-Age', '86400')
    res.end()
    return true
  }
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key')
  return false
}

/* ---------------------------------------------------------------- Client IP */

/** Vercel sets x-real-ip / the LAST x-forwarded-for hop itself; the first hop is client-controlled. */
export function clientIp(req: ApiRequest): string {
  const real = req.headers['x-real-ip']?.toString()
  if (real) return real
  const xff = req.headers['x-forwarded-for']?.toString().split(',').map((p) => p.trim()).filter(Boolean)
  return xff?.[xff.length - 1] || 'unknown'
}

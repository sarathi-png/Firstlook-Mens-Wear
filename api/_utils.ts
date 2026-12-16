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

export async function readJsonBody<T = Record<string, unknown>>(
  req: ApiRequest
): Promise<T> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as T
  }
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {} as T
  return JSON.parse(raw) as T
}

/* ---------------------------------------------------------------- Auth (JWT) */

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('AUTH_SECRET must be set to 32+ random characters')
  }
  return secret
}

export function signToken(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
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
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return null
    }
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Record<string, unknown>
    // Reject tokens issued before secret rotation (iat older than 30 days)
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
  email: z.string().email(),
  password: z.string().min(8),
  full_name: z.string().min(1).optional(),
  phone: z.string().optional()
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
  sku: z.string().min(1).max(80),
  name: z.string().min(1).max(200),
  slug: z.string().min(1).max(220),
  description: z.string().max(5000).optional(),
  category: z.string().max(100).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  color: z.string().max(80).optional(),
  basePrice: z.number().nonnegative(),
  originalPrice: z.number().nonnegative().nullable().optional(),
  stock: z.number().int().nonnegative().default(0),
  flags: z.array(z.string()).default([]),
  sizes: z.array(z.string().min(1)).default(['S', 'M', 'L', 'XL']),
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

export function validateBody<T>(
  req: ApiRequest,
  schema: z.ZodSchema<T>
): Promise<Validated<T>> {
  return readJsonBody<Record<string, unknown>>(req).then((raw) => {
    const result = schema.safeParse(raw)
    if (result.success) return { ok: true, data: result.data }
    const errors = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
    return { ok: false, errors }
  })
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

export function handleCorsPreflight(req: ApiRequest, res: ServerResponse): boolean {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key')
    res.setHeader('Access-Control-Max-Age', '86400')
    res.end()
    return true
  }
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key')
  return false
}

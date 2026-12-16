import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import {
  sendJson,
  readJsonBody,
  signToken,
  verifyToken,
  getBearerToken,
  validateBody,
  RegisterSchema,
  AdminLoginSchema,
  handleCorsPreflight,
  rateLimit,
  idempotent,
  setIdempotent,
  type ApiRequest
} from './_utils.js'

/* Admin credentials must be configured via ADMIN_EMAIL / ADMIN_PASSWORD.
   There is intentionally no hard-coded fallback credential. */

/* In-memory user store for the no-Neo fallback.
   In production, configure Neon Auth or keep this custom JWT store. */
const users: Map<string, { id: string; email: string; passwordHash: string; role: string; createdAt: number }> = new Map()

function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(password + process.env.AUTH_SECRET).digest('hex')
}

export default async function handler(
  req: ApiRequest,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || 'unknown'
  const { allowed, remaining, resetAt } = rateLimit(ip, { limit: 30, windowMs: 60_000 })
  res.setHeader('X-RateLimit-Limit', '30')
  res.setHeader('X-RateLimit-Remaining', String(remaining))
  res.setHeader('X-RateLimit-Reset', String(resetAt))
  if (!allowed) {
    sendJson(res, 429, { error: 'Too many requests. Try again later.' })
    return
  }

  if (req.method === 'GET') {
    // Verify session
    const token = getBearerToken(req)
    if (!token) {
      sendJson(res, 401, { error: 'Authentication required' })
      return
    }
    const decoded = verifyToken(token)
    if (!decoded) {
      sendJson(res, 401, { error: 'Invalid or expired token' })
      return
    }
    sendJson(res, 200, { valid: true, user: decoded })
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  const idempotencyKey = req.headers['idempotency-key']?.toString()
  if (idempotencyKey) {
    const hit = idempotent(idempotencyKey)
    if (hit && hit.response) {
      res.statusCode = hit.response.status
      res.setHeader('Content-Type', 'application/json')
      res.end(hit.response.body)
      return
    }
  }

  try {
    const body = await readJsonBody<{ action?: string }>(req)

    /* ---- Admin login (custom JWT) ---- */
    if (body.action === 'admin_login') {
      const validation = await validateBody(req, AdminLoginSchema)
      if (!validation.ok) {
        const err = validation as { ok: false; errors: string[] }
        sendJson(res, 400, { error: 'Validation failed', details: err.errors })
        return
      }
      const { email, password } = validation.data

      const expectedEmail = process.env.ADMIN_EMAIL
      const expectedPassword = process.env.ADMIN_PASSWORD

      if (!expectedEmail || !expectedPassword) {
        sendJson(res, 503, { error: 'Admin login is not configured' })
        return
      }

      if (email.trim().toLowerCase() !== expectedEmail.toLowerCase() || password !== expectedPassword) {
        sendJson(res, 401, { error: 'Invalid admin email or password' })
        return
      }

      const token = signToken({
        sub: 'admin',
        email: expectedEmail,
        role: 'admin',
        iat: Date.now()
      })

      const response = {
        token,
        user: { id: 'admin', email: expectedEmail, role: 'admin' }
      }
      const bodyStr = JSON.stringify(response)
      if (idempotencyKey) setIdempotent(idempotencyKey, 200, bodyStr)
      sendJson(res, 200, response)
      return
    }

    /* ---- Customer register ---- */
    if (body.action === 'register') {
      const validation = await validateBody(req, RegisterSchema)
      if (!validation.ok) {
        const err = validation as { ok: false; errors: string[] }
        sendJson(res, 400, { error: 'Validation failed', details: err.errors })
        return
      }
      const { email, password, full_name, phone } = validation.data

      const existing = Array.from(users.values()).find((u) => u.email === email.toLowerCase())
      if (existing) {
        sendJson(res, 409, { error: 'Email already registered' })
        return
      }

      const id = crypto.randomUUID()
      users.set(id, {
        id,
        email: email.toLowerCase(),
        passwordHash: hashPassword(password),
        role: 'customer',
        createdAt: Date.now()
      })

      const token = signToken({ sub: id, email: email.toLowerCase(), role: 'customer', iat: Date.now() })
      sendJson(res, 201, {
        token,
        user: { id, email: email.toLowerCase(), role: 'customer', full_name, phone }
      })
      return
    }

    /* ---- Customer login ---- */
    if (body.action === 'login') {
      const validation = await validateBody(req, RegisterSchema)
      if (!validation.ok) {
        const err = validation as { ok: false; errors: string[] }
        sendJson(res, 400, { error: 'Validation failed', details: err.errors })
        return
      }
      const { email, password } = validation.data
      const user = Array.from(users.values()).find((u) => u.email === email.toLowerCase())
      if (!user || user.passwordHash !== hashPassword(password)) {
        sendJson(res, 401, { error: 'Invalid email or password' })
        return
      }
      const token = signToken({ sub: user.id, email: user.email, role: user.role, iat: Date.now() })
      sendJson(res, 200, {
        token,
        user: { id: user.id, email: user.email, role: user.role }
      })
      return
    }

    /* ---- Logout (client-side token discard; server acknowledges) ---- */
    if (body.action === 'logout') {
      sendJson(res, 200, { ok: true, message: 'Logged out' })
      return
    }

    sendJson(res, 400, { error: 'Unknown action' })
  } catch {
    sendJson(res, 400, { error: 'Invalid request payload' })
  }
}

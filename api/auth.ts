import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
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
  isProduction,
  ADMIN_TOKEN_TTL_MS,
  idempotent,
  setIdempotent,
  type ApiRequest
} from './_utils.js'
import { clientIp } from './_utils.js'
import { pool, query } from './db.js'

/* Admin credentials must be configured via ADMIN_EMAIL / ADMIN_PASSWORD.
   There is intentionally no hard-coded fallback credential. */

/* In-memory user store: LOCAL DEV ONLY (no DATABASE_URL). Production uses public.profiles. */
const users: Map<string, { id: string; email: string; passwordHash: string; role: string; createdAt: number }> = new Map()

const BCRYPT_ROUNDS = 10
/* Pre-computed hash so login for unknown emails costs the same as for known ones. */
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS)

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest()
  const hb = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(ha, hb)
}

type StoredUser = { id: string; email: string; passwordHash: string; role: string }

async function findUser(email: string): Promise<StoredUser | null> {
  if (pool) {
    const r = await query(
      'SELECT id, email, password_hash, role FROM public.profiles WHERE lower(email) = $1 LIMIT 1',
      [email]
    )
    const row = r.rows[0] as { id: string; email: string; password_hash: string | null; role: string } | undefined
    if (!row || !row.password_hash) return null
    return { id: row.id, email: row.email, passwordHash: row.password_hash, role: row.role }
  }
  return Array.from(users.values()).find((u) => u.email === email) ?? null
}

export default async function handler(
  req: ApiRequest,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = clientIp(req)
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

      const emailOk = safeEqual(email.trim().toLowerCase(), expectedEmail.trim().toLowerCase())
      const passOk = safeEqual(password, expectedPassword)
      if (!emailOk || !passOk) {
        sendJson(res, 401, { error: 'Invalid admin email or password' })
        return
      }

      const token = signToken({
        sub: 'admin',
        email: expectedEmail,
        role: 'admin'
      }, ADMIN_TOKEN_TTL_MS)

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

      if (isProduction() && !pool) {
        sendJson(res, 503, { error: 'Accounts are temporarily unavailable' })
        return
      }
      const normEmail = email.trim().toLowerCase()
      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)
      let id: string = crypto.randomUUID()

      if (pool) {
        try {
          const r = await query(
            `INSERT INTO public.profiles (id, email, password_hash, full_name, phone, role)
             VALUES ($1,$2,$3,$4,$5,'customer') RETURNING id`,
            [id, normEmail, passwordHash, full_name ?? null, phone ?? null]
          )
          id = String((r.rows[0] as { id: string }).id)
        } catch (err) {
          if ((err as { code?: string }).code === '23505') {
            sendJson(res, 409, { error: 'Email already registered' })
            return
          }
          throw err
        }
      } else {
        if (await findUser(normEmail)) {
          sendJson(res, 409, { error: 'Email already registered' })
          return
        }
        users.set(id, { id, email: normEmail, passwordHash, role: 'customer', createdAt: Date.now() })
      }

      const token = signToken({ sub: id, email: normEmail, role: 'customer' })
      sendJson(res, 201, {
        token,
        user: { id, email: normEmail, role: 'customer', full_name, phone }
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
      if (isProduction() && !pool) {
        sendJson(res, 503, { error: 'Accounts are temporarily unavailable' })
        return
      }
      const user = await findUser(email.trim().toLowerCase())
      const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH)
      if (!user || !ok) {
        sendJson(res, 401, { error: 'Invalid email or password' })
        return
      }
      const token = signToken({ sub: user.id, email: user.email, role: user.role })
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
  } catch (err) {
    if (err instanceof SyntaxError) {
      sendJson(res, 400, { error: 'Invalid request payload' })
      return
    }
    console.error('[api/auth] failed:', err)
    sendJson(res, 500, { error: 'Something went wrong. Please try again.' })
  }
}

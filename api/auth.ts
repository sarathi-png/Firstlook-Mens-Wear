import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import {
  sendJson,
  readJsonBody,
  signToken,
  verifyToken,
  getBearerToken,
  validateData,
  RegisterSchema,
  AdminLoginSchema,
  RequestOtpSchema,
  ResetPasswordSchema,
  handleCorsPreflight,
  rateLimit,
  isProduction,
  ADMIN_TOKEN_TTL_MS,
  idempotent,
  setIdempotent,
  type ApiRequest
} from './_utils.js'
import { clientIp } from './_utils.js'
import { pool, query, getClient } from './_db.js'
import {
  OtpError,
  normalizeIdentifier,
  maskDestination,
  hashOtp,
  otpMatches,
  generateOtp,
  sendOtpMessage,
  emailConfigured,
  smsConfigured,
  type NormalizedIdentifier
} from './_otp.js'

/* Admin credentials must be configured via ADMIN_EMAIL / ADMIN_PASSWORD.
   There is intentionally no hard-coded fallback credential. */

/* In-memory user store: LOCAL DEV ONLY (no DATABASE_URL). Production uses public.profiles. */
const users: Map<
  string,
  {
    id: string
    email: string
    passwordHash: string
    role: string
    createdAt: number
    fullName?: string | null
    phone?: string | null
  }
> = new Map()

/* Local-dev OTP store (used only when DATABASE_URL is absent). */
const localOtps = new Map<
  string,
  { channel: 'email' | 'sms'; otpHash: string; expiresAt: number; attempts: number }
>()

let resetTableReady = false

async function ensureResetTable(): Promise<void> {
  if (resetTableReady) return
  await query(`
    CREATE TABLE IF NOT EXISTS public.password_reset_otps (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
      channel text NOT NULL CHECK (channel IN ('email', 'sms')),
      destination text NOT NULL,
      otp_hash text NOT NULL,
      expires_at timestamptz NOT NULL,
      attempts int NOT NULL DEFAULT 0,
      used_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `)
  await query(
    'CREATE INDEX IF NOT EXISTS password_reset_otps_user_idx ON public.password_reset_otps (user_id, created_at DESC)'
  )
  resetTableReady = true
}

type OtpUser = { id: string; email: string; phone: string | null; full_name: string | null }

async function findOtpUser(ident: NormalizedIdentifier): Promise<OtpUser | null> {
  if (pool) {
    const r =
      ident.channel === 'email'
        ? await query(
            `SELECT id, email, phone, full_name FROM public.profiles
             WHERE role = 'customer' AND lower(email) = $1 LIMIT 1`,
            [ident.value]
          )
        : await query(
            `SELECT id, email, phone, full_name FROM public.profiles
             WHERE role = 'customer'
               AND (
                 regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') = $2
                 OR right(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10) = $1
               )
             LIMIT 1`,
            [ident.last10, ident.value]
          )
    const row = r.rows[0] as OtpUser | undefined
    return row ?? null
  }
  const u = Array.from(users.values()).find((x) => {
    if (x.role !== 'customer') return false
    if (ident.channel === 'email') return x.email === ident.value
    const digits = (x.phone || '').replace(/\D/g, '')
    return Boolean(digits) && (digits === ident.value || digits.endsWith(ident.last10))
  })
  return u ? { id: u.id, email: u.email, phone: u.phone ?? null, full_name: u.fullName ?? null } : null
}

async function handleRequestOtp(identifier: string) {
  const ident = normalizeIdentifier(identifier)
  const user = await findOtpUser(ident)
  const generic = {
    ok: true,
    message: 'If an account matches, a 6-digit OTP has been sent.',
    channel: ident.channel,
    destination: maskDestination(ident.channel, ident.value),
    expiresInMinutes: 10,
    devOtp: undefined as string | undefined
  }
  if (!user) return generic

  /* If a customer enters their mobile number but no SMS provider is set up,
     deliver the OTP to their registered email address instead of failing.
     This lets a free email provider handle both email and mobile resets. */
  let channel = ident.channel
  const smsTarget = (user.phone || '').replace(/\D/g, '') || ident.value
  let destination = ident.channel === 'email' ? user.email : smsTarget
  if (ident.channel === 'sms' && !smsConfigured() && emailConfigured() && user.email) {
    channel = 'email'
    destination = user.email
  }

  const otp = generateOtp()
  const otpHash = hashOtp(otp)
  const expiresAt = Date.now() + 10 * 60 * 1000

  if (pool) {
    await ensureResetTable()
    await query('DELETE FROM public.password_reset_otps WHERE user_id = $1 AND used_at IS NULL', [user.id])
    await query(
      `INSERT INTO public.password_reset_otps (user_id, channel, destination, otp_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [user.id, channel, destination, otpHash, new Date(expiresAt).toISOString()]
    )
  } else {
    localOtps.set(user.id, { channel, otpHash, expiresAt, attempts: 0 })
  }

  try {
    await sendOtpMessage(channel, destination, otp)
    const masked = maskDestination(channel, destination)
    return {
      ...generic,
      channel,
      destination: masked,
      message:
        channel === 'email'
          ? `OTP sent to your registered email ${masked}. It is valid for 10 minutes.`
          : `OTP sent to ${masked}. It is valid for 10 minutes.`
    }
  } catch (err) {
    if (err instanceof OtpError && err.status === 503 && !isProduction()) {
      console.warn(`[api/auth] OTP provider not configured; dev OTP for ${user.email}: ${otp}`)
      return {
        ...generic,
        channel,
        devOtp: otp,
        message: `OTP delivery is not configured on this environment, so here is your development OTP for ${maskDestination(channel, destination)}.`
      }
    }
    if (pool) {
      await query('DELETE FROM public.password_reset_otps WHERE user_id = $1 AND used_at IS NULL', [user.id]).catch(
        () => undefined
      )
    }
    throw err
  }
}

async function handleResetPassword(identifier: string, otp: string, newPassword: string) {
  const ident = normalizeIdentifier(identifier)
  const user = await findOtpUser(ident)
  if (!user) throw new OtpError(400, 'Invalid or expired OTP. Request a new one.')

  const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)

  if (pool) {
    await ensureResetTable()
    const r = await query(
      `SELECT id, otp_hash, attempts, expires_at FROM public.password_reset_otps
       WHERE user_id = $1 AND used_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [user.id]
    )
    const row = r.rows[0] as
      | { id: string; otp_hash: string; attempts: number; expires_at: string }
      | undefined
    if (!row) throw new OtpError(400, 'Invalid or expired OTP. Request a new one.')
    if (Number(row.attempts) >= 5) {
      throw new OtpError(429, 'Too many incorrect attempts. Please request a new OTP.')
    }
    if (new Date(row.expires_at).getTime() < Date.now()) {
      throw new OtpError(400, 'This OTP has expired. Please request a new one.')
    }
    if (!otpMatches(otp, row.otp_hash)) {
      await query('UPDATE public.password_reset_otps SET attempts = attempts + 1 WHERE id = $1', [row.id])
      throw new OtpError(400, 'Incorrect OTP. Please check and try again.')
    }

    const client = await getClient()
    try {
      await client.query('BEGIN')
      await client.query(
        'UPDATE public.profiles SET password_hash = $1, updated_at = now() WHERE id = $2',
        [newHash, user.id]
      )
      await client.query('UPDATE public.password_reset_otps SET used_at = now() WHERE id = $1', [row.id])
      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined)
      throw err
    } finally {
      client.release()
    }
  } else {
    const entry = localOtps.get(user.id)
    if (!entry) {
      throw new OtpError(400, 'Invalid or expired OTP. Request a new one.')
    }
    if (entry.attempts >= 5) {
      throw new OtpError(429, 'Too many incorrect attempts. Please request a new OTP.')
    }
    if (entry.expiresAt < Date.now()) {
      throw new OtpError(400, 'This OTP has expired. Please request a new one.')
    }
    if (!otpMatches(otp, entry.otpHash)) {
      entry.attempts += 1
      throw new OtpError(400, 'Incorrect OTP. Please check and try again.')
    }
    const existing = users.get(user.id)
    if (!existing) throw new OtpError(400, 'Invalid or expired OTP. Request a new one.')
    users.set(user.id, { ...existing, passwordHash: newHash })
    localOtps.delete(user.id)
  }

  return { ok: true, message: 'Password updated successfully. You can now sign in.' }
}

const BCRYPT_ROUNDS = 10
/* Pre-computed hash so login for unknown emails costs the same as for known ones. */
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS)

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest()
  const hb = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(ha, hb)
}

type StoredUser = {
  id: string
  email: string
  passwordHash: string
  role: string
  full_name?: string | null
  phone?: string | null
}

async function findUser(email: string): Promise<StoredUser | null> {
  if (pool) {
    const r = await query(
      'SELECT id, email, password_hash, role, full_name, phone FROM public.profiles WHERE lower(email) = $1 LIMIT 1',
      [email]
    )
    const row = r.rows[0] as
      | {
          id: string
          email: string
          password_hash: string | null
          role: string
          full_name: string | null
          phone: string | null
        }
      | undefined
    if (!row || !row.password_hash) return null
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role,
      full_name: row.full_name,
      phone: row.phone
    }
  }
  const u = Array.from(users.values()).find((x) => x.email === email)
  return u ? { ...u, full_name: u.fullName ?? null, phone: u.phone ?? null } : null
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
    let user = decoded
    if (decoded.role === 'customer' && typeof decoded.sub === 'string') {
      try {
        if (pool) {
          const r = await query(
            'SELECT full_name, phone FROM public.profiles WHERE id = $1 LIMIT 1',
            [decoded.sub]
          )
          const row = r.rows[0] as { full_name: string | null; phone: string | null } | undefined
          if (row) user = { ...decoded, full_name: row.full_name, phone: row.phone }
        } else {
          const local = users.get(decoded.sub)
          if (local) user = { ...decoded, full_name: local.fullName ?? null, phone: local.phone ?? null }
        }
      } catch {
        /* profile enrichment is best-effort; session stays valid */
      }
    }
    sendJson(res, 200, { valid: true, user })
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
    const body = await readJsonBody<Record<string, unknown>>(req)

    /* ---- Admin login (custom JWT) ---- */
    if (body.action === 'admin_login') {
      const validation = validateData(AdminLoginSchema, body)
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
      const validation = validateData(RegisterSchema, body)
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
        users.set(id, {
          id,
          email: normEmail,
          passwordHash,
          role: 'customer',
          createdAt: Date.now(),
          fullName: full_name ?? null,
          phone: phone ?? null
        })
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
      const validation = validateData(RegisterSchema, body)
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
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          full_name: user.full_name ?? null,
          phone: user.phone ?? null
        }
      })
      return
    }

    /* ---- Password reset: request a 6-digit OTP via email or mobile ---- */
    if (body.action === 'request_otp') {
      const validation = validateData(RequestOtpSchema, body)
      if (!validation.ok) {
        const err = validation as { ok: false; errors: string[] }
        sendJson(res, 400, { error: err.errors[0] || 'Enter a valid email or mobile number', details: err.errors })
        return
      }
      const result = await handleRequestOtp(validation.data.identifier)
      sendJson(res, 200, result)
      return
    }

    /* ---- Password reset: verify OTP + set a new password ---- */
    if (body.action === 'reset_password') {
      const validation = validateData(ResetPasswordSchema, body)
      if (!validation.ok) {
        const err = validation as { ok: false; errors: string[] }
        sendJson(res, 400, { error: err.errors[0] || 'Validation failed', details: err.errors })
        return
      }
      const result = await handleResetPassword(
        validation.data.identifier,
        validation.data.otp,
        validation.data.newPassword
      )
      sendJson(res, 200, result)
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
    if (err instanceof OtpError) {
      sendJson(res, err.status, { error: err.message })
      return
    }
    console.error('[api/auth] failed:', err)
    sendJson(res, 500, { error: 'Something went wrong. Please try again.' })
  }
}

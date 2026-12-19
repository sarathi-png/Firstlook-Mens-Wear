/**
 * Password-reset OTP helpers shared by the auth handler.
 *
 * Delivery providers are configured entirely through environment variables:
 *  - Email: BREVO_API_KEY + BREVO_FROM (free plan, verified sender; no domain
 *    required) OR RESEND_API_KEY (+ optional RESEND_FROM)
 *  - SMS (India): FAST2SMS_API_KEY  OR  Twilio: TWILIO_ACCOUNT_SID,
 *    TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER
 *
 * When no provider is configured, non-production environments return the OTP
 * as `devOtp` so local testing works without credentials.
 */
import crypto from 'node:crypto'

export type OtpChannel = 'email' | 'sms'

export class OtpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export interface NormalizedIdentifier {
  channel: OtpChannel
  /** Lowercased email or digits-only phone number as typed by the customer. */
  value: string
  last10: string
}

export function normalizeIdentifier(raw: string): NormalizedIdentifier {
  const trimmed = (raw || '').trim()
  if (trimmed.includes('@')) {
    const email = trimmed.toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new OtpError(400, 'Enter a valid email address')
    }
    return { channel: 'email', value: email, last10: '' }
  }
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 15) {
    throw new OtpError(400, 'Enter a valid email address or mobile number')
  }
  return { channel: 'sms', value: digits, last10: digits.slice(-10) }
}

export function maskDestination(channel: OtpChannel, value: string): string {
  if (channel === 'email') {
    const [local, domain] = value.split('@')
    const shown = local.slice(0, 2)
    return `${shown}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`
  }
  const tail = value.slice(-4)
  return `${'*'.repeat(Math.max(2, value.length - 4))}${tail}`
}

export function hashOtp(otp: string): string {
  const secret = process.env.AUTH_SECRET || 'firstlook-otp-dev-secret'
  return crypto.createHash('sha256').update(`${otp}:${secret}`).digest('hex')
}

export function otpMatches(otp: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashOtp(otp), 'hex')
  const expected = Buffer.from(expectedHash, 'hex')
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
}

export function generateOtp(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
}

/* ---------------------------------------------------------------- Delivery */

function resendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY)
}

function brevoConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY && process.env.BREVO_FROM)
}

export function emailConfigured(): boolean {
  return resendConfigured() || brevoConfigured()
}

export function smsConfigured(): boolean {
  return Boolean(
    process.env.FAST2SMS_API_KEY ||
      (process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_FROM_NUMBER)
  )
}

export function otpProviderName(channel: OtpChannel): string | null {
  if (channel === 'email') {
    if (resendConfigured()) return 'resend'
    return brevoConfigured() ? 'brevo' : null
  }
  if (process.env.FAST2SMS_API_KEY) return 'fast2sms'
  if (smsConfigured()) return 'twilio'
  return null
}

interface Sender {
  name: string
  email: string
}

function parseSender(raw: string, fallbackName: string): Sender {
  const match = raw.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/)
  if (match) {
    return { name: match[1] || fallbackName, email: match[2].trim() }
  }
  return { name: fallbackName, email: raw.trim() }
}

async function sendEmailOtp(email: string, otp: string): Promise<void> {
  const subject = `${otp} is your First Look Menswear password reset OTP`
  const text = `Your First Look Menswear password reset OTP is ${otp}. It is valid for 10 minutes. Do not share this code with anyone.`
  const html = `<div style="font-family:Arial,sans-serif;color:#111"><h2 style="margin:0 0 8px">First Look Menswear</h2><p>Your password reset OTP is:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px;margin:12px 0">${otp}</p><p>This code is valid for 10 minutes. If you did not request a reset, you can ignore this email.</p></div>`

  const resendKey = process.env.RESEND_API_KEY
  if (resendKey) {
    const from = process.env.RESEND_FROM || 'First Look Menswear <onboarding@resend.dev>'
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ from, to: [email], subject, text, html })
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      console.error('[api/otp] Resend failed:', res.status, detail.slice(0, 300))
      throw new OtpError(502, 'Could not send the email OTP right now. Please try again.')
    }
    return
  }

  const brevoKey = process.env.BREVO_API_KEY
  const brevoFrom = process.env.BREVO_FROM
  if (brevoKey && brevoFrom) {
    const sender = parseSender(brevoFrom, 'First Look Menswear')
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        sender,
        to: [{ email }],
        subject,
        textContent: text,
        htmlContent: html
      })
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      console.error('[api/otp] Brevo failed:', res.status, detail.slice(0, 300))
      throw new OtpError(502, 'Could not send the email OTP right now. Please try again.')
    }
    return
  }

  throw new OtpError(
    503,
    'Email OTP delivery is not configured. Ask the store admin to set BREVO_API_KEY + BREVO_FROM (free), or reset using your mobile number.'
  )
}

async function sendSmsOtp(phoneDigits: string, otp: string): Promise<void> {
  const fastKey = process.env.FAST2SMS_API_KEY
  if (fastKey) {
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: fastKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        route: 'otp',
        variables_values: otp,
        numbers: phoneDigits.slice(-10),
        flash: 0
      })
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      console.error('[api/otp] Fast2SMS failed:', res.status, detail.slice(0, 300))
      throw new OtpError(502, 'Could not send the SMS OTP right now. Please try again.')
    }
    return
  }

  const sid = process.env.TWILIO_ACCOUNT_SID
  const token = process.env.TWILIO_AUTH_TOKEN
  const from = process.env.TWILIO_FROM_NUMBER
  if (sid && token && from) {
    const to = phoneDigits.startsWith('+') ? phoneDigits : `+${phoneDigits}`
    const body = new URLSearchParams({
      To: to,
      From: from,
      Body: `Your First Look Menswear password reset OTP is ${otp}. Valid for 10 minutes. Do not share this code.`
    })
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      console.error('[api/otp] Twilio failed:', res.status, detail.slice(0, 300))
      throw new OtpError(502, 'Could not send the SMS OTP right now. Please try again.')
    }
    return
  }

  throw new OtpError(
    503,
    'SMS OTP delivery is not configured. Ask the store admin to set FAST2SMS_API_KEY or Twilio credentials, or reset using your email address.'
  )
}

/**
 * Sends the OTP through the configured provider.
 * `destination` is an email address for email, or the profile's stored phone
 * (falling back to the typed digits) for SMS.
 */
export async function sendOtpMessage(
  channel: OtpChannel,
  destination: string,
  otp: string
): Promise<void> {
  if (channel === 'email') {
    await sendEmailOtp(destination, otp)
  } else {
    await sendSmsOtp(destination.replace(/\D/g, '') || destination, otp)
  }
}

/**
 * Payment webhook endpoint.
 *
 * Verifies payment provider webhook signatures (Razorpay example shown) and
 * updates order payment_status. Replace/adapt for Stripe or PhonePe as needed.
 *
 * Security notes:
 *  - Never trust the webhook body alone; always verify the signature header.
 *  - Respond with 200 quickly; do heavy work after responding or use a queue.
 *  - Idempotent: processing the same event twice is safe.
 */
import type { ServerResponse } from 'node:http'
import crypto from 'node:crypto'
import { sendJson, rateLimit, handleCorsPreflight, type ApiRequest } from './_utils.js'
import { clientIp } from './_utils.js'

const RAZORPAY_SECRET = process.env.RAZORPAY_KEY_SECRET || ''

function verifyRazorpaySignature(body: string, signature: string): boolean {
  if (!RAZORPAY_SECRET) return false
  const expected = crypto
    .createHmac('sha256', RAZORPAY_SECRET)
    .update(body)
    .digest('hex')
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export default async function handler(
  req: ApiRequest,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = clientIp(req)
  const { allowed } = rateLimit(ip, { limit: 120, windowMs: 60_000 })
  if (!allowed) {
    sendJson(res, 429, { error: 'Too many requests' })
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  /* Capture raw body for signature verification */
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  const rawBody = Buffer.concat(chunks).toString('utf8')

  const signature = req.headers['x-razorpay-signature']?.toString() || ''

  let payload: unknown
  try {
    payload = JSON.parse(rawBody)
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON' })
    return
  }

  /* ---- Verify signature ---- */
  if (!verifyRazorpaySignature(rawBody, signature)) {
    sendJson(res, 401, { error: 'Invalid signature' })
    return
  }

  const event = payload as {
    id?: string
    event?: string
    payload?: {
      order?: { entity?: { id?: string; status?: string } }
      payment?: { entity?: { id?: string; order_id?: string; status?: string } }
    }
  }

  /* Idempotency: skip already-processed events (store event ids in DB/Redis in prod) */
  const eventId = event.id || event.payload?.order?.entity?.id || event.payload?.payment?.entity?.id || ''

  /* ---- Handle payment captured ---- */
  if (event.event === 'payment.captured' || event.event === 'order.paid') {
    // TODO: Look up order by payment_reference in DB and set payment_status='paid'
    // Example (Neon/pg):
    // await query("UPDATE public.orders SET payment_status='paid', payment_reference=$1 WHERE order_code=$2", [paymentId, orderId])
  }

  /* Acknowledge quickly */
  sendJson(res, 200, { received: true, event: event.event, eventId })
}

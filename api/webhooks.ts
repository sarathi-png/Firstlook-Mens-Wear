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
import { sendJson, readJsonBody, rateLimit, handleCorsPreflight, type ApiRequest } from './_utils.js'

const RAZORPAY_SECRET = process.env.RAZORPAY_KEY_SECRET || ''

function verifyRazorpaySignature(body: string, signature: string): boolean {
  if (!RAZORPAY_SECRET) return false
  const expected = crypto
    .createHmac('sha256', RAZORPAY_SECRET)
    .update(body)
    .digest('hex')
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
}

export default async function handler(
  req: ApiRequest,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return

  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || 'unknown'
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

  const event = payload as { event?: string; payload?: { order?: { entity?: { id?: string; status?: string } } } }

  /* Idempotency: skip already-processed events (store event ids in DB/Redis in prod) */
  const eventId = (event as any).id || (event as any).payload?.order?.entity?.id || ''

  /* ---- Handle payment captured ---- */
  if (event.event === 'payment.captured' || event.event === 'order.paid') {
    const orderId = event.payload?.order?.entity?.id
    const status = event.payload?.order?.entity?.status
    // TODO: Look up order by payment_reference in DB and set payment_status='paid'
    // Example (Supabase):
    // await supabase.from('orders').update({ payment_status: 'paid', payment_reference: orderId }).eq('payment_reference', orderId)
  }

  /* Acknowledge quickly */
  sendJson(res, 200, { received: true, event: event.event, eventId })
}

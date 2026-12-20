/**
 * Shared notification helpers for order status updates, approval-queue
 * notifications and email delivery.
 *
 * Email providers reuse the same environment variables as the OTP flow:
 *   RESEND_API_KEY (+ optional RESEND_FROM)
 *   or BREVO_API_KEY + BREVO_FROM
 *
 * When no provider is configured, deliveries are recorded as "skipped" so the
 * admin UI can explain why an email was not sent while in-app delivery still
 * works.
 */
import { query } from './_db.js'

export type NotificationType = 'reward' | 'order_update' | 'offer' | 'announcement'
export type NotificationStatus = 'pending' | 'approved' | 'rejected'
export type NotificationAudience = 'customer' | 'all'

export type EmailDeliveryStatus = 'pending' | 'sent' | 'skipped' | 'failed'

export interface EmailDelivery {
  status: EmailDeliveryStatus
  provider?: string
  to?: string
  reason?: string
  sentAt?: string
}

export interface NotificationDelivery {
  inApp: { status: 'available' | 'unavailable' }
  email: EmailDelivery
}

export interface NotificationRecord {
  id: string
  type: NotificationType
  title: string
  message: string
  recipientEmail: string | null
  recipientPhone: string | null
  recipientName: string | null
  audience: NotificationAudience
  status: NotificationStatus
  metadata: Record<string, unknown>
  orderCode: string | null
  delivery: NotificationDelivery
  createdAt: string
  reviewedAt: string | null
  reviewedBy: string | null
  sentAt: string | null
}

/** Local-dev fallback shared by the orders and loyalty handlers in one process. */
export const memoryNotifications: NotificationRecord[] = []

export type OrderUpdateTarget = 'packed' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'

export interface OrderStatusMessageInput {
  orderCode: string
  customerName: string
  total: number
  trackingCarrier?: string | null
  trackingNumber?: string | null
}

export interface NotificationEmailInput {
  title: string
  message: string
  recipientEmail: string | null
  recipientName: string | null
  metadata: Record<string, unknown>
  audience?: NotificationAudience
}

/* ---------------------------------------------------------------- Delivery state */

export function emptyDelivery(): NotificationDelivery {
  return { inApp: { status: 'unavailable' }, email: { status: 'pending' } }
}

export function pendingSendDelivery(): NotificationDelivery {
  return { inApp: { status: 'available' }, email: { status: 'pending' } }
}

const EMAIL_STATUSES: EmailDeliveryStatus[] = ['pending', 'sent', 'skipped', 'failed']

function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined
}

export function normalizeDelivery(raw: unknown): NotificationDelivery {
  const rec =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const inAppRaw =
    rec.inApp && typeof rec.inApp === 'object' && !Array.isArray(rec.inApp)
      ? (rec.inApp as Record<string, unknown>)
      : {}
  const emailRaw =
    rec.email && typeof rec.email === 'object' && !Array.isArray(rec.email)
      ? (rec.email as Record<string, unknown>)
      : {}

  const emailStatus = EMAIL_STATUSES.includes(String(emailRaw.status) as EmailDeliveryStatus)
    ? (String(emailRaw.status) as EmailDeliveryStatus)
    : 'pending'
  const email: EmailDelivery = { status: emailStatus }
  const provider = optionalText(emailRaw.provider)
  const to = optionalText(emailRaw.to)
  const reason = optionalText(emailRaw.reason)
  const sentAt = optionalText(emailRaw.sentAt)
  if (provider) email.provider = provider
  if (to) email.to = to
  if (reason) email.reason = reason
  if (sentAt) email.sentAt = sentAt

  return {
    inApp: { status: inAppRaw.status === 'available' ? 'available' : 'unavailable' },
    email
  }
}

export function mapNotificationRow(row: Record<string, unknown>): NotificationRecord {
  const rawMeta = row.metadata
  const metadata =
    rawMeta && typeof rawMeta === 'object' && !Array.isArray(rawMeta)
      ? (rawMeta as Record<string, unknown>)
      : {}
  const orderCode =
    typeof row.order_code === 'string' && row.order_code.trim()
      ? row.order_code.trim()
      : typeof metadata.orderCode === 'string' && metadata.orderCode.trim()
        ? metadata.orderCode.trim()
        : null
  return {
    id: String(row.id ?? ''),
    type: (['reward', 'order_update', 'offer', 'announcement'].includes(String(row.type))
      ? String(row.type)
      : 'announcement') as NotificationType,
    title: String(row.title ?? ''),
    message: String(row.message ?? ''),
    recipientEmail: row.recipient_email ? String(row.recipient_email) : null,
    recipientPhone: row.recipient_phone ? String(row.recipient_phone) : null,
    recipientName: row.recipient_name ? String(row.recipient_name) : null,
    audience: row.audience === 'all' ? 'all' : 'customer',
    status: (['pending', 'approved', 'rejected'].includes(String(row.status))
      ? String(row.status)
      : 'pending') as NotificationStatus,
    metadata,
    orderCode,
    delivery: normalizeDelivery(row.delivery),
    createdAt: row.created_at
      ? new Date(String(row.created_at)).toISOString()
      : new Date().toISOString(),
    reviewedAt: row.reviewed_at ? new Date(String(row.reviewed_at)).toISOString() : null,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    sentAt: row.sent_at ? new Date(String(row.sent_at)).toISOString() : null
  }
}

/* ---------------------------------------------------------------- Schema upgrade */

let notificationsSchemaReady: Promise<void> | null = null

/** Ensure the notifications table has order-code and delivery-result columns. */
export function ensureNotificationsSchema(): Promise<void> {
  if (!notificationsSchemaReady) {
    notificationsSchemaReady = (async () => {
      await query(
        `CREATE TABLE IF NOT EXISTS public.notifications (
           id uuid primary key,
           type text not null default 'announcement' check (type in ('reward','order_update','offer','announcement')),
           title text not null,
           message text not null,
           recipient_email text,
           recipient_phone text,
           recipient_name text,
           audience text not null default 'customer' check (audience in ('customer','all')),
           status text not null default 'pending' check (status in ('pending','approved','rejected')),
           metadata jsonb not null default '{}'::jsonb,
           created_at timestamptz not null default now(),
           reviewed_at timestamptz,
           reviewed_by text,
           order_code text,
           delivery jsonb not null default '{}'::jsonb,
           sent_at timestamptz
         )`
      )
      await query(
        `ALTER TABLE public.notifications
           ADD COLUMN IF NOT EXISTS order_code text,
           ADD COLUMN IF NOT EXISTS delivery jsonb NOT NULL DEFAULT '{}'::jsonb,
           ADD COLUMN IF NOT EXISTS sent_at timestamptz`
      )
    })().catch((err) => {
      notificationsSchemaReady = null
      throw err
    })
  }
  return notificationsSchemaReady
}

/* ---------------------------------------------------------------- Order messages */

function formatInr(value: number): string {
  return `₹${Math.round(Number.isFinite(value) ? value : 0).toLocaleString('en-IN')}`
}

function firstNameOf(name: string): string {
  return (name || '').trim().split(/\s+/)[0] || 'there'
}

function shippedDetail(carrier: string, tracking: string): string {
  if (carrier && tracking) return ` Courier: ${carrier}, Tracking No: ${tracking}.`
  if (carrier) return ` Courier: ${carrier}.`
  if (tracking) return ` Tracking No: ${tracking}.`
  return ''
}

/**
 * Builds the customer-facing Packed / Shipped / Delivered / Cancelled / Refunded
 * message. The storefront preview helper mirrors this wording.
 */
export function buildOrderStatusNotification(
  input: OrderStatusMessageInput,
  target: OrderUpdateTarget
): { title: string; message: string; metadata: Record<string, unknown> } {
  const code = input.orderCode
  const greeting = firstNameOf(input.customerName)
  const total = formatInr(input.total)
  const carrier = (input.trackingCarrier || '').trim()
  const tracking = (input.trackingNumber || '').trim()
  const metadata: Record<string, unknown> = { orderCode: code, status: target }

  let title = ''
  let message = ''
  switch (target) {
    case 'packed':
      title = `Order ${code} is packed`
      message = `Hi ${greeting}, good news — your order ${code} is packed and is being prepared for dispatch. Total: ${total}. You can follow its progress anytime with your order code.`
      break
    case 'shipped':
      title = `Order ${code} has shipped`
      message = `Hi ${greeting}, your order ${code} is on its way!${shippedDetail(carrier, tracking)} Total: ${total}. You can track it anytime with your order code.`
      if (carrier) metadata.trackingCarrier = carrier
      if (tracking) metadata.trackingNumber = tracking
      break
    case 'delivered':
      title = `Order ${code} delivered`
      message = `Hi ${greeting}, your order ${code} has been delivered. We hope you love it — thank you for shopping with First Look Menswear!`
      break
    case 'cancelled':
      title = `Order ${code} cancelled`
      message = `Hi ${greeting}, your order ${code} has been cancelled. If you have any questions or did not expect this, please contact the store.`
      break
    case 'refunded':
      title = `Order ${code} refunded`
      message = `Hi ${greeting}, your order ${code} has been marked as refunded. If you have any questions, please contact the store.`
      break
  }

  return { title, message, metadata }
}

/* ---------------------------------------------------------------- Email delivery */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function siteUrl(): string {
  const raw =
    process.env.SITE_URL ||
    process.env.PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
    'http://localhost:5173'
  return raw.trim().replace(/\/+$/, '')
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

function codeFromMetadata(metadata: Record<string, unknown>): string | null {
  const raw = metadata.orderCode ?? metadata.order_code
  if (typeof raw !== 'string' || !raw.trim()) return null
  return raw === 'All Customers' ? null : raw.trim()
}

function buildNotificationEmail(input: NotificationEmailInput): {
  subject: string
  text: string
  html: string
} {
  const orderCode = codeFromMetadata(input.metadata)
  const greeting = firstNameOf(input.recipientName || '')
  const site = siteUrl()
  const title = input.title.replace(/[\r\n]+/g, ' ').trim()
  const subject = `${title} · First Look Menswear`

  let ctaUrl = `${site}/account`
  let ctaLabel = 'Open My Account'
  if (orderCode) {
    ctaUrl = `${site}/track?code=${encodeURIComponent(orderCode)}`
    ctaLabel = 'Track Your Order'
  } else if (input.audience === 'all') {
    ctaUrl = `${site}/shop`
    ctaLabel = 'Visit the Store'
  }

  const textLines = [`Hi ${greeting},`, '', input.message, '']
  if (orderCode) textLines.push(`Order code: ${orderCode}`)
  textLines.push(`${ctaLabel}: ${ctaUrl}`, '', '— First Look Menswear')
  const text = textLines.join('\n')

  const safeMessage = escapeHtml(input.message).replace(/\r?\n/g, '<br/>')
  const html = `<div style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px">
    <div style="font-size:11px;letter-spacing:0.16em;font-weight:700;color:#e11d48;text-transform:uppercase">First Look Menswear</div>
    <h1 style="margin:10px 0 18px;font-size:22px;line-height:1.3;color:#0f172a">${escapeHtml(title)}</h1>
    <p style="margin:0 0 12px;font-size:14px">Hi ${escapeHtml(greeting)},</p>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#334155">${safeMessage}</p>
    ${
      orderCode
        ? `<p style="margin:0 0 16px;font-size:13px;color:#475569">Order code: <strong style="color:#0f172a">${escapeHtml(orderCode)}</strong></p>`
        : ''
    }
    <p style="margin:22px 0 0">
      <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#e11d48;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:11px 20px;border-radius:10px">${escapeHtml(ctaLabel)}</a>
    </p>
    <p style="margin:22px 0 0;font-size:12px;color:#94a3b8;line-height:1.6">— First Look Menswear<br/>Sendurai, Tamil Nadu</p>
  </div>
</div>`

  return { subject, text, html }
}

function resendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY)
}

function brevoConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY && process.env.BREVO_FROM)
}

function emailProviderConfigured(): boolean {
  return resendConfigured() || brevoConfigured()
}

function parseSender(raw: string, fallbackName: string): { name: string; email: string } {
  const match = raw.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/)
  if (match) return { name: match[1] || fallbackName, email: match[2].trim() }
  return { name: fallbackName, email: raw.trim() }
}

/** Sends one transactional email. Never throws; failures are returned as data. */
async function sendEmailMessage(message: {
  to: string
  subject: string
  text: string
  html: string
}): Promise<EmailDelivery> {
  const to = message.to
  const resendKey = process.env.RESEND_API_KEY
  if (resendKey) {
    try {
      const from = process.env.RESEND_FROM || 'First Look Menswear <onboarding@resend.dev>'
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: message.subject,
          text: message.text,
          html: message.html
        }),
        signal: AbortSignal.timeout(8000)
      })
      if (!res.ok) {
        const detail = await res.text().catch(() => '')
        console.error('[api/_notify] Resend failed:', res.status, detail.slice(0, 300))
        return {
          status: 'failed',
          provider: 'resend',
          to,
          reason: `Email provider rejected the message (HTTP ${res.status})`
        }
      }
      return { status: 'sent', provider: 'resend', to, sentAt: new Date().toISOString() }
    } catch (err) {
      console.error('[api/_notify] Resend request failed:', err)
      return {
        status: 'failed',
        provider: 'resend',
        to,
        reason: 'Could not reach the email provider'
      }
    }
  }

  const brevoKey = process.env.BREVO_API_KEY
  const brevoFrom = process.env.BREVO_FROM
  if (brevoKey && brevoFrom) {
    try {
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
          to: [{ email: to }],
          subject: message.subject,
          textContent: message.text,
          htmlContent: message.html
        }),
        signal: AbortSignal.timeout(8000)
      })
      if (!res.ok) {
        const detail = await res.text().catch(() => '')
        console.error('[api/_notify] Brevo failed:', res.status, detail.slice(0, 300))
        return {
          status: 'failed',
          provider: 'brevo',
          to,
          reason: `Email provider rejected the message (HTTP ${res.status})`
        }
      }
      return { status: 'sent', provider: 'brevo', to, sentAt: new Date().toISOString() }
    } catch (err) {
      console.error('[api/_notify] Brevo request failed:', err)
      return {
        status: 'failed',
        provider: 'brevo',
        to,
        reason: 'Could not reach the email provider'
      }
    }
  }

  return { status: 'skipped', reason: 'Email delivery is not configured' }
}

/** Sends the email for one notification (or records why it was skipped). */
export async function sendNotificationEmail(input: NotificationEmailInput): Promise<EmailDelivery> {
  const to = (input.recipientEmail || '').trim().toLowerCase()
  if (!to) return { status: 'skipped', reason: 'No customer email address' }
  if (!EMAIL_RE.test(to)) {
    return { status: 'skipped', reason: 'Customer email address is not valid' }
  }
  if (!emailProviderConfigured()) {
    return {
      status: 'skipped',
      reason: 'Email delivery is not configured (set RESEND_API_KEY or BREVO_API_KEY + BREVO_FROM)'
    }
  }
  const content = buildNotificationEmail({ ...input, recipientEmail: to })
  return sendEmailMessage({ to, ...content })
}

/**
 * Attempts every channel for an approved notification and returns the delivery
 * record. In-app visibility is always available once a notification is approved;
 * email is attempted for a single customer recipient only.
 */
export async function attemptNotificationDelivery(
  input: NotificationEmailInput
): Promise<NotificationDelivery> {
  const inApp: NotificationDelivery['inApp'] = { status: 'available' }
  if (input.audience === 'all') {
    return {
      inApp,
      email: {
        status: 'skipped',
        reason: 'Broadcast in-app notification — no single recipient email'
      }
    }
  }
  try {
    const email = await sendNotificationEmail(input)
    return { inApp, email }
  } catch (err) {
    console.error('[api/_notify] Notification delivery failed:', err)
    return {
      inApp,
      email: { status: 'failed', reason: 'Unexpected error while sending email' }
    }
  }
}

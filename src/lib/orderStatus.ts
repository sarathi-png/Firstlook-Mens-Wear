/**
 * Shared order-status workflow helpers for the storefront and admin.
 *
 * Mirrors the server-side rules in api/orders.ts and the notification wording
 * in api/_notify.ts so admins preview exactly what the customer will receive.
 */
import type {
  EmailDelivery,
  NotificationDelivery,
  OrderStatusTarget
} from '@/lib/api'

export type OrderStatus =
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded'

export const ORDER_STAGES = ['Confirmed', 'Packed', 'Shipped', 'Delivered'] as const

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded'
}

/** Legacy `processing` orders are shown and treated as Packed. */
export function normalizeOrderStatus(raw: string): OrderStatus {
  const status = (raw || '').trim().toLowerCase()
  if (status === 'processing') return 'packed'
  if (status in ORDER_STATUS_LABELS) return status as OrderStatus
  return 'confirmed'
}

export function orderStatusLabel(raw: string): string {
  return ORDER_STATUS_LABELS[normalizeOrderStatus(raw)]
}

/** 0 Confirmed · 1 Packed · 2 Shipped · 3 Delivered · -1 Cancelled/Refunded. */
export function orderStageIndex(raw: string): number {
  const status = (raw || '').trim().toLowerCase()
  if (status === 'delivered') return 3
  if (status === 'shipped') return 2
  if (status === 'processing' || status === 'packed') return 1
  if (status === 'cancelled' || status === 'refunded') return -1
  return 0
}

const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatusTarget[]> = {
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: []
}

/** Targets the admin can move an order to from its current status. */
export function nextOrderStatuses(raw: string): OrderStatusTarget[] {
  return [...(ORDER_TRANSITIONS[normalizeOrderStatus(raw)] || [])]
}

export function isOrderStatusTarget(value: unknown): value is OrderStatusTarget {
  return (
    value === 'packed' ||
    value === 'shipped' ||
    value === 'delivered' ||
    value === 'cancelled' ||
    value === 'refunded'
  )
}

export function canTransitionOrder(from: string, to: string): boolean {
  if (!isOrderStatusTarget(to)) return false
  return nextOrderStatuses(from).includes(to)
}

/** Normalizes an order code to `#FL-YYYY-NNNNNN`, returning null when invalid. */
export function normalizeOrderCode(raw: string): string | null {
  let code = (raw || '').trim().toUpperCase().replace(/\s+/g, '')
  if (!code) return null
  if (!code.startsWith('#')) code = `#${code}`
  return /^#FL-\d{4}-\d{6}$/.test(code) ? code : null
}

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

export interface OrderStatusPreviewInput {
  orderCode: string
  customerName: string
  total: number
  trackingCarrier?: string | null
  trackingNumber?: string | null
}

/**
 * Exact title + message the customer receives when an order is moved to
 * `target`. Keep in sync with buildOrderStatusNotification in api/_notify.ts.
 */
export function buildOrderStatusPreview(
  input: OrderStatusPreviewInput,
  target: OrderStatusTarget
): { title: string; message: string } {
  const code = input.orderCode
  const greeting = firstNameOf(input.customerName)
  const total = formatInr(input.total)
  const carrier = (input.trackingCarrier || '').trim()
  const tracking = (input.trackingNumber || '').trim()

  switch (target) {
    case 'packed':
      return {
        title: `Order ${code} is packed`,
        message: `Hi ${greeting}, good news — your order ${code} is packed and is being prepared for dispatch. Total: ${total}. You can follow its progress anytime with your order code.`
      }
    case 'shipped':
      return {
        title: `Order ${code} has shipped`,
        message: `Hi ${greeting}, your order ${code} is on its way!${shippedDetail(carrier, tracking)} Total: ${total}. You can track it anytime with your order code.`
      }
    case 'delivered':
      return {
        title: `Order ${code} delivered`,
        message: `Hi ${greeting}, your order ${code} has been delivered. We hope you love it — thank you for shopping with First Look Menswear!`
      }
    case 'cancelled':
      return {
        title: `Order ${code} cancelled`,
        message: `Hi ${greeting}, your order ${code} has been cancelled. If you have any questions or did not expect this, please contact the store.`
      }
    case 'refunded':
      return {
        title: `Order ${code} refunded`,
        message: `Hi ${greeting}, your order ${code} has been marked as refunded. If you have any questions, please contact the store.`
      }
  }
}

/* ---------------------------------------------------------------- Contact matching */

export type TrackContact =
  | { type: 'email'; value: string }
  | { type: 'phone'; value: string }

/** Parses the checkout phone/email used for public order lookup. */
export function parseTrackContact(raw: string): TrackContact | null {
  const trimmed = (raw || '').trim()
  if (!trimmed) return null
  if (trimmed.includes('@')) {
    const email = trimmed.toLowerCase()
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { type: 'email', value: email } : null
  }
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) return null
  return { type: 'phone', value: digits.slice(-10) }
}

/** True when the order's checkout email/phone matches the supplied contact. */
export function orderMatchesContact(
  order: { email?: string | null; phone?: string | null },
  contact: TrackContact
): boolean {
  if (contact.type === 'email') {
    return String(order.email || '').trim().toLowerCase() === contact.value
  }
  return String(order.phone || '').replace(/\D/g, '').slice(-10) === contact.value
}

/* ---------------------------------------------------------------- Delivery badges */

export type DeliveryTone = 'emerald' | 'amber' | 'red' | 'slate'

export interface DeliverySummary {
  label: string
  detail: string | null
  tone: DeliveryTone
}

function emailDelivery(raw: EmailDelivery | undefined | null): EmailDelivery {
  if (!raw || typeof raw !== 'object') return { status: 'pending' }
  const status =
    raw.status === 'sent' || raw.status === 'skipped' || raw.status === 'failed'
      ? raw.status
      : 'pending'
  return { ...raw, status }
}

/** Human-readable summary of the email channel for one notification. */
export function describeEmailDelivery(raw: EmailDelivery | undefined | null): DeliverySummary {
  const email = emailDelivery(raw)
  if (email.status === 'sent') {
    const provider = email.provider ? email.provider.charAt(0).toUpperCase() + email.provider.slice(1) : 'email'
    return {
      label: 'Email sent',
      detail: email.to ? `${provider} → ${email.to}` : `via ${provider}`,
      tone: 'emerald'
    }
  }
  if (email.status === 'failed') {
    return {
      label: 'Email failed',
      detail: email.reason || 'The email provider rejected the message.',
      tone: 'red'
    }
  }
  if (email.status === 'skipped') {
    return {
      label: 'In-app only',
      detail: email.reason || 'Email was not sent for this notification.',
      tone: 'slate'
    }
  }
  return {
    label: 'Email pending',
    detail: 'No email attempt has been recorded yet.',
    tone: 'amber'
  }
}

export function isEmailSent(delivery: NotificationDelivery | undefined | null): boolean {
  return delivery?.email?.status === 'sent'
}

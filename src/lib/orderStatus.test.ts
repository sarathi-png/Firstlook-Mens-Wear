import { describe, expect, it } from 'vitest'
import {
  buildOrderStatusPreview,
  canTransitionOrder,
  describeEmailDelivery,
  isEmailSent,
  nextOrderStatuses,
  normalizeOrderCode,
  normalizeOrderStatus,
  orderMatchesContact,
  ORDER_STAGES,
  orderStageIndex,
  orderStatusLabel,
  parseTrackContact
} from './orderStatus'

describe('order status normalisation & timeline', () => {
  it('treats legacy processing rows as packed', () => {
    expect(normalizeOrderStatus('processing')).toBe('packed')
    expect(normalizeOrderStatus('PACKED')).toBe('packed')
    expect(orderStatusLabel('processing')).toBe('Packed')
    expect(orderStatusLabel('delivered')).toBe('Delivered')
  })

  it('maps statuses to fulfilment stages', () => {
    expect(ORDER_STAGES).toEqual(['Confirmed', 'Packed', 'Shipped', 'Delivered'])
    expect(orderStageIndex('confirmed')).toBe(0)
    expect(orderStageIndex('packed')).toBe(1)
    expect(orderStageIndex('processing')).toBe(1)
    expect(orderStageIndex('shipped')).toBe(2)
    expect(orderStageIndex('delivered')).toBe(3)
    expect(orderStageIndex('cancelled')).toBe(-1)
    expect(orderStageIndex('refunded')).toBe(-1)
  })
})

describe('order status transitions', () => {
  it('allows only the forward fulfilment path and valid exits', () => {
    expect(nextOrderStatuses('confirmed')).toEqual(['packed', 'cancelled'])
    expect(nextOrderStatuses('processing')).toEqual(['shipped', 'cancelled'])
    expect(nextOrderStatuses('packed')).toEqual(['shipped', 'cancelled'])
    expect(nextOrderStatuses('shipped')).toEqual(['delivered'])
    expect(nextOrderStatuses('delivered')).toEqual(['refunded'])
    expect(nextOrderStatuses('cancelled')).toEqual([])
    expect(nextOrderStatuses('refunded')).toEqual([])
  })

  it('rejects skipped, backwards and terminal transitions', () => {
    expect(canTransitionOrder('confirmed', 'packed')).toBe(true)
    expect(canTransitionOrder('confirmed', 'shipped')).toBe(false)
    expect(canTransitionOrder('packed', 'delivered')).toBe(false)
    expect(canTransitionOrder('shipped', 'packed')).toBe(false)
    expect(canTransitionOrder('shipped', 'cancelled')).toBe(false)
    expect(canTransitionOrder('delivered', 'cancelled')).toBe(false)
    expect(canTransitionOrder('cancelled', 'packed')).toBe(false)
    expect(canTransitionOrder('refunded', 'delivered')).toBe(false)
    expect(canTransitionOrder('confirmed', 'bogus')).toBe(false)
  })
})

describe('order code + contact matching for public tracking', () => {
  it('normalises valid order codes', () => {
    expect(normalizeOrderCode('fl-2026-227521')).toBe('#FL-2026-227521')
    expect(normalizeOrderCode(' #FL-2026-227521 ')).toBe('#FL-2026-227521')
    expect(normalizeOrderCode('FL-2026-22752')).toBeNull()
    expect(normalizeOrderCode('')).toBeNull()
  })

  it('parses email and Indian phone contacts', () => {
    expect(parseTrackContact('  Buyer@Example.com ')).toEqual({
      type: 'email',
      value: 'buyer@example.com'
    })
    expect(parseTrackContact('+91 98765 43210')).toEqual({ type: 'phone', value: '9876543210' })
    expect(parseTrackContact('9876543210')).toEqual({ type: 'phone', value: '9876543210' })
    expect(parseTrackContact('not-an-email@')).toBeNull()
    expect(parseTrackContact('12345')).toBeNull()
    expect(parseTrackContact('')).toBeNull()
  })

  it('matches the order email or last 10 phone digits', () => {
    const order = { email: 'Buyer@Example.com', phone: '+91 98765 43210' }
    expect(orderMatchesContact(order, parseTrackContact('buyer@example.com')!)).toBe(true)
    expect(orderMatchesContact(order, parseTrackContact('other@example.com')!)).toBe(false)
    expect(orderMatchesContact(order, parseTrackContact('9876543210')!)).toBe(true)
    expect(orderMatchesContact(order, parseTrackContact('9876500000')!)).toBe(false)
    expect(orderMatchesContact({ email: null, phone: '' }, parseTrackContact('9876543210')!)).toBe(
      false
    )
  })
})

describe('order status customer message templates', () => {
  const base = {
    orderCode: '#FL-2026-227521',
    customerName: 'Aarav Kumar',
    total: 2499
  }

  it('builds the packed message', () => {
    const preview = buildOrderStatusPreview(base, 'packed')
    expect(preview.title).toBe('Order #FL-2026-227521 is packed')
    expect(preview.message).toContain('Hi Aarav, good news')
    expect(preview.message).toContain('₹2,499')
  })

  it('includes courier and tracking number when shipped', () => {
    const preview = buildOrderStatusPreview(
      { ...base, trackingCarrier: 'ST Courier', trackingNumber: 'ST123' },
      'shipped'
    )
    expect(preview.title).toBe('Order #FL-2026-227521 has shipped')
    expect(preview.message).toContain('Courier: ST Courier, Tracking No: ST123.')
  })

  it('falls back to a neutral greeting and omits empty tracking details', () => {
    const preview = buildOrderStatusPreview(
      { orderCode: '#FL-2026-000001', customerName: '   ', total: 0 },
      'shipped'
    )
    expect(preview.message).toContain('Hi there, your order #FL-2026-000001 is on its way! Total: ₹0.')
    expect(preview.message).not.toContain('Courier:')
    expect(preview.message).not.toContain('Tracking No:')
  })

  it('covers delivered, cancelled and refunded messages', () => {
    expect(buildOrderStatusPreview(base, 'delivered').title).toBe(
      'Order #FL-2026-227521 delivered'
    )
    expect(buildOrderStatusPreview(base, 'cancelled').message).toContain('has been cancelled')
    expect(buildOrderStatusPreview(base, 'refunded').message).toContain('marked as refunded')
  })
})

describe('notification delivery summaries', () => {
  it('describes sent, failed, skipped and pending email results', () => {
    expect(describeEmailDelivery({ status: 'sent', provider: 'resend', to: 'a@b.com' })).toEqual({
      label: 'Email sent',
      detail: 'Resend → a@b.com',
      tone: 'emerald'
    })
    expect(describeEmailDelivery({ status: 'failed', reason: 'Provider rejected' })).toMatchObject({
      label: 'Email failed',
      detail: 'Provider rejected',
      tone: 'red'
    })
    expect(describeEmailDelivery({ status: 'skipped', reason: 'Not configured' })).toMatchObject({
      label: 'In-app only',
      detail: 'Not configured',
      tone: 'slate'
    })
    expect(describeEmailDelivery(undefined).label).toBe('Email pending')
    expect(isEmailSent({ inApp: { status: 'available' }, email: { status: 'sent' } })).toBe(true)
    expect(isEmailSent({ inApp: { status: 'available' }, email: { status: 'failed' } })).toBe(false)
  })
})

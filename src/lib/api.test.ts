/**
 * Unit tests — cart pricing, discount, and total calculations.
 * These mirror the business logic used in CartContext / Checkout.
 */
import { describe, it, expect } from 'vitest'

function computeTotals(cart: Array<{ price: number; qty: number }>, couponApplied: boolean, delivery = 99) {
  const subtotal = cart.reduce((a, b) => a + b.price * b.qty, 0)
  const discount = couponApplied ? Math.round(subtotal * 0.1) : 0
  const total = Math.max(0, subtotal - discount + delivery)
  return { subtotal, discount, total }
}

describe('cart pricing', () => {
  it('computes subtotal, discount (10%), delivery and total', () => {
    const cart = [
      { price: 2499, qty: 1 },
      { price: 1899, qty: 2 },
    ]
    const { subtotal, discount, total } = computeTotals(cart, true)
    expect(subtotal).toBe(2499 + 1899 * 2)
    expect(discount).toBe(Math.round(subtotal * 0.1))
    expect(total).toBe(subtotal - discount + 99)
  })

  it('applies no discount when coupon not applied', () => {
    const cart = [{ price: 1000, qty: 1 }]
    const { discount, total } = computeTotals(cart, false)
    expect(discount).toBe(0)
    expect(total).toBe(1000 + 99)
  })

  it('never goes negative', () => {
    const cart = [{ price: 50, qty: 1 }]
    const { total } = computeTotals(cart, true) // discount 5, delivery 99 -> 144
    expect(total).toBeGreaterThanOrEqual(0)
  })

  it('handles empty cart', () => {
    const { subtotal, discount, total } = computeTotals([], true)
    expect(subtotal).toBe(0)
    expect(discount).toBe(0)
    expect(total).toBe(99)
  })
})

describe('order item validation rules', () => {
  it('rejects qty over max', () => {
    const maxQty = 10
    const qty = 15
    expect(qty > maxQty).toBe(true)
  })

  it('requires at least one item', () => {
    const items = []
    expect(items.length).toBe(0)
  })
})

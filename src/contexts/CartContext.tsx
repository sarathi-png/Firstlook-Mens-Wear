/* eslint-disable react-refresh/only-export-components */
/**
 * Cart context — persisted cart with server sync.
 */
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode
} from 'react'
import { submitOrder, type Product, type CartItem, type OrderResponse } from '@/lib/api'

type CartContextValue = {
  cart: CartItem[]
  add: (product: Product, size?: string, qty?: number) => void
  setQty: (index: number, qty: number) => void
  remove: (index: number) => void
  clear: () => void
  cartCount: number
  subtotal: number
  placeOrder: (
    payload: Parameters<typeof submitOrder>[0],
    idempotencyKey?: string
  ) => Promise<OrderResponse | void>
  orderError: string | null
  orderSubmitting: boolean
  confirmedOrder: Awaited<ReturnType<typeof submitOrder>> | null
}

const CartContext = createContext<CartContextValue | null>(null)

function loadCart(): CartItem[] {
  try {
    const saved = localStorage.getItem('fl_cart')
    if (saved) return JSON.parse(saved) as CartItem[]
  } catch {
    /* ignore */
  }
  return []
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>(loadCart)
  const [orderError, setOrderError] = useState<string | null>(null)
  const [orderSubmitting, setOrderSubmitting] = useState(false)
  const [confirmedOrder, setConfirmedOrder] = useState<
    Awaited<ReturnType<typeof submitOrder>> | null
  >(null)

  useEffect(() => {
    try {
      localStorage.setItem('fl_cart', JSON.stringify(cart))
    } catch {
      /* ignore storage quota */
    }
  }, [cart])

  const cartCount = cart.reduce((a, b) => a + b.qty, 0)
  const subtotal = cart.reduce((a, b) => a + b.product.price * b.qty, 0)

  const add = useCallback(
    (product: Product, size = 'M', qty = 1) => {
      setCart((prev) => {
        const idx = prev.findIndex((c) => c.product.id === product.id && c.size === size)
        if (idx >= 0) {
          const next = [...prev]
          next[idx] = { ...next[idx], qty: next[idx].qty + qty }
          return next
        }
        return [...prev, { product, size, qty, color: product.color }]
      })
    },
    []
  )

  const setQty = useCallback((index: number, qty: number) => {
    setCart((prev) =>
      prev.map((c, i) => (i === index ? { ...c, qty: Math.max(1, qty) } : c))
    )
  }, [])

  const remove = useCallback((index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index))
  }, [])

  const clear = useCallback(() => setCart([]), [])

  const placeOrder = useCallback(
    async (
      payload: Parameters<typeof submitOrder>[0],
      idempotencyKey?: string
    ) => {
      setOrderError(null)
      setOrderSubmitting(true)
      try {
        const order = await submitOrder(payload, idempotencyKey)
        setConfirmedOrder(order)
        clear()
        return order
      } catch (err) {
        setOrderError(err instanceof Error ? err.message : 'Failed to place order')
        throw err
      } finally {
        setOrderSubmitting(false)
      }
    },
    [clear]
  )

  const value: CartContextValue = {
    cart,
    add,
    setQty,
    remove,
    clear,
    cartCount,
    subtotal,
    placeOrder,
    orderError,
    orderSubmitting,
    confirmedOrder
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within a CartProvider')
  return ctx
}

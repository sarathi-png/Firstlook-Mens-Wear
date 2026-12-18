/**
 * Checkout page — customer info, delivery address, payment method.
 * Country selector added before mobile number with dial-code prefix.
 */
import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useCart } from '@/contexts/CartContext'
import { useToast } from '@/contexts/ToastContext'
import { trackEvent } from '@/lib/api'
import { Truck, RefreshCw, MapPin } from 'lucide-react'
import { COUNTRIES, DEFAULT_COUNTRY } from '@/lib/countries'

type PaymentMethod = 'COD'

export default function Checkout() {
  const { showToast } = useToast()
  const navigate = useNavigate()
  const { cart, subtotal, placeOrder, orderError, orderSubmitting } = useCart()
  const delivery = 99
  const total = subtotal + delivery

  const [checkoutForm, setCheckoutForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    pinCode: ''
  })
  const [country, setCountry] = useState<typeof DEFAULT_COUNTRY>(DEFAULT_COUNTRY)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD')
  const [orderPlaced, setOrderPlaced] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [coupon, setCoupon] = useState('')

  useEffect(() => {
    if (cart.length === 0 && !orderPlaced) {
      navigate('/cart', { replace: true })
    }
  }, [cart.length, orderPlaced, navigate])

  if (cart.length === 0) {
    return null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (
      !checkoutForm.fullName.trim() ||
      !checkoutForm.phone.trim() ||
      !checkoutForm.address.trim() ||
      !checkoutForm.city.trim() ||
      !checkoutForm.pinCode.trim()
    ) {
      setFormError('Please fill in your name, phone number, and full delivery address.')
      return
    }

    const idempotencyKey = crypto.randomUUID()
    setOrderPlaced(true)
    try {
      const order = await placeOrder(
        {
          customerName: checkoutForm.fullName.trim(),
          phone: `${country.dialCode} ${checkoutForm.phone.trim()}`,
          email: checkoutForm.email.trim() || undefined,
          address: checkoutForm.address.trim(),
          city: checkoutForm.city.trim(),
          pinCode: checkoutForm.pinCode.trim(),
          paymentMethod,
          items: cart.map((c) => ({
            productId: c.product.id,
            name: c.product.name,
            size: c.size,
            qty: c.qty,
            price: c.product.price
          })),
          subtotal,
          discount: 0,
          delivery,
          total,
          coupon: coupon.trim() || undefined
        },
        idempotencyKey
      )
      if (order) {
        navigate('/order-confirmed', { replace: true, state: { order } })
        showToast('Order placed successfully', `Order #${order.id.replace('#', '')}`)
        trackEvent({
          event: 'order_placed',
          path: '/checkout',
          value: order.total,
          metadata: { paymentMethod, itemCount: cart.length }
        })
      }
    } catch (err) {
      setOrderPlaced(false)
      setFormError(err instanceof Error ? err.message : 'Failed to place order. Please try again.')
    }
  }

  return (
    <section className="max-w-[1100px] mx-auto px-4 md:px-6 py-6">
      <div className="text-center mb-6">
        <div className="text-[11px] tracking-[0.2em] text-[#A1A1A1]">STEP 2 OF 2</div>
        <h1 className="bebas text-[32px] tracking-wide">CHECKOUT</h1>
      </div>

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-[1fr_360px] gap-6" noValidate>
        <div className="space-y-4">
          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
            <h3 className="text-sm font-semibold tracking-wide mb-4">1. CUSTOMER INFORMATION</h3>
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label htmlFor="checkout-name" className="text-[11px] tracking-[0.12em] text-[#A1A1A1]">
                  Full Name
                </label>
                <input
                  id="checkout-name"
                  value={checkoutForm.fullName}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, fullName: e.target.value })}
                  autoComplete="name"
                  className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div className="flex gap-2">
                <div className="min-w-[140px]">
                  <label htmlFor="checkout-country" className="text-[11px] tracking-[0.15em] text-[#A1A1A1] uppercase block mb-1">
                    Country
                  </label>
                  <select
                    id="checkout-country"
                    value={country.code}
                    onChange={(e) => setCountry(COUNTRIES.find((c) => c.code === e.target.value) || DEFAULT_COUNTRY)}
                    autoComplete="country"
                    className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B] text-white"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.dialCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex-1 relative">
                  <label htmlFor="checkout-phone" className="text-[11px] tracking-[0.12em] text-[#A1A1A1]">
                    Mobile Number
                  </label>
                  <div className="absolute left-3 top-8 z-10 text-xs text-[#A1A1A1] pointer-events-none">
                    {country.dialCode}
                  </div>
                  <input
                    id="checkout-phone"
                    value={checkoutForm.phone}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '')
                      setCheckoutForm({ ...checkoutForm, phone: digits })
                    }}
                    autoComplete="tel"
                    inputMode="tel"
                    className="w-full mt-1 pl-10 pr-4 bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                  />
                </div>
              </div>
              <div className="md:col-span-2">
                <label htmlFor="checkout-email" className="text-[11px] tracking-[0.12em] text-[#A1A1A1]">
                  Email Address (optional)
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  value={checkoutForm.email}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, email: e.target.value })}
                  autoComplete="email"
                  className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="checkout-coupon" className="text-[11px] tracking-[0.12em] text-[#A1A1A1] uppercase block mb-1">
                  Coupon Code (optional)
                </label>
                <input
                  id="checkout-coupon"
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value)}
                  autoComplete="off"
                  className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>
            </div>
          </div>

          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
            <h3 className="text-sm font-semibold tracking-wide mb-4">2. DELIVERY ADDRESS</h3>
            <div className="grid md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label htmlFor="checkout-address" className="text-[11px] tracking-[0.12em] text-[#A1A1A1]">
                  Street Address
                </label>
                <input
                  id="checkout-address"
                  value={checkoutForm.address}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, address: e.target.value })}
                  autoComplete="street-address"
                  className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div>
                <label htmlFor="checkout-city" className="text-[11px] tracking-[0.12em] text-[#A1A1A1]">
                  Town / City
                </label>
                <input
                  id="checkout-city"
                  value={checkoutForm.city}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, city: e.target.value })}
                  autoComplete="address-level2"
                  className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>
              <div>
                <label htmlFor="checkout-pin" className="text-[11px] tracking-[0.12em] text-[#A1A1A1]">
                  PIN Code
                </label>
                <input
                  id="checkout-pin"
                  value={checkoutForm.pinCode}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, pinCode: e.target.value })}
                  autoComplete="postal-code"
                  inputMode="numeric"
                  className="w-full mt-1 bg-[#141414] border border-[#292929] px-3 py-2.5 text-sm outline-none focus:border-[#C6A66B]"
                />
              </div>
            </div>
          </div>

          <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5">
            <h3 className="text-sm font-semibold tracking-wide mb-4">3. PAYMENT METHOD</h3>
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('COD')}
                aria-pressed={paymentMethod === 'COD'}
                className={`w-full flex items-center gap-3 px-4 py-3 border rounded text-left transition-colors ${
                  paymentMethod === 'COD'
                    ? 'bg-[#C6A66B] text-black border-[#C6A66B]'
                    : 'bg-[#141414] border-[#292929] text-[#A1A1A1] hover:border-white/20'
                }`}
              >
                <MapPin className="w-4 h-4" />
                <span>Cash on Delivery</span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={orderSubmitting}
            className="w-full bg-[#C6A66B] text-black py-4 text-sm font-semibold hover:bg-[#E4C284] disabled:opacity-50"
          >
            {orderSubmitting ? 'Placing Order...' : 'PLACE ORDER — ₹' + total.toLocaleString('en-IN')}
          </button>
          {(formError || orderError) && (
            <div className="mt-3 bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3 py-2">
              {formError || orderError}
            </div>
          )}
        </div>

        <div className="bg-[#0F0F0F] border border-[#1C1C1C] p-5 h-fit sticky top-[70px]">
          <h3 className="text-sm font-semibold tracking-wide mb-4">ORDER SUMMARY</h3>
          <div className="space-y-2 text-sm mb-6">
            <div className="flex justify-between text-[#A1A1A1]">
              <span>Subtotal</span>
              <span>₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-emerald-400">
              <span>Discount ({coupon || '—'})</span>
              <span>-₹{0}</span>
            </div>
            <div className="flex justify-between text-[#A1A1A1]">
              <span>Delivery</span>
              <span>₹{delivery.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between font-bold border-t border-[#1C1C1C] pt-3 mt-3">
              <span>Total ({paymentMethod})</span>
              <span>₹{total.toLocaleString('en-IN')}</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-[#141414] border border-[#1C1C1C] py-3">
              <Truck className="w-5 h-5 mx-auto text-[#C6A66B]" />
              <div className="text-[11px] mt-1">Fast Dispatch</div>
            </div>
            <div className="bg-[#141414] border border-[#1C1C1C] py-3">
              <RefreshCw className="w-5 h-5 mx-auto text-[#C6A66B]" />
              <div className="text-[11px] mt-1">7-Day Return</div>
            </div>
          </div>
          <Link
            to="/cart"
            className="mt-4 block border border-[#292929] text-center text-xs px-4 py-2 hover:bg-white hover:text-black"
          >
            Back to Cart
          </Link>
        </div>
      </form>
    </section>
  )
}

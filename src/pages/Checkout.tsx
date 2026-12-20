/**
 * Checkout page — customer info, delivery address, payment method.
 * Clean country selector + dial-code phone group (prefix inside the field).
 */
import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useCart } from '@/contexts/CartContext'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useDiscountZone } from '@/hooks/useDiscountZone'
import { useDelivery } from '@/hooks/useDelivery'
import { DiscountZone } from '@/components/DiscountZone'
import { trackEvent } from '@/lib/api'
import { TN_DISTRICTS } from '@/lib/delivery'
import { Truck, RefreshCw, MapPin, ShieldCheck, ArrowLeft } from 'lucide-react'
import { COUNTRIES, DEFAULT_COUNTRY } from '@/lib/countries'

type PaymentMethod = 'COD'

export default function Checkout() {
  const { showToast } = useToast()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { cart, subtotal, placeOrder, orderError, orderSubmitting } = useCart()
  const itemCount = cart.reduce((sum, c) => sum + c.qty, 0)
  const { district, setDistrict, quote, deliveryFee } = useDelivery(cart)
  const zone = useDiscountZone(subtotal, deliveryFee, itemCount)
  const {
    couponInput,
    setCouponInput,
    applyCoupon,
    clearCoupon,
    applied,
    discount,
    total,
    message,
    checking
  } = zone

  const [checkoutForm, setCheckoutForm] = useState({
    fullName: user?.full_name || '',
    phone: '',
    email: user?.email || '',
    address: '',
    city: '',
    pinCode: ''
  })
  const [country, setCountry] = useState<typeof DEFAULT_COUNTRY>(DEFAULT_COUNTRY)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD')
  const [orderPlaced, setOrderPlaced] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (cart.length === 0 && !orderPlaced) {
      navigate('/cart', { replace: true })
    }
  }, [cart.length, orderPlaced, navigate])

  if (cart.length === 0) {
    return null
  }

  const phoneLimits = country.minLength && country.maxLength
    ? { min: country.minLength, max: country.maxLength }
    : { min: 10, max: 15 }

  const fieldBase =
    'w-full mt-1.5 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10'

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
    if (checkoutForm.phone.length < phoneLimits.min) {
      setFormError(`Enter a valid ${country.name} mobile number (${phoneLimits.min} digits).`)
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
          district,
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
          discount,
          delivery: deliveryFee,
          total,
          coupon: applied && discount > 0 ? applied.code : undefined
        },
        idempotencyKey
      )
      if (order) {
        clearCoupon()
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
    <section className="max-w-[1120px] mx-auto px-4 md:px-6 py-6 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <div className="text-[11px] tracking-[0.14em] text-rose-600 font-bold uppercase">Secure Checkout</div>
          <h1 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-slate-900 mt-1">
            Checkout
          </h1>
        </div>
        <Link to="/cart" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-600 hover:text-rose-600">
          <ArrowLeft className="w-4 h-4" /> Back to bag
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-[1fr_360px] gap-6" noValidate>
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-rose-600 text-white text-[11px] flex items-center justify-center font-bold">1</span>
              Customer Information
            </h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="checkout-name" className="text-[12px] font-semibold text-slate-600">
                  Full Name
                </label>
                <input
                  id="checkout-name"
                  value={checkoutForm.fullName}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, fullName: e.target.value })}
                  autoComplete="name"
                  placeholder="Your full name"
                  className={fieldBase}
                />
              </div>
              <div>
                <label htmlFor="checkout-email" className="text-[12px] font-semibold text-slate-600">
                  Email Address (optional)
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  value={checkoutForm.email}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, email: e.target.value })}
                  autoComplete="email"
                  placeholder="you@example.com"
                  className={fieldBase}
                />
              </div>

              <div>
                <label htmlFor="checkout-country" className="text-[12px] font-semibold text-slate-600 block">
                  Country
                </label>
                <select
                  id="checkout-country"
                  value={country.code}
                  onChange={(e) => {
                    setCountry(COUNTRIES.find((c) => c.code === e.target.value) || DEFAULT_COUNTRY)
                    setCheckoutForm((f) => ({ ...f, phone: '' }))
                  }}
                  autoComplete="country"
                  className={`${fieldBase} appearance-none`}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.dialCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label htmlFor="checkout-phone" className="text-[12px] font-semibold text-slate-600 block">
                  Mobile Number
                </label>
                <div className="mt-1.5 flex items-stretch bg-white border border-slate-200 rounded-xl overflow-hidden focus-within:border-rose-400 focus-within:ring-4 focus-within:ring-rose-500/10 transition-colors">
                  <span className="flex items-center px-3 bg-slate-50 border-r border-slate-200 text-[13px] font-semibold text-slate-500 select-none shrink-0">
                    {country.dialCode}
                  </span>
                  <input
                    id="checkout-phone"
                    value={checkoutForm.phone}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '')
                      setCheckoutForm({ ...checkoutForm, phone: digits.slice(0, phoneLimits.max) })
                    }}
                    autoComplete="tel-national"
                    inputMode="tel"
                    maxLength={phoneLimits.max}
                    minLength={phoneLimits.min}
                    placeholder={`${phoneLimits.min} digits`}
                    className="flex-1 min-w-0 w-full px-3.5 py-2.5 text-sm text-slate-900 outline-none border-0 bg-transparent placeholder:text-slate-400"
                  />
                </div>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  {phoneLimits.min === phoneLimits.max
                    ? `${phoneLimits.min} digits for ${country.name}`
                    : `${phoneLimits.min}–${phoneLimits.max} digits for ${country.name}`}
                </span>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="checkout-coupon" className="text-[12px] font-semibold text-slate-600">
                  Coupon Code (optional)
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="checkout-coupon"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void applyCoupon()
                      }
                    }}
                    autoComplete="off"
                    placeholder="e.g. WELCOME10"
                    className="flex-1 min-w-0 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10"
                  />
                  <button
                    type="button"
                    onClick={() => void applyCoupon()}
                    disabled={checking}
                    className="shrink-0 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-slate-800 disabled:opacity-60"
                  >
                    {checking ? 'Checking…' : applied ? 'Reapply' : 'Apply'}
                  </button>
                </div>
                {message && (
                  <div
                    role="status"
                    className={`mt-1.5 text-[11px] leading-relaxed ${
                      message.kind === 'ok'
                        ? 'text-emerald-600'
                        : message.kind === 'info'
                          ? 'text-slate-500'
                          : 'text-red-600'
                    }`}
                  >
                    {message.text}
                  </div>
                )}
                <DiscountZone zone={zone} className="mt-3" />
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-rose-600 text-white text-[11px] flex items-center justify-center font-bold">2</span>
              Delivery Address
            </h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label htmlFor="checkout-address" className="text-[12px] font-semibold text-slate-600">
                  Street Address
                </label>
                <input
                  id="checkout-address"
                  value={checkoutForm.address}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, address: e.target.value })}
                  autoComplete="street-address"
                  placeholder="Door no, street, area"
                  className={fieldBase}
                />
              </div>
              <div>
                <label htmlFor="checkout-city" className="text-[12px] font-semibold text-slate-600">
                  Town / City
                </label>
                <input
                  id="checkout-city"
                  value={checkoutForm.city}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, city: e.target.value })}
                  autoComplete="address-level2"
                  placeholder="City or town"
                  className={fieldBase}
                />
              </div>
              <div>
                <label htmlFor="checkout-pin" className="text-[12px] font-semibold text-slate-600">
                  PIN Code
                </label>
                <input
                  id="checkout-pin"
                  value={checkoutForm.pinCode}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, pinCode: e.target.value })}
                  autoComplete="postal-code"
                  inputMode="numeric"
                  placeholder="6-digit PIN"
                  className={fieldBase}
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="checkout-district" className="text-[12px] font-semibold text-slate-600">
                  Delivery District (Tamil Nadu)
                </label>
                <select
                  id="checkout-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className={`${fieldBase} appearance-none`}
                >
                  {TN_DISTRICTS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}
                      {d.distanceKm > 0 ? ` · ${d.distanceKm} km` : ' · Store district'}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  {quote.courierName} delivery · {quote.weightKg} kg approx. · {quote.distanceKm} km from
                  Sendurai · ₹{deliveryFee.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-rose-600 text-white text-[11px] flex items-center justify-center font-bold">3</span>
              Payment Method
            </h3>
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('COD')}
                aria-pressed={paymentMethod === 'COD'}
                className="w-full flex items-center gap-3 px-4 py-3.5 border-2 rounded-xl text-left transition-colors bg-rose-50/60 border-rose-400"
              >
                <span className="w-9 h-9 rounded-full bg-rose-600 text-white flex items-center justify-center">
                  <MapPin className="w-4 h-4" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-slate-900">Cash on Delivery</span>
                  <span className="block text-[11px] text-slate-500">Pay in cash when your order arrives</span>
                </span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={orderSubmitting}
            className="w-full bg-rose-600 text-white py-4 rounded-xl text-sm font-bold hover:bg-rose-700 disabled:opacity-50 transition-colors shadow-lg shadow-rose-600/20"
          >
            {orderSubmitting ? 'Placing Order…' : `PLACE ORDER · ₹${total.toLocaleString('en-IN')}`}
          </button>
          {(formError || orderError) && (
            <div className="mt-3 bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 rounded-xl">
              {formError || orderError}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 h-fit sticky top-[124px]">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Order Summary</h3>
          <div className="space-y-2.5 text-sm mb-5">
            {cart.map((c, i) => (
              <div key={i} className="flex justify-between gap-3 text-[12.5px] text-slate-600">
                <span className="truncate">
                  {c.product.name} <span className="text-slate-400">× {c.qty}</span>
                </span>
                <span className="shrink-0 font-medium text-slate-800">
                  ₹{(c.product.price * c.qty).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
          <div className="space-y-2.5 text-sm mb-5 border-t border-slate-100 pt-4">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            {applied && discount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Discount ({applied.code})</span>
                <span className="font-semibold">-₹{discount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>
                Delivery charges
                <span className="block text-[10px] text-slate-400">
                  {quote.courierName} to {quote.district}
                </span>
              </span>
              <span className="font-semibold text-slate-900">₹{deliveryFee.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between font-extrabold text-slate-900 text-base border-t border-slate-100 pt-3 mt-3">
              <span>Total ({paymentMethod})</span>
              <span>₹{total.toLocaleString('en-IN')}</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="bg-slate-50 border border-slate-100 rounded-xl py-3">
              <Truck className="w-5 h-5 mx-auto text-rose-600" />
              <div className="text-[10.5px] font-medium text-slate-600 mt-1">Fast Dispatch</div>
            </div>
            <div className="bg-slate-50 border border-slate-100 rounded-xl py-3">
              <RefreshCw className="w-5 h-5 mx-auto text-rose-600" />
              <div className="text-[10.5px] font-medium text-slate-600 mt-1">7-Day Return</div>
            </div>
            <div className="bg-slate-50 border border-slate-100 rounded-xl py-3">
              <ShieldCheck className="w-5 h-5 mx-auto text-rose-600" />
              <div className="text-[10.5px] font-medium text-slate-600 mt-1">Secure Order</div>
            </div>
          </div>
          <Link
            to="/cart"
            className="mt-4 block border border-slate-200 rounded-xl text-center text-xs font-semibold text-slate-600 px-4 py-2.5 hover:bg-slate-50 transition-colors"
          >
            Back to Cart
          </Link>
        </div>
      </form>
    </section>
  )
}

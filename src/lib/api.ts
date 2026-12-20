/**
 * First Look Menswear — API client
 *
 * Talks to the Vercel serverless functions in /api. Falls back gracefully
 * when running standalone `vite dev` without the serverless API (404 -> mock).
 */

async function request(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15_000)
  const token = getAuthToken()
  const res = await fetch(input, {
    ...init,
    signal: controller.signal,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {})
    }
  })
  clearTimeout(timeout)
  return res
}

/** Builds a readable message from an API error payload, including field-level details. */
function apiError(data: { error?: unknown; details?: unknown }, fallback: string): string {
  const base = typeof data.error === 'string' && data.error.trim() ? data.error : fallback
  const details = Array.isArray(data.details)
    ? data.details.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
    : []
  if (!details.length) return base
  const cleaned = details.map((d) => d.replace(/^[A-Za-z0-9_]+:\s*/, ''))
  return `${base}: ${cleaned.join(', ')}`
}

export interface Product {
  id: string
  sku: string
  name: string
  slug: string
  price: number
  originalPrice?: number
  category: string
  categoryId?: string | null
  image: string
  images: string[]
  color: string
  colorVariants?: Array<{ id: string; name: string; color: string; image: string; stock: number }>
  stock: number
  sizes: string[]
  sizeStock?: Record<string, number>
  flags: string[]
  description: string
  sold?: number
  model3dUrl?: string
  imageUrl?: string
  isFeatured?: boolean
  isActive?: boolean
  isNewArrival?: boolean
  isTrending?: boolean
  createdAt?: string
}

export interface OrderItemRecord {
  productId?: string | null
  name: string
  sku?: string | null
  size?: string
  qty: number
  price: number
}

export interface OrderRecord {
  id: string
  orderCode?: string
  customerName: string
  phone: string
  email?: string | null
  address?: string
  city?: string
  pinCode?: string
  paymentMethod: 'UPI' | 'COD' | 'ONLINE'
  paymentStatus?: string
  subtotal: number
  discount: number
  delivery: number
  total: number
  coupon?: string
  status: string
  createdAt: string
  packedAt?: string | null
  shippedAt?: string | null
  deliveredAt?: string | null
  cancelledAt?: string | null
  trackingCarrier?: string | null
  trackingNumber?: string | null
  items?: OrderItemRecord[]
}

export type OrderStatusTarget = 'packed' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'

export interface OrderStatusUpdateResult {
  order: OrderRecord
  notification: NotificationRecord
  delivery: NotificationDelivery
  storage: string
}

export interface TrackedOrder {
  id: string
  orderCode: string
  status: string
  createdAt: string
  packedAt?: string | null
  shippedAt?: string | null
  deliveredAt?: string | null
  cancelledAt?: string | null
  paymentMethod: 'UPI' | 'COD' | 'ONLINE'
  subtotal: number
  discount: number
  delivery: number
  total: number
  city?: string | null
  trackingCarrier?: string | null
  trackingNumber?: string | null
  items?: OrderItemRecord[]
}

export interface CartItem {
  product: Product
  size: string
  qty: number
  color: string
}

export interface OrderPayload {
  customerName: string
  phone: string
  email?: string
  address: string
  city: string
  district?: string
  pinCode: string
  paymentMethod: 'UPI' | 'COD' | 'ONLINE'
  items: Array<{
    productId: string
    name: string
    size: string
    qty: number
    price: number
  }>
  subtotal: number
  discount: number
  delivery: number
  total: number
  coupon?: string
}

export interface OrderResponse {
  id: string
  status: string
  createdAt: string
  paymentMethod: 'UPI' | 'COD' | 'ONLINE'
  total: number
}

export interface AuthUser {
  id: string
  email: string
  role: 'customer' | 'admin'
  token?: string
  full_name?: string | null
  phone?: string | null
}

export interface CustomerRecord {
  id: string
  email: string
  fullName: string
  phone: string
  role: 'customer'
  createdAt: string
  orders: number
  totalSpent: number
  lastOrderAt: string | null
}

let cachedToken: string | null = null

export function setAuthToken(token: string | null): void {
  cachedToken = token
  try {
    if (token) localStorage.setItem('fl_auth_token', token)
    else localStorage.removeItem('fl_auth_token')
  } catch {
    /* ignore */
  }
}

export function getAuthToken(): string | null {
  if (cachedToken) return cachedToken
  try {
    cachedToken = localStorage.getItem('fl_auth_token')
  } catch {
    /* ignore */
  }
  return cachedToken
}

function authHeaders(): HeadersInit {
  const token = getAuthToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

/* ---------------------------------------------------------------- Auth */

/* Local-dev-only admin fallback (compiled out of production builds).
   Requires VITE_DEV_ADMIN_EMAIL / VITE_DEV_ADMIN_PASSWORD in .env.local;
   there is intentionally no default credential. */
function localDevAdminLogin(
  email: string,
  password: string
): { token: string; user: { email: string; role: string } } | null {
  if (!import.meta.env.DEV) return null
  const devEmail = import.meta.env.VITE_DEV_ADMIN_EMAIL as string | undefined
  const devPassword = import.meta.env.VITE_DEV_ADMIN_PASSWORD as string | undefined
  if (!devEmail || !devPassword) return null
  if (email.trim().toLowerCase() !== devEmail.trim().toLowerCase() || password !== devPassword) return null
  return { token: 'local-dev-token', user: { email, role: 'admin' } }
}

export async function adminLogin(
  email: string,
  password: string
): Promise<{ token: string; user: { email: string; role: string } }> {
  try {
    const res = await request('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'admin_login', email, password })
    })
    if (res.status === 404) {
      /* Local dev fallback without serverless API */
      const devAdmin = localDevAdminLogin(email, password)
      if (devAdmin) {
        setAuthToken(devAdmin.token)
        return devAdmin
      }
      throw new Error('Invalid admin email or password')
    }
    const data = await res.json()
    if (!res.ok) throw new Error(apiError(data, 'Authentication failed'))
    setAuthToken(data.token)
    return data
  } catch (err) {
    if (err instanceof TypeError || (err as Error).message === 'Failed to fetch') {
      const devAdmin = localDevAdminLogin(email, password)
      if (devAdmin) {
        setAuthToken(devAdmin.token)
        return devAdmin
      }
      throw new Error('Invalid admin email or password')
    }
    throw err
  }
}

export async function customerRegister(payload: {
  email: string
  password: string
  full_name?: string
  phone?: string
}): Promise<{ token: string; user: AuthUser }> {
  const res = await request('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'register', ...payload })
  })
  const data = await res.json()
  if (!res.ok) throw new Error(apiError(data, 'Registration failed'))
  setAuthToken(data.token)
  return data
}

export async function customerLogin(payload: {
  email: string
  password: string
}): Promise<{ token: string; user: AuthUser }> {
  const res = await request('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'login', ...payload })
  })
  const data = await res.json()
  if (!res.ok) throw new Error(apiError(data, 'Login failed'))
  setAuthToken(data.token)
  return data
}

export async function verifySession(): Promise<{ valid: boolean; user?: AuthUser }> {
  const res = await request('/api/auth', {
    method: 'GET',
    headers: authHeaders()
  })
  if (res.status === 404) {
    const token = getAuthToken()
    if (import.meta.env.DEV && token === 'local-dev-token') {
      const devEmail = import.meta.env.VITE_DEV_ADMIN_EMAIL as string | undefined
      return { valid: true, user: { id: 'admin', email: devEmail || 'admin@firstlook.in', role: 'admin' } }
    }
    return { valid: false }
  }
  const data = await res.json()
  if (!res.ok) return { valid: false }
  return data
}

export function logout(): void {
  setAuthToken(null)
}

export interface RequestOtpResponse {
  ok: boolean
  message: string
  channel: 'email' | 'sms'
  destination: string
  expiresInMinutes: number
  devOtp?: string
}

/** Sends a 6-digit password-reset OTP to the customer's email or mobile. */
export async function requestPasswordResetOtp(identifier: string): Promise<RequestOtpResponse> {
  const res = await request('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'request_otp', identifier })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(apiError(data, 'Could not send OTP. Please try again.'))
  return data as RequestOtpResponse
}

/** Verifies the OTP and sets the new password. */
export async function resetPasswordWithOtp(payload: {
  identifier: string
  otp: string
  newPassword: string
}): Promise<{ ok: boolean; message: string }> {
  const res = await request('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'reset_password', ...payload })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(apiError(data, 'Could not reset password. Please try again.'))
  return data
}

/* ---------------------------------------------------------------- Products */

export async function fetchProducts({
  featured = false
}: { featured?: boolean } = {}): Promise<{ products: Product[] | null; storage: string }> {
  const res = await request(
    `/api/products${featured ? '?featured=true' : ''}`,
    { headers: authHeaders() }
  )
  if (res.status === 404) {
    return { products: null, storage: 'client-seed' }
  }
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Failed to load products')
  return { products: data.products ?? null, storage: data.storage ?? 'client-seed' }
}

export async function createProduct(
  payload: Record<string, unknown>,
  idempotencyKey?: string
): Promise<{ product: unknown; storage: string }> {
  const res = await request('/api/products', {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: { ...authHeaders(), ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) }
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Failed to create product')
  return data
}

export async function updateProduct(
  id: string,
  payload: Record<string, unknown>
): Promise<{ product: Product; storage: string }> {
  const res = await request(`/api/products?id=${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    headers: authHeaders()
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Failed to update product')
  return data
}

export async function deleteProduct(id: string): Promise<{ ok: boolean; storage: string }> {
  const res = await request(`/api/products?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders()
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Failed to delete product')
  return data
}

/* ---------------------------------------------------------------- Orders */

export async function submitOrder(
  payload: OrderPayload,
  idempotencyKey?: string
): Promise<OrderResponse> {
  try {
    const res = await request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: {
        ...authHeaders(),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {})
      }
    })
    if (res.status === 404) {
      return {
        id: `#FL-${new Date().getFullYear()}-${String(
          Math.floor(1000 + Math.random() * 9000)
        )}`,
        status: 'Confirmed',
        createdAt: new Date().toISOString(),
        paymentMethod: payload.paymentMethod,
        total: payload.total
      }
    }
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Failed to place order')
    return data.order
  } catch (err) {
    if (err instanceof TypeError || (err as Error).message === 'Failed to fetch') {
      return {
        id: `#FL-${new Date().getFullYear()}-${String(
          Math.floor(1000 + Math.random() * 9000)
        )}`,
        status: 'Confirmed',
        createdAt: new Date().toISOString(),
        paymentMethod: payload.paymentMethod,
        total: payload.total
      }
    }
    throw err
  }
}

export async function fetchOrders({
  limit = 50,
  from,
  to,
  q
}: {
  limit?: number
  /** Inclusive ISO start (used by admin sales reports). */
  from?: string
  /** Exclusive ISO end (used by admin sales reports). */
  to?: string
  /** Admin-only search across order code, customer name, email and phone. */
  q?: string
} = {}): Promise<{ orders: OrderRecord[]; storage: string }> {
  const qs = new URLSearchParams({ limit: String(limit) })
  if (from) qs.set('from', from)
  if (to) qs.set('to', to)
  if (q && q.trim()) qs.set('q', q.trim())
  const res = await request(`/api/orders?${qs.toString()}`, { headers: authHeaders() })
  if (res.status === 404) {
    return { orders: [], storage: 'memory' }
  }
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Failed to load orders')
  return { orders: (data.orders ?? []) as OrderRecord[], storage: data.storage ?? 'memory' }
}

/** Admin-only: advances an order through Packed / Shipped / Delivered / Cancelled / Refunded. */
export async function updateOrderStatus(payload: {
  orderCode: string
  status: OrderStatusTarget
  trackingCarrier?: string
  trackingNumber?: string
}): Promise<OrderStatusUpdateResult> {
  const res = await request('/api/orders', {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(payload)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(apiError(data, 'Failed to update order status'))
  return data as OrderStatusUpdateResult
}

/** Public order tracking lookup — requires the order code plus checkout phone/email. */
export async function trackOrder(
  code: string,
  contact: string
): Promise<{ order: TrackedOrder; storage: string }> {
  const qs = new URLSearchParams({ resource: 'track', code, contact })
  const res = await request(`/api/orders?${qs.toString()}`)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(apiError(data, 'Failed to find order'))
  return data as { order: TrackedOrder; storage: string }
}

/* ---------------------------------------------------------------- Customers (admin) */

export async function fetchCustomers(): Promise<{ customers: CustomerRecord[]; storage: string }> {
  const res = await request('/api/customers', { headers: authHeaders() })
  if (res.status === 404) {
    return { customers: [], storage: 'memory' }
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Failed to load customers')
  return { customers: (data.customers ?? []) as CustomerRecord[], storage: data.storage ?? 'neon' }
}

/* ---------------------------------------------------------------- Contact */

export async function submitContact(payload: {
  name: string
  phone: string
  email?: string
  message: string
}): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await request('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload)
    })
    if (res.status === 404) {
      return {
        ok: true,
        message: 'Inquiry received. Our Sendurai store team will reach out shortly.'
      }
    }
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Failed to send inquiry')
    return data
  } catch (err) {
    if (err instanceof TypeError || (err as Error).message === 'Failed to fetch') {
      return {
        ok: true,
        message: 'Inquiry received. Our Sendurai store team will reach out shortly.'
      }
    }
    throw err
  }
}

/* ---------------------------------------------------------------- Health */

export async function fetchHealth(): Promise<{
  status: string
  storage: string
  env: Record<string, boolean>
  timestamp: string
}> {
  const res = await request('/api/health')
  const data = await res.json()
  return data
}

/* ---------------------------------------------------------------- Coupons (admin) */

export interface CouponRecord {
  id: string
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrder: number
  maxDiscount?: number | null
  maxUses?: number | null
  usedCount?: number
  startsAt?: string | null
  expiresAt?: string | null
  isActive: boolean
  eligibility?: 'general' | 'criteria'
  minItems?: number
  ruleOptions?: string[]
  customRule?: string | null
  createdAt: string
}

export interface CouponPayload {
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrder?: number
  maxDiscount?: number | null
  maxUses?: number | null
  startsAt?: string | null
  expiresAt?: string | null
  isActive?: boolean
  eligibility?: 'general' | 'criteria'
  minItems?: number
  ruleOptions?: string[]
  customRule?: string | null
}

export async function fetchCoupons(): Promise<{
  coupons: CouponRecord[]
  storage: string
}> {
  const res = await request('/api/coupons')
  if (!res.ok) throw new Error('Failed to fetch coupons')
  return res.json()
}

export async function createCoupon(payload: CouponPayload): Promise<{
  coupon: CouponRecord
  storage: string
}> {
  const res = await request('/api/coupons', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || 'Failed to create coupon')
  }
  return res.json()
}

export async function updateCoupon(
  id: string,
  payload: Partial<CouponPayload>
): Promise<{ ok: boolean; storage: string }> {
  const res = await request(`/api/coupons?id=${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || 'Failed to update coupon')
  }
  return res.json()
}

export async function deleteCoupon(id: string): Promise<{ ok: boolean; storage: string }> {
  const res = await request(`/api/coupons?id=${id}`, {
    method: 'DELETE'
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || 'Failed to delete coupon')
  }
  return res.json()
}

/* ---------------------------------------------------------------- Loyalty / Discount Zone */

export type LoyaltyPeriod = 'weekly' | 'monthly'
export type LoyaltyLimit = 5 | 10
export type LoyaltyTier = 'top5' | 'top10'

export interface LoyaltyCoupon {
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minOrder: number
  maxDiscount: number | null
  expiresAt: string | null
  eligibility?: 'general' | 'criteria'
  minItems?: number
  ruleOptions?: string[]
  customRule?: string | null
}

export interface LoyaltyReward {
  code: string
  label: string
  type: 'percentage'
  value: number
  maxDiscount: number
  minOrder: number
  expiresAt: string
  used: boolean
  period: LoyaltyPeriod
}

export interface LoyaltyTopCustomer {
  rank: number
  name: string
  orders: number
  totalSpent: number
  isCurrentUser?: boolean
}

export interface LoyaltyCurrentUser {
  rank: number | null
  orders: number
  totalSpent: number
  tier: LoyaltyTier | null
  qualified: boolean
  reward: LoyaltyReward | null
  toTop5: number | null
  toTop10: number | null
}

export interface LoyaltyResponse {
  period: LoyaltyPeriod
  limit: LoyaltyLimit
  windowStart: string
  generatedAt: string
  topCustomers: LoyaltyTopCustomer[]
  top5Cutoff: number | null
  top10Cutoff: number | null
  coupons: LoyaltyCoupon[]
  lookup?: LoyaltyCoupon | null
  currentUser: LoyaltyCurrentUser | null
  signedIn: boolean
  adminView: false
  storage: string
}

export interface LoyaltyAdminCustomer {
  rank: number
  name: string
  email: string
  phone: string
  orders: number
  totalSpent: number
  tier?: LoyaltyTier | null
  reward: LoyaltyReward | null
  suggestedReward?: LoyaltyReward | null
  notificationStatus?: NotificationStatus | null
}

export interface LoyaltyAdminResponse {
  period: LoyaltyPeriod
  limit: LoyaltyLimit
  windowStart: string
  generatedAt: string
  topCustomers: LoyaltyAdminCustomer[]
  top5Cutoff: number | null
  top10Cutoff: number | null
  coupons: LoyaltyCoupon[]
  adminView: true
  storage: string
}

export async function fetchLoyalty(params: {
  period: LoyaltyPeriod
  limit: LoyaltyLimit
  code?: string
  /** Cart context so criteria coupons are only listed when eligible. */
  subtotal?: number
  items?: number
}): Promise<LoyaltyResponse> {
  const qs = new URLSearchParams({ period: params.period, limit: String(params.limit) })
  if (params.code) qs.set('code', params.code.trim().toUpperCase())
  if (params.subtotal != null) qs.set('subtotal', String(Math.max(0, params.subtotal)))
  if (params.items != null) qs.set('items', String(Math.max(0, Math.floor(params.items))))
  const res = await request(`/api/loyalty?${qs.toString()}`)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Failed to load the discount zone')
  return data as LoyaltyResponse
}

export async function fetchLoyaltyAdmin(params: {
  period: LoyaltyPeriod
  limit: LoyaltyLimit
}): Promise<LoyaltyAdminResponse> {
  const qs = new URLSearchParams({
    period: params.period,
    limit: String(params.limit),
    view: 'admin'
  })
  const res = await request(`/api/loyalty?${qs.toString()}`, { headers: authHeaders() })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Failed to load top buyers')
  return data as LoyaltyAdminResponse
}

/* ---------------------------------------------------------------- Notifications (admin approval queue) */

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
  /** Order code linked to this notification, when it is an order update. */
  orderCode?: string | null
  /** Real delivery outcome for each channel. */
  delivery?: NotificationDelivery
  createdAt: string
  reviewedAt: string | null
  reviewedBy: string | null
  sentAt?: string | null
}

export interface CreateNotificationPayload {
  type: NotificationType
  title: string
  message: string
  audience: NotificationAudience
  recipientEmail?: string | null
  recipientPhone?: string | null
  recipientName?: string | null
  metadata?: Record<string, unknown>
}

export async function fetchNotificationsAdmin(): Promise<{
  notifications: NotificationRecord[]
  counts: { pending: number; approved: number; rejected: number }
  storage: string
}> {
  const res = await request('/api/loyalty?resource=notifications', { headers: authHeaders() })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Failed to load notifications')
  return data as {
    notifications: NotificationRecord[]
    counts: { pending: number; approved: number; rejected: number }
    storage: string
  }
}

export async function fetchCustomerNotifications(): Promise<{
  notifications: NotificationRecord[]
  storage: string
}> {
  const res = await request('/api/loyalty?resource=notifications&scope=customer', {
    headers: authHeaders()
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Failed to load notifications')
  return data as { notifications: NotificationRecord[]; storage: string }
}

export async function queueNotification(payload: CreateNotificationPayload): Promise<{
  notification: NotificationRecord
  storage: string
}> {
  const res = await request('/api/loyalty?resource=notifications', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Failed to queue notification')
  return data as { notification: NotificationRecord; storage: string }
}

export async function reviewNotification(
  id: string,
  action: 'approve' | 'reject' | 'resend'
): Promise<{
  notification: NotificationRecord
  issuedCouponCode: string | null
  storage: string
}> {
  const res = await request(`/api/loyalty?resource=notifications&id=${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ action })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Failed to update notification')
  return data as {
    notification: NotificationRecord
    issuedCouponCode: string | null
    storage: string
  }
}

export async function deleteNotification(id: string): Promise<{ ok: boolean; storage: string }> {
  const res = await request(`/api/loyalty?resource=notifications&id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders()
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Failed to delete notification')
  return data as { ok: boolean; storage: string }
}

/* ---------------------------------------------------------------- Categories (admin) */

export interface CategoryRecord {
  id: string
  name: string
  slug: string
  description?: string | null
  image_url?: string | null
  is_active: boolean
  sort_order: number
  created_at: string
}

export interface CategoryPayload {
  name: string
  slug?: string
  description?: string
  image_url?: string | null
  is_active?: boolean
  sort_order?: number
}

export async function fetchCategories(): Promise<{
  categories: CategoryRecord[]
  storage: string
}> {
  const res = await request('/api/categories')
  if (!res.ok) throw new Error('Failed to fetch categories')
  return res.json()
}

export async function createCategory(payload: CategoryPayload): Promise<{
  category: CategoryRecord
  storage: string
}> {
  const res = await request('/api/categories', {
    method: 'POST',
    body: JSON.stringify(payload)
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || 'Failed to create category')
  }
  return res.json()
}

export async function updateCategory(
  id: string,
  payload: Partial<CategoryPayload>
): Promise<{ ok: boolean; storage: string }> {
  const res = await request(`/api/categories?id=${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || 'Failed to update category')
  }
  return res.json()
}

export async function deleteCategory(id: string): Promise<{ ok: boolean; storage: string }> {
  const res = await request(`/api/categories?id=${id}`, {
    method: 'DELETE'
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || 'Failed to delete category')
  }
  return res.json()
}

/* ---------------------------------------------------------------- Analytics (self-hosted) */

export interface AnalyticsStats {
  totalEvents: number
  pageViews: number
  orders: number
  totalRevenue: number
  conversionRate: number
  byEvent: Array<{ event: string; count: number; totalValue: number }>
}

export interface AnalyticsEventPayload {
  event: 'page_view' | 'order_placed' | 'product_view' | 'add_to_cart' | 'checkout_started' | 'coupon_applied' | 'signup' | 'signin'
  path: string
  referrer?: string
  value?: number
  metadata?: Record<string, string | number>
}

export async function trackEvent(payload: AnalyticsEventPayload): Promise<void> {
  try {
    await request('/api/analytics', {
      method: 'POST',
      body: JSON.stringify(payload)
    })
  } catch {
    /* Analytics failures should never break the user experience */
  }
}

export async function fetchAnalyticsStats(range: '7d' | '30d' | '90d' = '7d'): Promise<{
  stats: AnalyticsStats
  storage: string
  range: string
}> {
  const res = await request(`/api/analytics?range=${range}`)
  if (!res.ok) throw new Error('Failed to fetch analytics')
  return res.json()
}


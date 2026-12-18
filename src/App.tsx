/**
 * First Look Menswear — App shell with React Router.
 *
 * Public routes: /, /collections, /shop, /product/:id, /cart, /checkout,
 * /order-confirmed, /contact, /account, /auth
 * Admin routes: /admin (renders Admin portal, requires admin session)
 *
 * The landing route (/) uses its own floating glass-pill header and is a
 * single immersive showroom screen, so the global Navbar/Footer are hidden
 * there to avoid duplicate chrome. All other routes keep the standard shell.
 */
import type { ReactNode } from 'react'
import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider } from '@/contexts/AuthContext'
import { CartProvider } from '@/contexts/CartContext'
import { ToastProvider } from '@/contexts/ToastContext'
import { Navbar } from '@/components/Navbar'
import { Footer } from '@/components/Footer'
import Home from '@/pages/Home'
import Collections from '@/pages/Collections'
import Shop from '@/pages/Shop'
import ProductDetail from '@/pages/ProductDetail'
import Cart from '@/pages/Cart'
import Checkout from '@/pages/Checkout'
import OrderConfirmed from '@/pages/OrderConfirmed'
import Contact from '@/pages/Contact'
import Account from '@/pages/Account'
import Auth from '@/pages/Auth'
const Admin = lazy(() => import('@/pages/Admin'))
import { trackEvent } from '@/lib/api'

function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const hideChrome = pathname === '/' || pathname.startsWith('/admin')

  useEffect(() => {
    trackEvent({ event: 'page_view', path: pathname })
  }, [pathname])

  return (
    <div className="min-h-screen bg-[#080808] text-white selection:bg-[#C6A66B]/30">
      {!hideChrome && <Navbar />}
      <main>{children}</main>
      {!hideChrome && <Footer />}
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <ToastProvider>
          <BrowserRouter>
            <AppShell>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/collections" element={<Collections />} />
                <Route path="/shop" element={<Shop />} />
                <Route path="/product/:id" element={<ProductDetail />} />
                <Route path="/cart" element={<Cart />} />
                <Route path="/checkout" element={<Checkout />} />
                <Route path="/order-confirmed" element={<OrderConfirmed />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/account" element={<Account />} />
                <Route path="/auth" element={<Auth />} />
                <Route path="/admin" element={<Suspense fallback={<div className="min-h-screen bg-[#080808]" />}><Admin /></Suspense>} />
                <Route path="/admin/login" element={<Navigate to="/auth?mode=admin" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AppShell>
          </BrowserRouter>
        </ToastProvider>
      </CartProvider>
    </AuthProvider>
  )
}

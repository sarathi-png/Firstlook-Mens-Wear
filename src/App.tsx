/**
 * First Look Menswear — App shell with React Router.
 *
 * Public routes: /, /collections, /shop, /product/:id, /cart, /checkout,
 * /order-confirmed, /contact, /account, /auth
 * Admin routes: /admin (renders Admin portal, requires admin session)
 *
 * The admin console (/admin) renders its own full-screen dark shell, so the
 * storefront Navbar/Footer are hidden there. Every storefront page (including
 * the new marketplace-style home) uses the shared light Navbar/Footer.
 */
import type { ReactNode } from 'react'
import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider } from '@/contexts/AuthContext'
import { CartProvider } from '@/contexts/CartContext'
import { ToastProvider } from '@/contexts/ToastContext'
import { DialogProvider } from '@/contexts/DialogContext'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { Navbar } from '@/components/Navbar'
import { Footer } from '@/components/Footer'
import Home from '@/pages/Home'
import Collections from '@/pages/Collections'
import Shop from '@/pages/Shop'
import ProductDetail from '@/pages/ProductDetail'
import Cart from '@/pages/Cart'
import Checkout from '@/pages/Checkout'
import OrderConfirmed from '@/pages/OrderConfirmed'
import TrackOrder from '@/pages/TrackOrder'
import Contact from '@/pages/Contact'
import Account from '@/pages/Account'
import Auth from '@/pages/Auth'
const Admin = lazy(() => import('@/pages/Admin'))
import { trackEvent } from '@/lib/api'

function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const hideChrome = pathname.startsWith('/admin')

  useEffect(() => {
    trackEvent({ event: 'page_view', path: pathname })
  }, [pathname])

  return (
    <div className="min-h-screen bg-[#F4F5F7] dark:bg-[#0b0e14] text-slate-900 selection:bg-rose-200/60">
      {!hideChrome && <Navbar />}
      <main>{children}</main>
      {!hideChrome && <Footer />}
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CartProvider>
          <ToastProvider>
            <DialogProvider>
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
                    <Route path="/track" element={<TrackOrder />} />
                    <Route path="/contact" element={<Contact />} />
                    <Route path="/account" element={<Account />} />
                    <Route path="/auth" element={<Auth />} />
                    <Route path="/admin" element={<Suspense fallback={<div className="min-h-screen bg-[#F4F5F7] dark:bg-[#0b0e14]" />}><Admin /></Suspense>} />
                    <Route path="/admin/login" element={<Navigate to="/auth?mode=admin" replace />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </AppShell>
              </BrowserRouter>
            </DialogProvider>
          </ToastProvider>
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

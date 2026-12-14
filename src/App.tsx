/**
 * First Look Menswear — App shell with React Router.
 *
 * Public routes: /, /collections, /shop, /product/:id, /cart, /checkout,
 * /order-confirmed, /contact, /account, /auth
 * Admin routes: /admin (renders Admin portal)
 *
 * The landing route (/) uses its own floating glass-pill header and is a
 * single immersive showroom screen, so the global Navbar/Footer are hidden
 * there to avoid duplicate chrome. All other routes keep the standard shell.
 */
import { useState, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider } from '@/contexts/AuthContext'
import { CartProvider } from '@/contexts/CartContext'
import { Toast } from '@/components/Toast'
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
import Admin from '@/pages/Admin'

type ToastState = { message: string; product?: string } | null

function AppShell({ children, toast, onCloseToast }: { children: ReactNode; toast: ToastState; onCloseToast: () => void }) {
  const { pathname } = useLocation()
  const isLandingPage = pathname === '/'

  return (
    <div className="min-h-screen bg-[#080808] text-white selection:bg-[#C6A66B]/30">
      {!isLandingPage && <Navbar />}
      <main>{children}</main>
      {!isLandingPage && <Footer />}
      {toast && <Toast message={toast.message} product={toast.product} onClose={onCloseToast} />}
    </div>
  )
}

export default function App() {
  const [toast, setToast] = useState<ToastState>(null)

  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <AppShell toast={toast} onCloseToast={() => setToast(null)}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/collections" element={<Collections />} />
              <Route path="/shop" element={<Shop />} />
              <Route path="/product/:id" element={<ProductDetail />} />
              <Route path="/cart" element={<Cart />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/order-confirmed" element={<OrderConfirmed order={{ id: '#FL-2026-0001', status: 'Confirmed', createdAt: new Date().toISOString(), paymentMethod: 'COD', total: 0 }} />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/account" element={<Account />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppShell>
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  )
}

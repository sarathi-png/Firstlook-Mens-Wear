/* eslint-disable react-refresh/only-export-components */
/**
 * Auth context — manages customer/admin session via JWT.
 */
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode
} from 'react'
import {
  adminLogin,
  customerLogin,
  customerRegister,
  verifySession,
  logout,
  type AuthUser
} from '@/lib/api'

type AuthContextValue = {
  user: AuthUser | null
  loading: boolean
  isAuthenticated: boolean
  isAdmin: boolean
  login: (email: string, password: string, asAdmin?: boolean) => Promise<void>
  register: (payload: {
    email: string
    password: string
    full_name?: string
    phone?: string
  }) => Promise<void>
  adminLogin: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const data = await verifySession()
        if (mounted && data.valid && data.user) setUser(data.user)
      } catch {
        /* session invalid */
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [])

  const signIn = useCallback(
    async (email: string, password: string, asAdmin = false) => {
      setLoading(true)
      try {
        if (asAdmin) {
          const data = await adminLogin(email, password)
          setUser({ id: 'admin', email: data.user.email, role: 'admin' })
        } else {
          const data = await customerLogin({ email, password })
          setUser(data.user)
        }
      } finally {
        setLoading(false)
      }
    },
    []
  )

  const signUp = useCallback(
    async (payload: { email: string; password: string; full_name?: string; phone?: string }) => {
      setLoading(true)
      try {
        const data = await customerRegister(payload)
        setUser(data.user)
      } finally {
        setLoading(false)
      }
    },
    []
  )

  const signInAdmin = useCallback(
    async (email: string, password: string) => {
      setLoading(true)
      try {
        const data = await adminLogin(email, password)
        setUser({ id: 'admin', email: data.user.email, role: 'admin' })
      } finally {
        setLoading(false)
      }
    },
    []
  )

  const signOut = useCallback(() => {
    logout()
    setUser(null)
  }, [])

  const value: AuthContextValue = {
    user,
    loading,
    isAuthenticated: !!user,
    isAdmin: user?.role === 'admin',
    login: signIn,
    register: signUp,
    adminLogin: signInAdmin,
    logout: signOut
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}

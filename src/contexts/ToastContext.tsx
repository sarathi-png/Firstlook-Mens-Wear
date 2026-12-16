/* eslint-disable react-refresh/only-export-components */
/**
 * Toast provider — exposes a showToast() helper to any component.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { Toast } from '@/components/Toast'

type ToastState = { message: string; product?: string } | null

type ToastContextValue = {
  showToast: (message: string, product?: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null)
  const timerRef = useRef<number | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const close = useCallback(() => {
    clearTimer()
    setToast(null)
  }, [clearTimer])

  const showToast = useCallback(
    (message: string, product?: string) => {
      clearTimer()
      setToast({ message, product })
      timerRef.current = window.setTimeout(() => {
        setToast(null)
        timerRef.current = null
      }, 3200)
    },
    [clearTimer]
  )

  useEffect(() => clearTimer, [clearTimer])

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && <Toast message={toast.message} product={toast.product} onClose={close} />}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within a ToastProvider')
  return ctx
}

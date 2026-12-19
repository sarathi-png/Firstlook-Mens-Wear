/* eslint-disable react-refresh/only-export-components */
/**
 * Toast provider — stacked, themed notifications for both storefront and admin.
 * Backwards-compatible with showToast(message, detail?, variant?) plus
 * convenience helpers toast.success / error / warning / info.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { AnimatePresence } from 'framer-motion'
import { Toast, type ToastVariant } from '@/components/Toast'

type ToastItem = {
  id: string
  message: string
  detail?: string
  variant: ToastVariant
}

type ToastContextValue = {
  showToast: (message: string, detail?: string, variant?: ToastVariant) => void
  success: (message: string, detail?: string) => void
  error: (message: string, detail?: string) => void
  warning: (message: string, detail?: string) => void
  info: (message: string, detail?: string) => void
  dismiss: (id: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timersRef = useRef<Map<string, number>>(new Map())

  const dismiss = useCallback((id: string) => {
    const t = timersRef.current.get(id)
    if (t !== undefined) {
      window.clearTimeout(t)
      timersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (message: string, detail?: string, variant: ToastVariant = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev.slice(-2), { id, message, detail, variant }])
      const duration = variant === 'error' ? 5000 : 3500
      const timer = window.setTimeout(() => dismiss(id), duration)
      timersRef.current.set(id, timer)
    },
    [dismiss]
  )

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((t) => window.clearTimeout(t))
      timers.clear()
    }
  }, [])

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success: (message, detail) => showToast(message, detail, 'success'),
      error: (message, detail) => showToast(message, detail, 'error'),
      warning: (message, detail) => showToast(message, detail, 'warning'),
      info: (message, detail) => showToast(message, detail, 'info'),
      dismiss
    }),
    [showToast, dismiss]
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="pointer-events-none fixed bottom-5 right-5 left-5 sm:left-auto z-[120] flex flex-col items-center sm:items-end gap-2.5"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((item) => (
            <Toast
              key={item.id}
              id={item.id}
              message={item.message}
              detail={item.detail}
              variant={item.variant}
              onClose={dismiss}
            />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within a ToastProvider')
  return ctx
}

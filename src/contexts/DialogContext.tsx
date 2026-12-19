/* eslint-disable react-refresh/only-export-components */
/**
 * Custom Dialog Provider — replaces native browser alert()/confirm() popups
 * with animated, accessible, light/dark-themed modals matching our design system.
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
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, ShieldCheck, Trash2, X } from 'lucide-react'

export type DialogVariant = 'primary' | 'danger' | 'success' | 'warning' | 'error' | 'info'

export interface ConfirmOptions {
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'primary' | 'danger' | 'success' | 'warning'
}

export interface AlertOptions {
  title: string
  message: string
  okLabel?: string
  variant?: 'success' | 'error' | 'warning' | 'info'
}

type DialogState =
  | {
      kind: 'confirm'
      options: ConfirmOptions
      resolve: (ok: boolean) => void
    }
  | {
      kind: 'alert'
      options: AlertOptions
      resolve: () => void
    }

type DialogContextValue = {
  confirm: (options: ConfirmOptions) => Promise<boolean>
  alert: (options: AlertOptions) => Promise<void>
}

const DialogContext = createContext<DialogContextValue | null>(null)

function getVariantStyle(variant: DialogVariant) {
  switch (variant) {
    case 'danger':
      return {
        Icon: Trash2,
        iconBox: 'bg-red-50 text-red-600 border border-red-200',
        confirmBtn: 'bg-red-600 hover:bg-red-700 text-white shadow-sm shadow-red-600/20'
      }
    case 'success':
      return {
        Icon: CheckCircle2,
        iconBox: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
        confirmBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20'
      }
    case 'warning':
      return {
        Icon: AlertTriangle,
        iconBox: 'bg-amber-50 text-amber-700 border border-amber-200',
        confirmBtn: 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm shadow-amber-600/20'
      }
    case 'error':
      return {
        Icon: AlertCircle,
        iconBox: 'bg-red-50 text-red-600 border border-red-200',
        confirmBtn: 'bg-slate-900 hover:bg-slate-800 text-white'
      }
    case 'info':
      return {
        Icon: Info,
        iconBox: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
        confirmBtn: 'bg-slate-900 hover:bg-slate-800 text-white'
      }
    default:
      return {
        Icon: ShieldCheck,
        iconBox: 'bg-rose-50 text-rose-600 border border-rose-200',
        confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-600/20'
      }
  }
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const confirmBtnRef = useRef<HTMLButtonElement>(null)

  const settle = useCallback((accepted: boolean) => {
    setDialog((current) => {
      if (!current) return null
      if (current.kind === 'confirm') current.resolve(accepted)
      else current.resolve()
      return null
    })
  }, [])

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setDialog((prev) => {
        if (prev?.kind === 'confirm') prev.resolve(false)
        else if (prev?.kind === 'alert') prev.resolve()
        return { kind: 'confirm', options, resolve }
      })
    })
  }, [])

  const alert = useCallback((options: AlertOptions): Promise<void> => {
    return new Promise((resolve) => {
      setDialog((prev) => {
        if (prev?.kind === 'confirm') prev.resolve(false)
        else if (prev?.kind === 'alert') prev.resolve()
        return { kind: 'alert', options, resolve }
      })
    })
  }, [])

  useEffect(() => {
    if (!dialog) return
    const timer = window.setTimeout(() => confirmBtnRef.current?.focus(), 40)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        settle(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [dialog, settle])

  const value = useMemo<DialogContextValue>(() => ({ confirm, alert }), [confirm, alert])

  const variant: DialogVariant = dialog?.options.variant ?? 'primary'
  const { Icon, iconBox, confirmBtn } = getVariantStyle(variant)

  return (
    <DialogContext.Provider value={value}>
      {children}
      <AnimatePresence>
        {dialog && (
          <motion.div
            key="fl-dialog-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => settle(false)}
            className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          >
            <motion.div
              key="fl-dialog-panel"
              role={dialog.kind === 'confirm' ? 'alertdialog' : 'dialog'}
              aria-modal="true"
              aria-labelledby="fl-dialog-title"
              aria-describedby="fl-dialog-desc"
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[440px] bg-white border border-slate-200 rounded-2xl shadow-[0_28px_80px_rgba(2,6,23,0.38)] p-6"
            >
              <div className="flex items-start gap-3.5">
                <div className={`w-11 h-11 rounded-2xl ${iconBox} flex items-center justify-center shrink-0`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 id="fl-dialog-title" className="text-[16px] font-bold text-slate-900 leading-snug">
                    {dialog.options.title}
                  </h2>
                  <p id="fl-dialog-desc" className="mt-1.5 text-[13px] text-slate-500 leading-relaxed whitespace-pre-line">
                    {dialog.options.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => settle(false)}
                  aria-label="Close dialog"
                  className="w-8 h-8 -mr-1 -mt-1 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-6 flex items-center justify-end gap-2.5">
                {dialog.kind === 'confirm' && (
                  <button
                    type="button"
                    onClick={() => settle(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[13px] font-semibold text-slate-700 transition-colors"
                  >
                    {dialog.options.cancelLabel || 'Cancel'}
                  </button>
                )}
                <button
                  ref={confirmBtnRef}
                  type="button"
                  onClick={() => settle(true)}
                  className={`px-5 py-2.5 rounded-xl text-[13px] font-semibold transition-colors ${confirmBtn}`}
                >
                  {dialog.kind === 'confirm'
                    ? dialog.options.confirmLabel || 'Confirm'
                    : dialog.options.okLabel || 'OK'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </DialogContext.Provider>
  )
}

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext)
  if (!ctx) throw new Error('useDialog must be used within a DialogProvider')
  return ctx
}

/**
 * Toast notification — modern animated snackbar supporting success, error,
 * warning, and info states across both light and dark themes.
 */
import { motion } from 'framer-motion'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'

export type ToastVariant = 'success' | 'error' | 'warning' | 'info'

export interface ToastProps {
  id: string
  message: string
  detail?: string
  variant?: ToastVariant
  onClose: (id: string) => void
}

const VARIANT_META: Record<
  ToastVariant,
  { Icon: typeof CheckCircle2; iconBg: string; border: string; bar: string }
> = {
  success: {
    Icon: CheckCircle2,
    iconBg: 'bg-emerald-50 text-emerald-600',
    border: 'border-emerald-200',
    bar: 'bg-emerald-500'
  },
  error: {
    Icon: AlertCircle,
    iconBg: 'bg-red-50 text-red-600',
    border: 'border-red-200',
    bar: 'bg-red-500'
  },
  warning: {
    Icon: AlertTriangle,
    iconBg: 'bg-amber-50 text-amber-700',
    border: 'border-amber-200',
    bar: 'bg-amber-500'
  },
  info: {
    Icon: Info,
    iconBg: 'bg-indigo-50 text-indigo-700',
    border: 'border-indigo-200',
    bar: 'bg-indigo-500'
  }
}

export function Toast({ id, message, detail, variant = 'success', onClose }: ToastProps) {
  const { Icon, iconBg, border, bar } = VARIANT_META[variant]
  return (
    <motion.div
      layout
      role={variant === 'error' ? 'alert' : 'status'}
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className={`pointer-events-auto relative overflow-hidden w-[min(92vw,420px)] bg-white border ${border} rounded-2xl shadow-[0_18px_48px_rgba(15,23,42,0.22)] px-4 py-3 flex items-start gap-3`}
    >
      <span className={`absolute inset-y-0 left-0 w-1 ${bar}`} aria-hidden="true" />
      <div className={`w-8 h-8 rounded-xl ${iconBg} flex items-center justify-center shrink-0 mt-0.5`}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="text-[13px] font-semibold text-slate-900 leading-snug">{message}</div>
        {detail && <div className="text-[11.5px] text-slate-500 mt-0.5 leading-snug break-words">{detail}</div>}
      </div>
      <button
        type="button"
        onClick={() => onClose(id)}
        aria-label="Dismiss notification"
        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </motion.div>
  )
}

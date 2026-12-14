/**
 * Toast notification — "Added to bag" style.
 */
import { AnimatePresence, motion } from 'framer-motion'
import { ShoppingBag } from 'lucide-react'

interface ToastProps {
  message: string
  product?: string
  onClose: () => void
}

export function Toast({ message, product, onClose }: ToastProps) {
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-[#141414] border border-white/10 px-5 py-3.5 text-[13px] flex items-center gap-3 z-50 shadow-[0_16px_40px_rgba(0,0,0,0.5)] rounded-lg"
      >
        <div className="w-7 h-7 bg-white text-black flex items-center justify-center">
          <ShoppingBag className="w-3.5 h-3.5" />
        </div>
        <span className="text-white">{message}</span>
        {product && <span className="text-[#A1A1A1]">— {product}</span>}
        <button onClick={onClose} className="ml-auto text-[#A1A1A1] hover:text-white">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </motion.div>
    </AnimatePresence>
  )
}

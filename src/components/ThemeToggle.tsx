/**
 * ThemeToggle — animated light/dark switch with a sliding knob.
 * The radial reveal in ThemeContext originates from this button's centre.
 */
import type { MouseEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/contexts/ThemeContext'

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme()
  const reducedMotion = useReducedMotion()
  const isDark = theme === 'dark'

  const handleToggle = (e: MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    toggleTheme({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    })
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Light mode' : 'Dark mode'}
      onClick={handleToggle}
      className={`relative inline-flex h-8 w-16 shrink-0 items-center rounded-full border border-slate-200 bg-slate-100 shadow-inner transition-colors hover:border-rose-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 ${className}`}
    >
      <span className="grid h-full w-full grid-cols-2 place-items-center" aria-hidden="true">
        <Sun
          className={`relative z-10 h-3.5 w-3.5 transition-colors duration-300 ${
            isDark ? 'text-[#8b97ab]' : 'text-[#d97706]'
          }`}
        />
        <Moon
          className={`relative z-10 h-3.5 w-3.5 transition-colors duration-300 ${
            isDark ? 'text-[#312e81]' : 'text-[#94a3b8]'
          }`}
        />
      </span>
      <motion.span
        initial={false}
        animate={{ x: isDark ? 32 : 0 }}
        transition={
          reducedMotion
            ? { duration: 0 }
            : { type: 'spring', stiffness: 520, damping: 32, mass: 0.7 }
        }
        className="pointer-events-none absolute left-[3px] top-[3px] h-6 w-6 rounded-full border border-slate-200/70 bg-[#ffffff] shadow-[0_2px_8px_rgba(15,23,42,0.2)]"
        aria-hidden="true"
      />
    </button>
  )
}

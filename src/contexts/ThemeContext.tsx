/* eslint-disable react-refresh/only-export-components */
/**
 * Theme context — light / dark storefront theme with persistence and an
 * animated transition (View Transitions circular reveal when supported,
 * otherwise a short colour cross-fade).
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
import { flushSync } from 'react-dom'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'fl_theme'

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished?: Promise<void> }
}

type ThemeOrigin = { x: number; y: number }

type ThemeContextValue = {
  theme: Theme
  setTheme: (theme: Theme, origin?: ThemeOrigin) => void
  toggleTheme: (origin?: ThemeOrigin) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function readStoredTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    /* storage unavailable */
  }
  return 'light'
}

function applyTheme(theme: Theme): void {
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a0d13' : '#F4F5F7')
}

/** Apply the saved theme before the first render to avoid a light flash. */
export function initTheme(): Theme {
  const theme = readStoredTheme()
  applyTheme(theme)
  return theme
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme())
  const themeRef = useRef<Theme>(theme)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const commitTheme = useCallback((next: Theme, origin?: ThemeOrigin) => {
    if (themeRef.current === next) return
    themeRef.current = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* storage unavailable */
    }

    const root = document.documentElement
    if (origin) {
      root.style.setProperty('--theme-x', `${Math.round(origin.x)}px`)
      root.style.setProperty('--theme-y', `${Math.round(origin.y)}px`)
    }
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const doc = document as ViewTransitionDocument
    const run = () => {
      applyTheme(next)
      flushSync(() => setThemeState(next))
    }

    if (!reducedMotion && typeof doc.startViewTransition === 'function') {
      try {
        doc.startViewTransition(run)
      } catch {
        run()
      }
    } else {
      if (!reducedMotion) {
        if (timerRef.current !== null) window.clearTimeout(timerRef.current)
        root.classList.add('theme-transition')
        timerRef.current = window.setTimeout(() => {
          root.classList.remove('theme-transition')
          timerRef.current = null
        }, 500)
      }
      run()
    }
  }, [])

  const setTheme = useCallback(
    (next: Theme, origin?: ThemeOrigin) => commitTheme(next, origin),
    [commitTheme]
  )

  const toggleTheme = useCallback(
    (origin?: ThemeOrigin) =>
      commitTheme(themeRef.current === 'dark' ? 'light' : 'dark', origin),
    [commitTheme]
  )

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}

/**
 * Store highlight / trust strip cards shown beneath the category row on the
 * home page. Persisted via /api/products?resource=highlights (Neon Postgres)
 * with a localStorage cache/fallback for instant rendering and offline dev.
 */
import type { ComponentType } from 'react'
import {
  Award,
  BadgeCheck,
  Banknote,
  Clock,
  Gift,
  Headphones,
  Heart,
  Lock,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Truck,
  Zap
} from 'lucide-react'
import { getAuthToken } from '@/lib/api'

export const HIGHLIGHT_ICON_KEYS = [
  'truck',
  'banknote',
  'refresh',
  'shield',
  'badge',
  'sparkles',
  'star',
  'award',
  'clock',
  'headphones',
  'lock',
  'gift',
  'tag',
  'heart',
  'zap',
  'package'
] as const

export type HighlightIconKey = (typeof HIGHLIGHT_ICON_KEYS)[number]

export interface StoreHighlight {
  id: string
  icon: HighlightIconKey
  title: string
  desc: string
}

export const HIGHLIGHT_ICON_MAP: Record<HighlightIconKey, ComponentType<{ className?: string }>> = {
  truck: Truck,
  banknote: Banknote,
  refresh: RefreshCw,
  shield: ShieldCheck,
  badge: BadgeCheck,
  sparkles: Sparkles,
  star: Star,
  award: Award,
  clock: Clock,
  headphones: Headphones,
  lock: Lock,
  gift: Gift,
  tag: Tag,
  heart: Heart,
  zap: Zap,
  package: PackageCheck
}

export const HIGHLIGHT_ICON_OPTIONS: { key: HighlightIconKey; label: string }[] = [
  { key: 'truck', label: 'Delivery' },
  { key: 'banknote', label: 'Cash / COD' },
  { key: 'refresh', label: 'Returns' },
  { key: 'shield', label: 'Quality' },
  { key: 'badge', label: 'Verified' },
  { key: 'sparkles', label: 'New / Style' },
  { key: 'star', label: 'Top Rated' },
  { key: 'award', label: 'Award' },
  { key: 'clock', label: 'Fast Time' },
  { key: 'headphones', label: 'Support' },
  { key: 'lock', label: 'Secure' },
  { key: 'gift', label: 'Gift / Offer' },
  { key: 'tag', label: 'Best Price' },
  { key: 'heart', label: 'Loved' },
  { key: 'zap', label: 'Express' },
  { key: 'package', label: 'Packed' }
]

export const DEFAULT_HIGHLIGHTS: StoreHighlight[] = [
  { id: 'fast-dispatch', icon: 'truck', title: 'Fast Dispatch', desc: 'Quick delivery across India' },
  { id: 'cod', icon: 'banknote', title: 'Cash on Delivery', desc: 'Pay when your order arrives' },
  { id: 'easy-returns', icon: 'refresh', title: '7-Day Easy Returns', desc: 'Simple, no-stress returns' },
  { id: 'quality-assured', icon: 'shield', title: 'Quality Assured', desc: 'Handpicked fabrics & fits' }
]

export const HIGHLIGHTS_STORAGE_KEY = 'fl_store_highlights'
export const HIGHLIGHTS_EVENT = 'fl-highlights-updated'

function isHighlightIconKey(value: unknown): value is HighlightIconKey {
  return typeof value === 'string' && (HIGHLIGHT_ICON_KEYS as readonly string[]).includes(value)
}

function normalizeHighlights(input: unknown): StoreHighlight[] | null {
  if (!Array.isArray(input)) return null
  return input
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item, idx) => {
      const title = typeof item.title === 'string' ? item.title.trim() : ''
      const desc = typeof item.desc === 'string' ? item.desc.trim() : ''
      if (!title || !desc) return null
      return {
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim()
            : `highlight-${idx + 1}`,
        icon: isHighlightIconKey(item.icon) ? item.icon : 'badge',
        title,
        desc
      }
    })
    .filter((item): item is StoreHighlight => item !== null)
}

export function getCachedHighlights(): StoreHighlight[] {
  try {
    const raw = localStorage.getItem(HIGHLIGHTS_STORAGE_KEY)
    if (!raw) return DEFAULT_HIGHLIGHTS
    const parsed = normalizeHighlights(JSON.parse(raw))
    return parsed !== null ? parsed : DEFAULT_HIGHLIGHTS
  } catch {
    return DEFAULT_HIGHLIGHTS
  }
}

export function setCachedHighlights(items: StoreHighlight[]): void {
  try {
    localStorage.setItem(HIGHLIGHTS_STORAGE_KEY, JSON.stringify(items))
  } catch {
    /* ignore storage errors */
  }
  try {
    window.dispatchEvent(new Event(HIGHLIGHTS_EVENT))
  } catch {
    /* ignore */
  }
}

export function getHighlightIcon(icon: string): ComponentType<{ className?: string }> {
  return isHighlightIconKey(icon) ? HIGHLIGHT_ICON_MAP[icon] : BadgeCheck
}

export async function fetchStoreHighlights(): Promise<{
  highlights: StoreHighlight[]
  storage: 'neon' | 'memory' | 'local'
}> {
  try {
    const res = await fetch('/api/products?resource=highlights')
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as {
      highlights?: unknown
      storage?: 'neon' | 'memory'
    }
    const normalized = normalizeHighlights(data.highlights)
    if (normalized !== null) {
      setCachedHighlights(normalized)
      return { highlights: normalized, storage: data.storage === 'neon' ? 'neon' : 'memory' }
    }
  } catch {
    /* fall back to cached / default highlights */
  }
  return { highlights: getCachedHighlights(), storage: 'local' }
}

export async function saveStoreHighlights(items: StoreHighlight[]): Promise<{
  highlights: StoreHighlight[]
  storage: 'neon' | 'memory' | 'local'
}> {
  const token = getAuthToken()
  try {
    const res = await fetch('/api/products?resource=highlights', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ highlights: items })
    })
    if (res.status === 404) {
      setCachedHighlights(items)
      return { highlights: items, storage: 'local' }
    }
    const data = (await res.json()) as {
      highlights?: unknown
      storage?: 'neon' | 'memory'
      error?: string
    }
    if (!res.ok) throw new Error(data.error || 'Could not save highlight cards')
    const saved = normalizeHighlights(data.highlights) ?? items
    setCachedHighlights(saved)
    return { highlights: saved, storage: data.storage === 'neon' ? 'neon' : 'memory' }
  } catch (err) {
    if (err instanceof TypeError || (err as Error).message === 'Failed to fetch') {
      setCachedHighlights(items)
      return { highlights: items, storage: 'local' }
    }
    throw err
  }
}

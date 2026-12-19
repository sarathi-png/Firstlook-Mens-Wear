/**
 * Reactive store highlight cards (trust strip on the home page).
 * Hydrates immediately from local cache/defaults, then syncs with the API.
 */
import { useEffect, useState } from 'react'
import {
  HIGHLIGHTS_EVENT,
  fetchStoreHighlights,
  getCachedHighlights,
  type StoreHighlight
} from '@/lib/highlights'

export function useStoreHighlights(): {
  highlights: StoreHighlight[]
  loading: boolean
} {
  const [highlights, setHighlights] = useState<StoreHighlight[]>(() => getCachedHighlights())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    fetchStoreHighlights()
      .then((res) => {
        if (active) setHighlights(res.highlights)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    const syncFromCache = () => {
      if (active) setHighlights(getCachedHighlights())
    }
    window.addEventListener(HIGHLIGHTS_EVENT, syncFromCache)
    window.addEventListener('storage', syncFromCache)
    return () => {
      active = false
      window.removeEventListener(HIGHLIGHTS_EVENT, syncFromCache)
      window.removeEventListener('storage', syncFromCache)
    }
  }, [])

  return { highlights, loading }
}

/**
 * useProducts — loads catalog from the API, falling back to a seeded dataset.
 */
import { useState, useEffect, useCallback } from 'react'
import { fetchProducts, type Product } from '@/lib/api'

// Seeded fallback catalog used when the API is not configured.
// Cleared — add live items via the Admin panel / Neon DB.
const SEEDED: Product[] = []

export function useProducts() {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [storage, setStorage] = useState<'neon' | 'memory' | 'client-seed'>('client-seed')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchProducts({ featured: false })
      setStorage(data.storage as any)
      setProducts(data.products ?? SEEDED)
    } catch {
      setProducts(SEEDED)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return { products, loading, storage }
}

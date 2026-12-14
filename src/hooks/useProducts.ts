/**
 * useProducts — loads catalog from the API, falling back to a seeded dataset.
 */
import { useState, useEffect, useCallback } from 'react'
import { fetchProducts, type Product } from '@/lib/api'

// Seeded fallback catalog used when the API is not configured.
const SEEDED: Product[] = [
  {
    id: '1',
    sku: 'FL-OS-014',
    name: 'Textured Charcoal Overshirt',
    slug: 'textured-charcoal-overshirt',
    price: 2499,
    originalPrice: 2999,
    category: 'Casual Wear',
    image: 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=800&auto=format&fit=crop&q=80',
    images: [],
    color: 'Obsidian Charcoal',
    stock: 18,
    sizes: ['S', 'M', 'L', 'XL'],
    flags: ['New Arrival', 'Featured'],
    description: 'Structured heavyweight brushed-twill overshirt designed for clean layering over tees or knitwear.',
    sold: 42,
    isFeatured: true
  },
  {
    id: '2',
    sku: 'FL-SH-021',
    name: 'Mandarin Linen Shirt',
    slug: 'mandarin-linen-shirt',
    price: 1899,
    category: 'Shirts',
    image: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800&auto=format&fit=crop&q=80',
    images: [],
    color: 'Warm Stone',
    stock: 24,
    sizes: ['S', 'M', 'L', 'XL'],
    flags: ['Trending'],
    description: 'Breathable linen blend with mandarin collar, perfect for coastal evenings.',
    sold: 38,
    isFeatured: false
  },
  {
    id: '3',
    sku: 'FL-TS-008',
    name: 'Heavyweight Essential Tee',
    slug: 'heavyweight-essential-tee',
    price: 1199,
    category: 'T-Shirts',
    image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800&auto=format&fit=crop&q=80',
    images: [],
    color: 'Jet Black',
    stock: 36,
    sizes: ['S', 'M', 'L', 'XL'],
    flags: [],
    description: 'Heavyweight 280 GSM combed cotton crewneck with boxy streetwear drape.',
    sold: 31,
    isFeatured: false
  },
  {
    id: '4',
    sku: 'FL-TR-033',
    name: 'Tailored Pleated Trousers',
    slug: 'tailored-pleated-trousers',
    price: 2299,
    category: 'Jeans & Trousers',
    image: 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=800&auto=format&fit=crop&q=80',
    images: [],
    color: 'Obsidian',
    stock: 0,
    sizes: ['S', 'M', 'L', 'XL'],
    flags: [],
    description: 'Tailored pleated trousers with straight-fit denim structure.',
    sold: 26,
    isFeatured: false
  },
  {
    id: '5',
    sku: 'FL-SH-019',
    name: 'Olive Structured Shirt',
    slug: 'olive-structured-shirt',
    price: 1799,
    category: 'Shirts',
    image: 'https://images.unsplash.com/photo-1598032895397-b9472444bf93?w=800&auto=format&fit=crop&q=80',
    images: [],
    color: 'Olive Dusk',
    stock: 14,
    sizes: ['S', 'M', 'L', 'XL'],
    flags: [],
    description: 'Structured shirt with hidden placket and architectural shoulder.',
    sold: 19,
    isFeatured: false
  },
  {
    id: '6',
    sku: 'FL-JK-007',
    name: 'Layered Studio Jacket',
    slug: 'layered-studio-jacket',
    price: 3199,
    category: 'Casual Wear',
    image: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=800&auto=format&fit=crop&q=80',
    images: [],
    color: 'Studio Black',
    stock: 9,
    sizes: ['S', 'M', 'L', 'XL'],
    flags: ['New Arrival'],
    description: 'Layered studio jacket with technical quilting and matte hardware.',
    sold: 12,
    isFeatured: false
  },
  {
    id: '7',
    sku: 'FL-TS-012',
    name: 'Boxy Mock Neck Tee',
    slug: 'boxy-mock-neck-tee',
    price: 1399,
    category: 'T-Shirts',
    image: 'https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=800&auto=format&fit=crop&q=80',
    images: [],
    color: 'Bone',
    stock: 22,
    sizes: ['S', 'M', 'L', 'XL'],
    flags: ['Trending'],
    description: 'Boxy mock neck with dropped shoulders and heavyweight drape.',
    sold: 17,
    isFeatured: false
  },
  {
    id: '8',
    sku: 'FL-JN-004',
    name: 'Straight-Fit Raw Denim',
    slug: 'straight-fit-raw-denim',
    price: 2799,
    category: 'Jeans & Trousers',
    image: 'https://images.unsplash.com/photo-1542272604-787c3835535d?w=800&auto=format&fit=crop&q=80',
    images: [],
    color: 'Raw Indigo',
    stock: 16,
    sizes: ['S', 'M', 'L', 'XL'],
    flags: [],
    description: 'Straight-fit raw denim with selvedge detail and tailored hem.',
    sold: 21,
    isFeatured: false
  }
]

export function useProducts() {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [storage, setStorage] = useState<'supabase' | 'memory' | 'client-seed'>('client-seed')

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

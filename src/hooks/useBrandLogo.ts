/**
 * Reactive access to the admin-configured brand logo URL (localStorage).
 */
import { useEffect, useState } from 'react'
import { BRAND_LOGO_EVENT, getBrandLogoUrl } from '@/lib/brand'

export function useBrandLogo(): string {
  const [logoUrl, setLogoUrl] = useState<string>(() => getBrandLogoUrl())

  useEffect(() => {
    const sync = () => setLogoUrl(getBrandLogoUrl())
    window.addEventListener(BRAND_LOGO_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(BRAND_LOGO_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  return logoUrl
}

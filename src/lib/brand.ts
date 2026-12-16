/**
 * Lightweight brand settings stored in localStorage (logo mark override).
 */

const BRAND_LOGO_KEY = 'fl_brand_logo_url'
export const BRAND_LOGO_EVENT = 'fl-brand-logo'

export function getBrandLogoUrl(): string {
  try {
    return localStorage.getItem(BRAND_LOGO_KEY) || ''
  } catch {
    return ''
  }
}

export function setBrandLogoUrl(url: string): void {
  const trimmed = url.trim()
  try {
    if (trimmed) localStorage.setItem(BRAND_LOGO_KEY, trimmed)
    else localStorage.removeItem(BRAND_LOGO_KEY)
  } catch {
    /* ignore storage errors */
  }
  try {
    window.dispatchEvent(new Event(BRAND_LOGO_EVENT))
  } catch {
    /* ignore */
  }
}

export function isValidLogoUrl(value: string): boolean {
  const v = value.trim()
  if (!v) return true
  return /^https?:\/\//i.test(v) || /^data:image\//i.test(v) || v.startsWith('/')
}

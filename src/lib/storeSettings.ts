/**
 * Store delivery settings + contact details, persisted in Neon site_settings
 * via /api/products?resource=delivery|contact, with localStorage cache/fallback.
 */
import { getAuthToken } from '@/lib/api'
import {
  DEFAULT_DELIVERY_SETTINGS,
  normalizeDeliverySettings,
  type DeliverySettings
} from '@/lib/delivery'

export interface StoreContact {
  mobile: string
  email: string
}

export const DEFAULT_STORE_CONTACT: StoreContact = { mobile: '', email: '' }

const DELIVERY_STORAGE_KEY = 'fl_store_delivery'
const CONTACT_STORAGE_KEY = 'fl_store_contact'
export const DELIVERY_SETTINGS_EVENT = 'fl-delivery-settings-updated'
export const STORE_CONTACT_EVENT = 'fl-store-contact-updated'

function dispatch(name: string): void {
  try {
    window.dispatchEvent(new Event(name))
  } catch {
    /* ignore */
  }
}

function normalizeContact(raw: unknown): StoreContact {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const mobile = typeof rec.mobile === 'string' ? rec.mobile.trim().slice(0, 40) : ''
  const email = typeof rec.email === 'string' ? rec.email.trim().slice(0, 120) : ''
  return { mobile, email }
}

/* ---------------------------------------------------------- Delivery settings */

export function getCachedDeliverySettings(): DeliverySettings {
  try {
    const raw = localStorage.getItem(DELIVERY_STORAGE_KEY)
    if (raw) return normalizeDeliverySettings(JSON.parse(raw))
  } catch {
    /* ignore */
  }
  return DEFAULT_DELIVERY_SETTINGS
}

export function setCachedDeliverySettings(settings: DeliverySettings): void {
  try {
    localStorage.setItem(DELIVERY_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    /* ignore */
  }
  dispatch(DELIVERY_SETTINGS_EVENT)
}

export async function fetchStoreDelivery(): Promise<{
  settings: DeliverySettings
  storage: 'neon' | 'memory' | 'local'
}> {
  try {
    const res = await fetch('/api/products?resource=delivery')
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as { delivery?: unknown; storage?: 'neon' | 'memory' }
    const settings = normalizeDeliverySettings(data.delivery)
    setCachedDeliverySettings(settings)
    return { settings, storage: data.storage === 'neon' ? 'neon' : 'memory' }
  } catch {
    return { settings: getCachedDeliverySettings(), storage: 'local' }
  }
}

export async function saveStoreDelivery(settings: DeliverySettings): Promise<{
  settings: DeliverySettings
  storage: 'neon' | 'memory' | 'local'
}> {
  const normalized = normalizeDeliverySettings(settings)
  const token = getAuthToken()
  const res = await fetch('/api/products?resource=delivery', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(normalized)
  })
  if (res.status === 404) {
    setCachedDeliverySettings(normalized)
    return { settings: normalized, storage: 'local' }
  }
  const data = (await res.json().catch(() => ({}))) as {
    delivery?: unknown
    storage?: 'neon' | 'memory'
    error?: string
  }
  if (!res.ok) throw new Error(data.error || 'Could not save delivery charges')
  const saved = normalizeDeliverySettings(data.delivery ?? normalized)
  setCachedDeliverySettings(saved)
  return { settings: saved, storage: data.storage === 'neon' ? 'neon' : 'memory' }
}

/* --------------------------------------------------------------- Store contact */

export function getCachedStoreContact(): StoreContact {
  try {
    const raw = localStorage.getItem(CONTACT_STORAGE_KEY)
    if (raw) return normalizeContact(JSON.parse(raw))
  } catch {
    /* ignore */
  }
  return DEFAULT_STORE_CONTACT
}

export function setCachedStoreContact(contact: StoreContact): void {
  const normalized = normalizeContact(contact)
  try {
    localStorage.setItem(CONTACT_STORAGE_KEY, JSON.stringify(normalized))
  } catch {
    /* ignore */
  }
  dispatch(STORE_CONTACT_EVENT)
}

export async function fetchStoreContact(): Promise<{
  contact: StoreContact
  storage: 'neon' | 'memory' | 'local'
}> {
  try {
    const res = await fetch('/api/products?resource=contact')
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as { contact?: unknown; storage?: 'neon' | 'memory' }
    const contact = normalizeContact(data.contact)
    setCachedStoreContact(contact)
    return { contact, storage: data.storage === 'neon' ? 'neon' : 'memory' }
  } catch {
    return { contact: getCachedStoreContact(), storage: 'local' }
  }
}

export async function saveStoreContact(contact: StoreContact): Promise<{
  contact: StoreContact
  storage: 'neon' | 'memory' | 'local'
}> {
  const normalized = normalizeContact(contact)
  const token = getAuthToken()
  const res = await fetch('/api/products?resource=contact', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(normalized)
  })
  if (res.status === 404) {
    setCachedStoreContact(normalized)
    return { contact: normalized, storage: 'local' }
  }
  const data = (await res.json().catch(() => ({}))) as {
    contact?: unknown
    storage?: 'neon' | 'memory'
    error?: string
  }
  if (!res.ok) throw new Error(data.error || 'Could not save store contact details')
  const saved = normalizeContact(data.contact ?? normalized)
  setCachedStoreContact(saved)
  return { contact: saved, storage: data.storage === 'neon' ? 'neon' : 'memory' }
}

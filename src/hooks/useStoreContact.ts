/**
 * Reactive store contact details (mobile + email) configured in Admin → Settings.
 */
import { useEffect, useState } from 'react'
import {
  DEFAULT_STORE_CONTACT,
  STORE_CONTACT_EVENT,
  fetchStoreContact,
  getCachedStoreContact,
  type StoreContact
} from '@/lib/storeSettings'

export function useStoreContact(): { contact: StoreContact; loading: boolean } {
  const [contact, setContact] = useState<StoreContact>(() => getCachedStoreContact())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    fetchStoreContact()
      .then((res) => {
        if (active) setContact(res.contact ?? DEFAULT_STORE_CONTACT)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    const sync = () => setContact(getCachedStoreContact())
    window.addEventListener(STORE_CONTACT_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      active = false
      window.removeEventListener(STORE_CONTACT_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  return { contact, loading }
}

/**
 * Delivery settings + district selection + live delivery quote for the cart
 * and checkout. Delivery is recalculated from weight slabs, distance and the
 * admin-configured courier/surcharge.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  DEFAULT_DELIVERY_SETTINGS,
  DELIVERY_DISTRICT_EVENT,
  calculateDeliveryFee,
  getDeliveryDistrict,
  setDeliveryDistrict,
  type DeliveryQuote,
  type DeliverySettings
} from '@/lib/delivery'
import {
  DELIVERY_SETTINGS_EVENT,
  fetchStoreDelivery,
  getCachedDeliverySettings
} from '@/lib/storeSettings'

export function useDelivery(items: Array<{ qty: number }>): {
  settings: DeliverySettings
  district: string
  setDistrict: (name: string) => void
  quote: DeliveryQuote
  deliveryFee: number
  loading: boolean
} {
  const [settings, setSettings] = useState<DeliverySettings>(() => getCachedDeliverySettings())
  const [district, setDistrictState] = useState<string>(() => getDeliveryDistrict())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    fetchStoreDelivery()
      .then((res) => {
        if (active) setSettings(res.settings)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    const syncSettings = () => setSettings(getCachedDeliverySettings())
    const syncDistrict = () => setDistrictState(getDeliveryDistrict())
    window.addEventListener(DELIVERY_SETTINGS_EVENT, syncSettings)
    window.addEventListener(DELIVERY_DISTRICT_EVENT, syncDistrict)
    window.addEventListener('storage', syncSettings)
    window.addEventListener('storage', syncDistrict)
    return () => {
      active = false
      window.removeEventListener(DELIVERY_SETTINGS_EVENT, syncSettings)
      window.removeEventListener(DELIVERY_DISTRICT_EVENT, syncDistrict)
      window.removeEventListener('storage', syncSettings)
      window.removeEventListener('storage', syncDistrict)
    }
  }, [])

  const setDistrict = useCallback((name: string) => {
    setDeliveryDistrict(name)
    setDistrictState(getDeliveryDistrict())
  }, [])

  const quote = useMemo(
    () =>
      calculateDeliveryFee({
        items,
        district,
        settings: settings || DEFAULT_DELIVERY_SETTINGS
      }),
    [items, district, settings]
  )

  return { settings, district, setDistrict, quote, deliveryFee: quote.fee, loading }
}

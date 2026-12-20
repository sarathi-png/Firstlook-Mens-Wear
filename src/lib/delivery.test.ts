import { describe, expect, it } from 'vitest'
import {
  COURIERS,
  COURIER_OPTIONS,
  DEFAULT_DELIVERY_SETTINGS,
  DEFAULT_DELIVERY_DISTRICT,
  TN_DISTRICTS,
  billableWeightKg,
  calculateDeliveryFee,
  normalizeDeliverySettings,
  resolveDeliveryDistrict,
  resolveDistrictByPin,
  resolveDistrictName,
  slabPriceFor
} from './delivery'

describe('delivery tariff tables', () => {
  it('lists all 38 Tamil Nadu districts including Chennai', () => {
    expect(TN_DISTRICTS).toHaveLength(38)
    const names = TN_DISTRICTS.map((d) => d.name)
    expect(new Set(names).size).toBe(38)
    expect(names).toContain('Chennai')
    expect(names).toContain('Ariyalur')
    expect(names).toContain('Kanyakumari')
    expect(TN_DISTRICTS.every((d) => d.distanceKm >= 0)).toBe(true)
    expect(DEFAULT_DELIVERY_DISTRICT).toBe('Ariyalur')
  })

  it('exposes the researched courier partners with slabs and per-km rates', () => {
    expect(COURIER_OPTIONS.map((c) => c.name)).toEqual([
      'ST Courier',
      'Professional Courier',
      'DTDC Express',
      'Blue Dart',
      'India Post Speed Post'
    ])
    for (const courier of Object.values(COURIERS)) {
      expect(courier.slabs.length).toBeGreaterThan(0)
      expect(courier.addlPer500g).toBeGreaterThan(0)
      expect(courier.perKm).toBeGreaterThan(0)
    }
    expect(slabPriceFor(0.25, COURIERS.dtdc)).toBe(35)
    expect(slabPriceFor(0.5, COURIERS.dtdc)).toBe(35)
    expect(slabPriceFor(1, COURIERS.dtdc)).toBe(60)
    expect(slabPriceFor(0.5, COURIERS.indiapost)).toBe(28)
    expect(slabPriceFor(1, COURIERS.indiapost)).toBe(48)
    expect(slabPriceFor(1.5, COURIERS.indiapost)).toBe(68)
  })

  it('computes billable weight from garment quantity', () => {
    expect(billableWeightKg(0)).toBe(0.5)
    expect(billableWeightKg(1)).toBe(0.5)
    expect(billableWeightKg(2)).toBe(1)
    expect(billableWeightKg(5)).toBe(2.5)
  })
})

describe('district resolution', () => {
  it('resolves names, aliases, city names and pin prefixes', () => {
    expect(resolveDistrictName('chennai')?.name).toBe('Chennai')
    expect(resolveDistrictName('Madras')?.name).toBe('Chennai')
    expect(resolveDistrictName('Trichy')?.name).toBe('Tiruchirappalli')
    expect(resolveDistrictName('Tuticorin')?.name).toBe('Thoothukudi')
    expect(resolveDistrictByPin('600001')?.name).toBe('Chennai')
    expect(resolveDistrictByPin('621714')?.name).toBe('Ariyalur')
    expect(resolveDeliveryDistrict({ district: 'Chennai', pinCode: '621714' }).name).toBe('Chennai')
    expect(resolveDeliveryDistrict({ city: 'Madurai' }).name).toBe('Madurai')
    expect(resolveDeliveryDistrict({ city: 'Somewhere Else', pinCode: '600001' }).name).toBe('Chennai')
  })

  it('falls back to the farthest district for unknown locations', () => {
    expect(resolveDeliveryDistrict({ city: 'Unknown', pinCode: '999999' }).name).toBe('Kanyakumari')
  })
})

describe('delivery fee calculation', () => {
  it('adds slab price, distance charge and admin surcharge', () => {
    const quote = calculateDeliveryFee({
      items: [{ qty: 2 }],
      district: 'Chennai',
      settings: { courier: 'dtdc', extraCharge: 10 }
    })
    const courier = COURIERS.dtdc
    const chennai = TN_DISTRICTS.find((d) => d.name === 'Chennai')!
    const expectedDistance = Math.round(chennai.distanceKm * courier.perKm)
    const expectedSlab = slabPriceFor(1, courier)
    expect(quote.courierName).toBe('DTDC Express')
    expect(quote.weightKg).toBe(1)
    expect(quote.distanceKm).toBe(chennai.distanceKm)
    expect(quote.slabPrice).toBe(expectedSlab)
    expect(quote.distanceCharge).toBe(expectedDistance)
    expect(quote.extraCharge).toBe(10)
    expect(quote.fee).toBe(expectedSlab + expectedDistance + 10)
  })

  it('charges store-district orders only the slab plus surcharge', () => {
    const quote = calculateDeliveryFee({
      items: [{ qty: 1 }],
      district: 'Ariyalur',
      settings: { courier: 'st', extraCharge: 0 }
    })
    expect(quote.distanceKm).toBe(0)
    expect(quote.distanceCharge).toBe(0)
    expect(quote.fee).toBe(35)
  })

  it('scales with weight slabs and lets admin switch couriers', () => {
    const oneItem = calculateDeliveryFee({
      items: [{ qty: 1 }],
      district: 'Chennai',
      settings: { courier: 'bluedart', extraCharge: 0 }
    })
    const fourItems = calculateDeliveryFee({
      items: [{ qty: 4 }],
      district: 'Chennai',
      settings: { courier: 'bluedart', extraCharge: 0 }
    })
    expect(oneItem.fee).toBeGreaterThan(0)
    expect(fourItems.fee).toBeGreaterThan(oneItem.fee)
    expect(oneItem.courier).toBe('bluedart')
    expect(fourItems.weightKg).toBe(2)
  })

  it('normalises admin settings defensively', () => {
    expect(normalizeDeliverySettings(null)).toEqual(DEFAULT_DELIVERY_SETTINGS)
    expect(normalizeDeliverySettings({ courier: 'fedex', extraCharge: -50 })).toEqual({
      courier: DEFAULT_DELIVERY_SETTINGS.courier,
      extraCharge: 0
    })
    expect(normalizeDeliverySettings({ courier: 'indiapost', extraCharge: 999999 })).toEqual({
      courier: 'indiapost',
      extraCharge: 10000
    })
    expect(normalizeDeliverySettings({ courier: 'st', extraCharge: 25.6 })).toEqual({
      courier: 'st',
      extraCharge: 26
    })
  })
})

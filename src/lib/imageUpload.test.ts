/**
 * Unit tests — auto colour detection helpers (image upload → product colour).
 */
import { describe, it, expect } from 'vitest'
import { colorNameFromRgb } from '@/lib/imageUpload'

describe('colorNameFromRgb', () => {
  it('names neutral tones', () => {
    expect(colorNameFromRgb(10, 10, 10)).toBe('Black')
    expect(colorNameFromRgb(250, 250, 250)).toBe('White')
    expect(colorNameFromRgb(70, 70, 72)).toBe('Charcoal')
    expect(colorNameFromRgb(150, 150, 150)).toBe('Grey')
  })

  it('does not mislabel dark saturated blues as black', () => {
    expect(colorNameFromRgb(10, 22, 48)).toBe('Ink Blue')
    expect(colorNameFromRgb(18, 38, 78)).not.toBe('Black')
    expect(colorNameFromRgb(5, 5, 5)).toBe('Black')
  })

  it('names chromatic garment colours', () => {
    expect(colorNameFromRgb(20, 35, 90)).toBe('Navy')
    expect(colorNameFromRgb(40, 110, 200)).toBe('Blue')
    expect(colorNameFromRgb(30, 90, 50)).toBe('Green')
    expect(colorNameFromRgb(90, 85, 40)).toBe('Olive')
    expect(colorNameFromRgb(120, 70, 35)).toBe('Brown')
    expect(colorNameFromRgb(130, 20, 25)).toBe('Maroon')
    expect(colorNameFromRgb(220, 30, 30)).toBe('Red')
  })

  it('classifies light warm tones as beige/cream', () => {
    expect(colorNameFromRgb(225, 210, 180)).toBe('Beige')
    expect(colorNameFromRgb(250, 245, 230)).toBe('Cream')
  })
})

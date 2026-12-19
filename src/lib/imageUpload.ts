/**
 * Browser-side product image helper: reads an uploaded image, downscales it,
 * and returns a compact data URL that can be stored on the product record.
 */

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const MAX_DIMENSION = 1200
const JPEG_QUALITY = 0.82
const MAX_STORED_IMAGE_CHARS = 3_500_000

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read that image file'))
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Could not read that image file'))
    }
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('That file is not a valid image'))
    img.src = src
  })
}

export async function fileToOptimizedImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG or WebP)')
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image is too large. Please use a file under 8 MB.')
  }

  const original = await readFileAsDataUrl(file)
  let img: HTMLImageElement
  try {
    img = await loadImage(original)
  } catch {
    throw new Error('That file is not a valid image')
  }

  if (!img.width || !img.height) return original

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * scale))
  const height = Math.max(1, Math.round(img.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return original

  // Fill first so transparent PNGs don't turn black.
  ctx.fillStyle = '#0F0F0F'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0, width, height)

  const compressed = canvas.toDataURL('image/jpeg', JPEG_QUALITY)
  if (compressed.length > MAX_STORED_IMAGE_CHARS) {
    throw new Error('Image is too large after processing. Please choose a smaller image.')
  }
  return compressed
}

/* ---------------------------------------------------------------- Auto colour picker */

export interface DetectedColor {
  hex: string
  name: string
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
  else if (max === gn) h = ((bn - rn) / d + 2) / 6
  else h = ((rn - gn) / d + 4) / 6
  return [h * 360, s, l]
}

/** Maps an RGB sample to a human-friendly garment colour name. */
export function colorNameFromRgb(r: number, g: number, b: number): string {
  const [h, s, l] = rgbToHsl(r, g, b)
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const chroma = max - min
  // Only true neutrals (no meaningful hue/chroma) should read as black.
  // Dark saturated colours like ink blue / navy / bottle green are NOT black.
  if (l < 0.06 || (l < 0.13 && chroma < 0.035)) return 'Black'
  if (l > 0.93 && s < 0.12) return 'White'
  if (s < 0.1) {
    if (l < 0.3) return 'Charcoal'
    if (l < 0.45) return 'Dark Grey'
    if (l < 0.7) return 'Grey'
    return 'Light Grey'
  }
  if (h >= 30 && h < 75 && l > 0.9 && s < 0.75) return 'Cream'
  if (s < 0.2 && l > 0.78) return 'Cream'
  if (h < 15 || h >= 345) {
    if (l > 0.72) return 'Pink'
    if (l < 0.32) return 'Maroon'
    if (s < 0.45 && l < 0.6) return 'Brown'
    return 'Red'
  }
  if (h < 40) {
    if (l > 0.76) return 'Beige'
    if (l < 0.34) return 'Brown'
    if (s < 0.42) return l > 0.55 ? 'Tan' : 'Khaki'
    return 'Tan'
  }
  if (h < 75) {
    if (l > 0.74) return s >= 0.28 ? 'Beige' : 'Cream'
    if (h < 60 && (l < 0.34 || s < 0.42)) return 'Olive'
    if (s < 0.35) return 'Khaki'
    return 'Mustard'
  }
  if (h < 160) {
    if (h < 95 && (l < 0.35 || s < 0.42)) return 'Olive'
    if (h >= 152) return 'Teal'
    return 'Green'
  }
  if (h < 200) return l < 0.38 ? 'Teal' : 'Teal Blue'
  if (h < 255) {
    // Deep saturated blues (ink blue, navy, midnight blue)
    if (l < 0.17 && s >= 0.35) return 'Ink Blue'
    if (l < 0.3) return 'Navy'
    if (l > 0.72) return 'Sky Blue'
    if (s < 0.35 && l < 0.5) return 'Slate Blue'
    return 'Blue'
  }
  if (h < 290) return l < 0.3 ? 'Indigo' : 'Purple'
  return l < 0.35 ? 'Maroon' : 'Pink'
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
  return `#${h(r)}${h(g)}${h(b)}`
}

/**
 * Samples the subject of an image (ignores plain white / near-black studio
 * backgrounds and transparent pixels) and returns its dominant colour.
 */
export async function detectImageColor(src: string): Promise<DetectedColor> {
  const img = await loadImage(src)
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Colour detection is not supported in this browser')
  ctx.drawImage(img, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)

  type Bucket = { count: number; r: number; g: number; b: number; weight: number }
  const buckets = new Map<number, Bucket>()
  const margin = 4 // ignore the outer border where studio backdrops usually sit
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const a = data[i + 3]
      if (a < 128) continue
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const [, s, l] = rgbToHsl(r, g, b)
      // Skip studio backdrops: plain white, off-white and very pale grey.
      if (l > 0.88 && s < 0.16) continue
      if (l < 0.05) continue
      // Faint low-saturation shadows at the image edges are backdrop noise.
      const border = x < margin || y < margin || x >= size - margin || y >= size - margin
      if (border && l < 0.2 && s < 0.2) continue
      // Slight centre bias: product shots are centred, background is not.
      const dx = (x - size / 2) / (size / 2)
      const dy = (y - size / 2) / (size / 2)
      const centre = Math.max(0.35, 1 - 0.35 * Math.sqrt(dx * dx + dy * dy))
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
      const cur = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0, weight: 0 }
      // Saturated pixels carry the garment hue; dark low-chroma pixels are shadows.
      const weight = (0.6 + s * 2.2 + (1 - l) * 0.25) * centre
      cur.count += 1
      cur.weight += weight
      cur.r += r * weight
      cur.g += g * weight
      cur.b += b * weight
      buckets.set(key, cur)
    }
  }

  let best: Bucket | null = null
  for (const bucket of buckets.values()) {
    if (!best || bucket.weight > best.weight) best = bucket
  }
  if (!best) {
    // Image is uniformly black or white — average everything
    let r = 0
    let g = 0
    let b = 0
    let n = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue
      r += data[i]
      g += data[i + 1]
      b += data[i + 2]
      n += 1
    }
    if (!n) return { hex: '#000000', name: 'Black' }
    r /= n
    g /= n
    b /= n
    return { hex: rgbToHex(r, g, b), name: colorNameFromRgb(r, g, b) }
  }
  const r = best.r / best.weight
  const g = best.g / best.weight
  const b = best.b / best.weight
  return { hex: rgbToHex(r, g, b), name: colorNameFromRgb(r, g, b) }
}

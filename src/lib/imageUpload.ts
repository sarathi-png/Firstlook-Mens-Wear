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

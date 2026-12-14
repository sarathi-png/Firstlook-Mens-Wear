/**
 * Product3DViewer — Option B: pre-rendered 3D product imagery.
 *
 * Consumes images produced by the Blender rendering pipeline (see blender/):
 *   - products/{id}/hero.png        — hero / cover render
 *   - products/{id}/turntable/%03d.png — 36 frames for a 360° turntable
 *   - products/{id}/model.glb       — optional real-time 3D model (future)
 *
 * Behavior:
 *   - Shows the hero render by default.
 *   - Drag left/right to scrub through the turntable (360° rotate feel).
 *   - Zoom buttons to zoom in/out.
 *   - Falls back gracefully to the regular product image when no renders exist.
 */
import { useState, useRef, useEffect, useCallback } from 'react'
import { RotateCcw, Plus, Minus, Maximize2, Image as ImageIcon } from 'lucide-react'

interface Product3DViewerProps {
  product: {
    id: string
    name: string
    image: string
    images?: string[]
    model3dUrl?: string
    imageUrl?: string
  }
  baseUrl?: string // CDN / storage base URL for rendered assets
}

export function Product3DViewer({ product, baseUrl }: Product3DViewerProps) {
  const [frame, setFrame] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [isDragging, setIsDragging] = useState(false)
  const [autoRotate, setAutoRotate] = useState(false)
  const [hasTurntable, setHasTurntable] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)
  const startX = useRef(0)
  const startFrame = useRef(0)
  const rafRef = useRef(0)

  const TOTAL_FRAMES = 36

  const heroImage = product.imageUrl || product.image
  const turntableBase = `${baseUrl || ''}/products/${product.id}/turntable`
  const heroUrl = `${baseUrl || ''}/products/${idOrSlug(product)}/hero.png`

  // Probe whether turntable frames exist (cheap HEAD on first frame).
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`${turntableBase}/000.png`, { method: 'HEAD' })
        if (!cancelled) setHasTurntable(res.ok)
      } catch {
        if (!cancelled) setHasTurntable(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [turntableBase])

  const currentImage = hasTurntable ? `${turntableBase}/${String(frame).padStart(3, '0')}.png` : heroImage

  useEffect(() => {
    const img = new Image()
    img.src = currentImage
    img.onload = () => setIsLoaded(true)
    img.onerror = () => setIsLoaded(false)
  }, [currentImage])

  useEffect(() => {
    if (!autoRotate || isDragging) return
    rafRef.current = window.requestAnimationFrame(() => {
      setFrame((f) => (f + 1) % TOTAL_FRAMES)
    })
    return () => window.cancelAnimationFrame(rafRef.current)
  }, [autoRotate, isDragging])

  const onDown = useCallback(
    (e: React.PointerEvent) => {
      setIsDragging(true)
      setAutoRotate(false)
      startX.current = e.clientX
      startFrame.current = frame
      ;(e.target as Element).setPointerCapture(e.pointerId)
    },
    [frame]
  )

  const onMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDragging) return
      const dx = e.clientX - startX.current
      const step = Math.round((dx * TOTAL_FRAMES) / 200) // sensitivity
      const nextFrame = ((startFrame.current + step) % TOTAL_FRAMES + TOTAL_FRAMES) % TOTAL_FRAMES
      setFrame(nextFrame)
    },
    [isDragging]
  )

  const onUp = useCallback(() => setIsDragging(false), [])

  const prev = () => setFrame((f) => (f - 1 + TOTAL_FRAMES) % TOTAL_FRAMES)
  const next = () => setFrame((f) => (f + 1) % TOTAL_FRAMES)

  const angleLabel =
    frame < 45 || frame > 315
      ? 'Front · 0°'
      : frame < 135
      ? 'Side · 90°'
      : frame < 225
      ? 'Back · 180°'
      : 'Side · 270°'

  return (
    <div className="bg-[#0F0F0F] border border-[#1C1C1C] overflow-hidden flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#1C1C1C] bg-[#141414]/50">
        <div className="flex items-center gap-2 text-[11px] tracking-[0.12em]">
          <span className="bg-[#C6A66B] text-black px-2 py-1 font-bold">
            {hasTurntable ? '360° RENDER' : 'STUDIO RENDER'}
          </span>
          <span className="text-[#A1A1A1] hidden sm:inline">
            {hasTurntable ? 'Drag to rotate · Blender render' : 'Blender-rendered hero'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setAutoRotate((a) => !a)}
            className={`w-8 h-8 border flex items-center justify-center ${autoRotate ? 'bg-[#C6A66B] text-black border-[#C6A66B]' : 'bg-[#1C1C1C] border-[#292929] text-[#A1A1A1]'}`}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(2, z + 0.15))}
            className="w-8 h-8 bg-[#1C1C1C] border border-[#292929] flex items-center justify-center text-[#A1A1A1]"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))}
            className="w-8 h-8 bg-[#1C1C1C] border border-[#292929] flex items-center justify-center text-[#A1A1A1]"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button className="w-8 h-8 bg-[#1C1C1C] border border-[#292929] flex items-center justify-center text-[#A1A1A1]">
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Viewport */}
      <div
        className="relative flex-1 bg-[#080808] flex items-center justify-center overflow-hidden"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={onUp}
        style={{ transform: `scale(${zoom})` }}
      >
        {!hasTurntable && (
          <div className="absolute inset-0 flex items-center justify-center">
            <ImageIcon className="w-12 h-12 text-[#292929]" />
            <span className="absolute bottom-2 text-[10px] text-[#292929]">No render available</span>
          </div>
        )}
        <img
          src={currentImage}
          alt={`${product.name} — ${angleLabel}`}
          className="max-w-full max-h-[80vh] object-contain"
          loading="lazy"
        />
        {hasTurntable && (
          <div className="absolute bottom-4 right-4 bg-black/60 backdrop-blur text-white text-[10px] tracking-[0.08em] px-2.5 py-1 rounded font-medium">
            {angleLabel}
          </div>
        )}
        {!isLoaded && hasTurntable && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-[#A1A1A1] text-xs">
            Loading render…
          </div>
        )}
      </div>

      {/* Navigation */}
      {hasTurntable && (
        <div className="flex justify-between items-center px-4 py-3 border-t border-[#1C1C1C] bg-[#141414]/50">
          <button onClick={prev} className="w-8 h-8 bg-[#1C1C1C] border border-[#292929] flex items-center justify-center text-[#A1A1A1] hover:text-white">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          </button>
          <span className="text-[10px] text-[#A1A1A1] tracking-wider">{frame + 1} / {TOTAL_FRAMES}</span>
          <button onClick={next} className="w-8 h-8 bg-[#1C1C1C] border border-[#292929] flex items-center justify-center text-[#A1A1A1] hover:text-white">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      )}
    </div>
  )
}

function idOrSlug(p: { id: string; name: string }) {
  return p.id
}

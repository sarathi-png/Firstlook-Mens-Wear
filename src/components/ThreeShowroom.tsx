/**
 * ShowroomStage — interactive mannequin layer for the landing page.
 *
 * Implements the attached Stitch design's reference-layer behaviour in React:
 * a photorealistic studio render with pointer-reactive gold lighting,
 * drag-to-rotate perspective transforms, wheel zoom, gold dust particles and
 * a gentle idle sway. If a real `/models/firstlook-hero.glb` is added later,
 * it can be layered above this stage without changing the page layout.
 */
import { useEffect, useRef, useState, type PointerEvent, type KeyboardEvent } from 'react'

const GOLD_DUST = [
  { left: '58%', top: '18%', size: 3, delay: '0s' },
  { left: '66%', top: '31%', size: 2, delay: '0.7s' },
  { left: '74%', top: '22%', size: 4, delay: '1.2s' },
  { left: '82%', top: '38%', size: 2, delay: '0.4s' },
  { left: '88%', top: '16%', size: 3, delay: '1.6s' },
  { left: '61%', top: '52%', size: 2, delay: '0.9s' },
  { left: '70%', top: '64%', size: 3, delay: '1.9s' },
  { left: '80%', top: '58%', size: 2, delay: '0.2s' },
  { left: '90%', top: '49%', size: 4, delay: '1.4s' },
  { left: '55%', top: '74%', size: 2, delay: '2.1s' },
  { left: '76%', top: '78%', size: 3, delay: '0.5s' },
  { left: '86%', top: '71%', size: 2, delay: '1.1s' },
] as const

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function ShowroomStage() {
  const rootRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)
  const rotationRef = useRef({ x: 0, y: 0, zoom: 1 })
  const dragRef = useRef<{ pointerId: number | null; lastX: number; lastY: number }>({
    pointerId: null,
    lastX: 0,
    lastY: 0,
  })
  const autoRotateRef = useRef(true)
  const idleTimerRef = useRef<number | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const applyTransform = () => {
    const image = imageRef.current
    if (!image) return
    const { x, y, zoom } = rotationRef.current
    image.style.transform = `perspective(1200px) rotateY(${(y * 14).toFixed(2)}deg) rotateX(${(-x * 8).toFixed(2)}deg) scale(${zoom.toFixed(3)})`
  }

  /* Pointer-reactive lighting, drag rotation and idle sway */
  useEffect(() => {
    const root = rootRef.current
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) autoRotateRef.current = false

    let frame = 0
    const sway = (time: number) => {
      if (autoRotateRef.current && dragRef.current.pointerId === null) {
        const targetY = Math.sin(time * 0.00035) * 0.08
        rotationRef.current.y += (targetY - rotationRef.current.y) * 0.03
        rotationRef.current.x += (0 - rotationRef.current.x) * 0.03
        applyTransform()
      }
      frame = requestAnimationFrame(sway)
    }
    frame = requestAnimationFrame(sway)

    const onPointerMove = (event: globalThis.PointerEvent) => {
      const glow = glowRef.current
      if (glow) {
        glow.style.setProperty('--mx', `${((event.clientX / window.innerWidth) * 100).toFixed(1)}%`)
        glow.style.setProperty('--my', `${((event.clientY / window.innerHeight) * 100).toFixed(1)}%`)
      }

      const drag = dragRef.current
      if (drag.pointerId !== event.pointerId) return
      const dx = event.clientX - drag.lastX
      const dy = event.clientY - drag.lastY
      drag.lastX = event.clientX
      drag.lastY = event.clientY
      rotationRef.current.y = clamp(rotationRef.current.y + dx * 0.004, -0.8, 0.8)
      rotationRef.current.x = clamp(rotationRef.current.x + dy * 0.003, -0.35, 0.35)
      applyTransform()
    }

    const endDrag = (event: globalThis.PointerEvent) => {
      if (dragRef.current.pointerId !== event.pointerId) return
      dragRef.current.pointerId = null
      setIsDragging(false)
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current)
      idleTimerRef.current = window.setTimeout(() => {
        autoRotateRef.current = !reducedMotion
      }, 1400)
    }

    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) < 2) return
      rotationRef.current.zoom = clamp(rotationRef.current.zoom - event.deltaY * 0.0005, 0.95, 1.18)
      applyTransform()
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)
    root?.addEventListener('wheel', onWheel, { passive: true })

    return () => {
      cancelAnimationFrame(frame)
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
      root?.removeEventListener('wheel', onWheel)
    }
  }, [])

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    dragRef.current = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY }
    autoRotateRef.current = false
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current)
    setIsDragging(true)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      /* Synthetic/already-released pointers: window listeners still track the drag. */
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = 0.08
    if (event.key === 'ArrowLeft') rotationRef.current.y = clamp(rotationRef.current.y - step, -0.8, 0.8)
    else if (event.key === 'ArrowRight') rotationRef.current.y = clamp(rotationRef.current.y + step, -0.8, 0.8)
    else if (event.key === 'ArrowUp') rotationRef.current.x = clamp(rotationRef.current.x - step, -0.35, 0.35)
    else if (event.key === 'ArrowDown') rotationRef.current.x = clamp(rotationRef.current.x + step, -0.35, 0.35)
    else if (event.key === '+' || event.key === '=') rotationRef.current.zoom = clamp(rotationRef.current.zoom + 0.04, 0.95, 1.18)
    else if (event.key === '-') rotationRef.current.zoom = clamp(rotationRef.current.zoom - 0.04, 0.95, 1.18)
    else return
    event.preventDefault()
    autoRotateRef.current = false
    applyTransform()
  }

  return (
    <div ref={rootRef} className="absolute inset-0 overflow-hidden bg-[#080808]" aria-hidden={false}>
      {/* Photorealistic mannequin studio layer */}
      <div className="animate-model-enter absolute inset-0 select-none">
        <img
          ref={imageRef}
          src="/images/firstlook-mannequin.png"
          alt="First Look mannequin wearing a black overshirt, charcoal knit and tailored trousers in a dark studio with warm gold rim light"
          className="showroom-image h-full w-full object-cover object-[78%_center] md:object-[88%_center] lg:object-right"
          draggable={false}
        />
        {/* Fine gold dust in the studio air */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {GOLD_DUST.map((particle, index) => (
            <span
              key={index}
              className="showroom-particle"
              style={{
                left: particle.left,
                top: particle.top,
                width: particle.size,
                height: particle.size,
                animationDelay: particle.delay,
              }}
            />
          ))}
        </div>
      </div>

      {/* Drag / keyboard interaction surface */}
      <div
        role="application"
        tabIndex={0}
        aria-label="Interactive 3D mannequin. Drag, or use the arrow keys to rotate. Use plus and minus to zoom."
        onPointerDown={handlePointerDown}
        onKeyDown={handleKeyDown}
        className={`absolute inset-0 z-10 touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C6A66B]/70 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      />

      {/* Pointer-reactive gold rim glow and cinematic vignette */}
      <div ref={glowRef} className="pointer-rim-glow pointer-events-none absolute inset-0 z-20" aria-hidden="true" />
      <div className="showroom-vignette pointer-events-none absolute inset-0 z-20" aria-hidden="true" />
    </div>
  )
}

/**
 * SeaWavesEffect — subtle mouse-following ripple overlay for the landing page.
 *
 * Draws gentle expanding wave rings where the pointer moves, overlaid on the
 * showroom stage. Disabled under prefers-reduced-motion. Pure canvas, zero
 * dependencies, zero cost.
 */
import { useEffect, useRef, useState } from 'react'

export function SeaWavesEffect() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [pointer, setPointer] = useState({ x: -1000, y: -1000 })
  const wavesRef = useRef<Array<{ x: number; y: number; t: number }>>([])

  useEffect(() => {
    const canvasEl = canvasRef.current
    if (!canvasEl) return
    const ctx = canvasEl.getContext('2d')
    if (!ctx) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = 0
    let height = 0
    let raf = 0

    function resize() {
      const rect = canvasEl!.parentElement?.getBoundingClientRect() ?? { width: 0, height: 0 }
      width = rect.width
      height = rect.height
      canvasEl!.width = width
      canvasEl!.height = height
    }
    window.addEventListener('resize', resize)
    resize()

    const onMove = (event: MouseEvent) => {
      if (reducedMotion) return
      setPointer({ x: event.clientX, y: event.clientY })
    }
    window.addEventListener('mousemove', onMove)

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      const now = Date.now()

      // Add a new wave at the pointer on each frame while it moves
      if (pointer.x > 0 && pointer.y > 0) {
        wavesRef.current.push({ x: pointer.x, y: pointer.y, t: now })
      }

      // Prune old waves (> 1.2s)
      wavesRef.current = wavesRef.current.filter((w) => now - w.t < 1200)

      for (const wave of wavesRef.current) {
        const age = now - wave.t
        const life = 1 - age / 1200
        if (life <= 0) continue

        const radius = (age / 1200) * 140
        const alpha = life * 0.14
        const lineWidth = 2 * life

        ctx.beginPath()
        ctx.arc(wave.x, wave.y, radius, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(198, 166, 107, ${alpha})`
        ctx.lineWidth = lineWidth
        ctx.stroke()
      }

      raf = requestAnimationFrame(draw)
    }
    draw()

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMove)
    }
  }, [pointer.x, pointer.y])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
      aria-hidden="true"
    />
  )
}

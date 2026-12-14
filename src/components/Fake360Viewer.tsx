/**
 * Fake360Viewer — zero-cost 3D-feel using a single product image.
 *
 * Applies CSS 3D perspective and rotates the image on pointer move so it
 * feels like a 3D object tilting under the cursor. No Blender, no GPU, no
 * extra image frames required. Works with your existing Unsplash/CDN images.
 */
import { useState, useRef, useCallback } from 'react'

interface Fake360ViewerProps {
  src: string
  alt: string
}

export function Fake360Viewer({ src, alt }: Fake360ViewerProps) {
  const [rotateY, setRotateY] = useState(0)
  const [rotateX, setRotateX] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)

  const onMove = useCallback(
    (e: React.PointerEvent) => {
      const rect = containerRef.current!.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      const pctX = (x / rect.width) * 2 - 1 // -1 to 1
      const pctY = (y / rect.height) * 2 - 1 // -1 to 1
      setRotateY(pctX * 20) // max 20° yaw
      setRotateX(pctY * -10) // max 10° pitch
    },
    []
  )

  const onLeave = useCallback(() => {
    setRotateY(0)
    setRotateX(0)
  }, [])

  return (
    <div
      ref={containerRef}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className="w-full aspect-video bg-[#0F0F0F] border border-[#1C1C1C] overflow-hidden rounded-lg perspective-1000"
    >
      <div
        className="transition-transform duration-75 ease-out will-change-transform"
        style={{
          transform: `rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(1.02)`,
        }}
      >
        <img
          src={src}
          alt={alt}
          className="w-full h-full object-cover"
          draggable={false}
        />
      </div>
      <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur text-white text-[10px] tracking-[0.08em] px-2.5 py-1 rounded font-medium">
        3D VIEW · DRAG TO TILT
      </div>
    </div>
  )
}

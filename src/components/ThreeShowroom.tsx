/**
 * ShowroomStage — garment-focused WebGL 3D showroom (zero-cost).
 *
 * Renders a structured menswear overshirt hanging on a minimal hanger —
 * procedural Three.js geometry, no Blender, no GLB download, no GPU render
 * farm, no paid service, no "barbie doll" mannequin. The garment auto-rotates
 * slowly, supports drag-to-rotate and wheel-zoom via OrbitControls, and is lit
 * with a warm gold rim light matching the brand (#C6A66B) so the fabric reads
 * clearly against the dark studio.
 *
 * Under prefers-reduced-motion the auto-rotation is disabled and the garment
 * sits at a static three-quarter pose.
 */
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const GOLD = 0xc6a66b
const STUDIO_BG = 0x080808
const FLOOR_DARK = 0x111111
const CHARCOAL = 0x1a1a1a
const STONE = 0x2a2a2a

export function ShowroomStage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    /* ---------- Scene ---------- */
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(STUDIO_BG)
    scene.fog = new THREE.FogExp2(STUDIO_BG, 0.06)

    /* ---------- Camera ---------- */
    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / Math.max(container.clientHeight, 1), 0.1, 100)
    camera.position.set(0, 0.6, 3.4)

    /* ---------- Renderer ---------- */
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    renderer.setSize(container.clientWidth, Math.max(container.clientHeight, 1))
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const dom = renderer.domElement
    dom.style.position = 'absolute'
    dom.style.top = '0'
    dom.style.left = '0'
    dom.style.width = '100%'
    dom.style.height = '100%'
    dom.style.display = 'block'
    dom.style.pointerEvents = 'auto'
    container.appendChild(dom)

    /* ---------- Lights ---------- */
    const ambient = new THREE.AmbientLight(0xffffff, 0.5)
    scene.add(ambient)

    /* Front key light — models the garment fabric so it reads clearly */
    const key = new THREE.DirectionalLight(0xffffff, 1.0)
    key.position.set(1.0, 2.2, 3.0)
    key.lookAt(0, 0.6, 0)
    key.castShadow = true
    key.shadow.camera.left = -2.5
    key.shadow.camera.right = 2.5
    key.shadow.camera.top = 2.5
    key.shadow.camera.bottom = -2.5
    scene.add(key)

    /* Warm gold rim light — brand accent, separates fabric from background */
    const rim = new THREE.SpotLight(GOLD, 5, 16, 0.55, 0.3, 1)
    rim.position.set(3.2, 2.4, -1.6)
    rim.lookAt(0, 0.6, 0)
    rim.castShadow = true
    scene.add(rim)

    const rimBack = new THREE.PointLight(GOLD, 1.8, 11)
    rimBack.position.set(-3, 1, 3.2)
    scene.add(rimBack)

    /* ---------- Ground ---------- */
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.6, 0.04, 40),
      new THREE.MeshStandardMaterial({ color: FLOOR_DARK, roughness: 0.85, metalness: 0.15 })
    )
    ground.rotation.x = Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)

    const grid = new THREE.GridHelper(5.2, 26, 0x24242a, 0x0f0f11)
    grid.position.y = 0.021
    scene.add(grid)

    /* ---------- Garment (procedural overshirt on hanger) ---------- */
    const garment = new THREE.Group()

    const matFabric = new THREE.MeshStandardMaterial({ color: CHARCOAL, roughness: 0.72, metalness: 0.22 })   // overshirt body
    const matCollar = new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.68, metalness: 0.2 })       // collar / inner
    const matTrim = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.7 })          // buttons / hanger
    const matHanger = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.5, metalness: 0.4 })     // hanger rod

    /* Hanger — thin horizontal rod with a small hook */
    const hangerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.7, 16), matHanger)
    hangerRod.position.y = 1.78
    hangerRod.castShadow = true
    hangerRod.receiveShadow = true
    garment.add(hangerRod)

    const hangerHook = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.018, 8, 16, Math.PI), matTrim)
    hangerHook.position.set(0, 1.86, 0)
    hangerHook.rotation.x = Math.PI / 2
    hangerHook.castShadow = true
    garment.add(hangerHook)

    /* Shirt body — main torso panel */
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 1.0, 24), matFabric)
    body.position.y = 0.9
    body.castShadow = true
    body.receiveShadow = true
    garment.add(body)

    /* Shirt bottom hem — slight flare */
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.06, 24), matFabric)
    hem.position.y = 0.38
    hem.castShadow = true
    hem.receiveShadow = true
    garment.add(hem)

    /* Collar stand / band */
    const collarBand = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.16, 24), matCollar)
    collarBand.position.y = 1.58
    collarBand.castShadow = true
    garment.add(collarBand)

    /* Collar points (lapels) — two flared shapes at the neck */
    const collarL = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.28, 24), matCollar)
    collarL.position.set(-0.16, 1.66, 0.06)
    collarL.rotation.x = -Math.PI / 4
    collarL.rotation.z = 0.2
    collarL.castShadow = true
    garment.add(collarL)

    const collarR = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.28, 24), matCollar)
    collarR.position.set(0.16, 1.66, 0.06)
    collarR.rotation.x = -Math.PI / 4
    collarR.rotation.z = -0.2
    collarR.castShadow = true
    garment.add(collarR)

    /* Front placket / button band */
    const placket = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.86, 12), matTrim)
    placket.position.set(0, 0.9, 0.36)
    placket.castShadow = true
    garment.add(placket)

    /* Buttons down the front */
    const buttonYs = [1.42, 1.22, 1.02, 0.82, 0.62, 0.44]
    buttonYs.forEach((by) => {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12), matTrim)
      btn.position.set(0, by, 0.38)
      btn.castShadow = true
      garment.add(btn)
    })

    /* Sleeves — structured, slightly tapered */
    const sleeveL = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.5, 18), matFabric)
    sleeveL.position.set(-0.34, 1.36, 0.02)
    sleeveL.rotation.z = 0.42
    sleeveL.rotation.x = 0.1
    sleeveL.castShadow = true
    sleeveL.receiveShadow = true
    garment.add(sleeveL)

    const sleeveR = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.5, 18), matFabric)
    sleeveR.position.set(0.34, 1.36, 0.02)
    sleeveR.rotation.z = -0.42
    sleeveR.rotation.x = 0.1
    sleeveR.castShadow = true
    sleeveR.receiveShadow = true
    garment.add(sleeveR)

    /* Cuffs */
    const cuffL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.07, 16), matTrim)
    cuffL.position.set(-0.6, 1.18, 0.08)
    cuffL.rotation.z = 0.42
    cuffL.rotation.x = 0.1
    cuffL.castShadow = true
    garment.add(cuffL)

    const cuffR = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.07, 16), matTrim)
    cuffR.position.set(0.6, 1.18, 0.08)
    cuffR.rotation.z = -0.42
    cuffR.rotation.x = 0.1
    cuffR.castShadow = true
    garment.add(cuffR)

    /* Pocket on left chest */
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.02), matFabric)
    pocket.position.set(-0.18, 1.24, 0.37)
    pocket.castShadow = true
    garment.add(pocket)

    scene.add(garment)

    /* ---------- Controls ---------- */
    const controls = new OrbitControls(camera, dom)
    controls.enableDamping = true
    controls.dampingFactor = 0.05
    controls.rotateSpeed = 0.7
    controls.zoomSpeed = 0.9
    controls.minDistance = 1.8
    controls.maxDistance = 6.5
    controls.minPolarAngle = Math.PI / 3        // ~60° — can't pitch below equator
    controls.maxPolarAngle = Math.PI * 0.86     // ~155° — can't pitch under floor
    controls.enablePan = false
    controls.autoRotate = !reducedMotion
    controls.autoRotateSpeed = 1.0

    let idleTimer: ReturnType<typeof setTimeout> | null = null
    const resumeAutoRotate = () => {
      if (idleTimer) clearTimeout(idleTimer)
      idleTimer = setTimeout(() => {
        controls.autoRotate = !reducedMotion
      }, 1500)
    }
    controls.addEventListener('start', () => { controls.autoRotate = false; if (idleTimer) clearTimeout(idleTimer) })
    controls.addEventListener('end', resumeAutoRotate)

    /* ---------- Resize ---------- */
    const onResize = () => {
      const w = container.clientWidth || 1
      const h = container.clientHeight || 1
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', onResize)

    /* ---------- Render loop ---------- */
    let rafId = 0
    const animate = () => {
      rafId = requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()
    setReady(true)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
      controls.dispose()
      renderer.dispose()
      container.removeChild(dom)
    }
  }, [])

  if (!ready) {
    return (
      <div ref={containerRef} className="absolute inset-0 bg-[#080808]" />
    )
  }

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full bg-[#080808] overflow-hidden"
      aria-label="Interactive 3D menswear showroom. Drag to rotate, scroll to zoom."
      role="application"
      tabIndex={-1}
    />
  )
}

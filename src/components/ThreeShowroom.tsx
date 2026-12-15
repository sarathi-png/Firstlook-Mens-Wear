/**
 * ShowroomStage — real WebGL 3D mannequin showroom (zero-cost).
 *
 * Renders a stylized dressed mannequin with procedural Three.js geometry — no
 * Blender, no GLB download, no GPU render farm, no paid service. The figure
 * auto-rotates slowly, supports drag-to-rotate and wheel-zoom via OrbitControls,
 * and is lit with a warm gold rim light matching the brand (#C6A66B).
 *
 * Under prefers-reduced-motion the auto-rotation is disabled and the figure sits
 * at a static three-quarter pose.
 */
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const GOLD = 0xc6a66b
const STUDIO_BG = 0x080808
const FLOOR_DARK = 0x111111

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
    scene.fog = new THREE.FogExp2(STUDIO_BG, 0.05)

    /* ---------- Camera ---------- */
    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / Math.max(container.clientHeight, 1), 0.1, 100)
    camera.position.set(0, 1.1, 3.6)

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
    const ambient = new THREE.AmbientLight(0xffffff, 0.6)
    scene.add(ambient)

    /* Front key light — models the figure so it reads clearly against black */
    const key = new THREE.DirectionalLight(0xffffff, 0.9)
    key.position.set(1.2, 2.6, 3.2)
    key.lookAt(0, 1.0, 0)
    key.castShadow = true
    key.shadow.camera.left = -3
    key.shadow.camera.right = 3
    key.shadow.camera.top = 3
    key.shadow.camera.bottom = -3
    scene.add(key)

    /* Warm gold rim light — brand accent, separates the figure from the background */
    const rim = new THREE.SpotLight(GOLD, 4.5, 16, 0.55, 0.3, 1)
    rim.position.set(3.4, 2.6, -1.8)
    rim.lookAt(0, 1.1, 0)
    rim.castShadow = true
    scene.add(rim)

    const rimBack = new THREE.PointLight(GOLD, 1.6, 11)
    rimBack.position.set(-3.2, 1.2, 3.4)
    scene.add(rimBack)

    /* ---------- Ground ---------- */
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.4, 0.04, 40),
      new THREE.MeshStandardMaterial({ color: FLOOR_DARK, roughness: 0.85, metalness: 0.15 })
    )
    ground.rotation.x = Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)

    const grid = new THREE.GridHelper(4.8, 24, 0x24242a, 0x0f0f11)
    grid.position.y = 0.021
    scene.add(grid)

    /* ---------- Mannequin (procedural, no asset) ---------- */
    const mannequin = new THREE.Group()

    const matBody = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.55, metalness: 0.35 })   // charcoal overshirt
    const matSkin = new THREE.MeshStandardMaterial({ color: 0xe3dccf, roughness: 0.72, metalness: 0.04 })   // mannequin skin
    const matKnit = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.92, metalness: 0.08 })   // charcoal knit
    const matTrim = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.4, metalness: 0.65 })        // gold trim

    const add = (mesh: THREE.Mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; mannequin.add(mesh) }

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 32, 32), matSkin)
    head.position.y = 1.52
    add(head)

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.125, 0.17, 20), matSkin)
    neck.position.y = 1.39
    add(neck)

    // Torso (overshirt body)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.48, 0.78, 28), matBody)
    torso.position.y = 1.04
    add(torso)

    // Shoulders
    const lShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 20), matBody)
    lShoulder.position.set(-0.31, 1.34, 0.24)
    add(lShoulder)
    const rShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 20), matBody)
    rShoulder.position.set(0.31, 1.34, 0.24)
    add(rShoulder)

    // Arms (knit sleeves)
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.52, 18), matKnit)
    lArm.position.set(-0.41, 1.06, 0.06)
    lArm.rotation.z = 0.28
    add(lArm)
    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.52, 18), matKnit)
    rArm.position.set(0.41, 1.06, 0.06)
    rArm.rotation.z = -0.28
    add(rArm)

    // Hips
    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.37, 0.24, 20), matBody)
    hips.position.y = 0.67
    add(hips)

    // Legs (tailored trousers)
    const lLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.62, 18), matKnit)
    lLeg.position.set(-0.135, 0.31, 0.03)
    add(lLeg)
    const rLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.62, 18), matKnit)
    rLeg.position.set(0.135, 0.31, 0.03)
    add(rLeg)

    // Gold trim detail at the waist
    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.11, 28), matTrim)
    waist.position.y = 0.81
    waist.receiveShadow = true
    mannequin.add(waist)

    scene.add(mannequin)

    /* ---------- Controls ---------- */
    const controls = new OrbitControls(camera, dom)
    controls.enableDamping = true
    controls.dampingFactor = 0.05
    controls.rotateSpeed = 0.7
    controls.zoomSpeed = 0.9
    controls.minDistance = 2.1
    controls.maxDistance = 6.5
    controls.minPolarAngle = Math.PI / 3.2        // ~56° — can't pitch below equator
    controls.maxPolarAngle = Math.PI * 0.84       // ~151° — can't pitch under floor
    controls.enablePan = false
    controls.autoRotate = !reducedMotion
    controls.autoRotateSpeed = 1.1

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
      aria-label="Interactive 3D mannequin showroom. Drag to rotate, scroll to zoom."
      role="application"
      tabIndex={-1}
    />
  )
}

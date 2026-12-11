// Hero 3D model: a traffic signal that cycles red -> green -> yellow, turns toward the
// pointer, and swings away as the page scrolls. Rendered on a transparent canvas over
// the hero photo.

import * as THREE from 'three'
import { buildTrafficLight, createRenderer, disposeObject, prefersReducedMotion } from './models.js'

const CYCLE = [
  ['red', 3.2],
  ['green', 3.6],
  ['yellow', 1.1],
]

export function mountHeroSignal(canvas) {
  const reduced = prefersReducedMotion()
  const renderer = createRenderer(canvas, { alpha: true })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
  camera.position.set(0, 3.3, 9.5)
  camera.lookAt(0, 3.1, 0)

  scene.add(new THREE.HemisphereLight('#ffe3c7', '#1a1c1b', 1.1))
  const key = new THREE.DirectionalLight('#ffd0a0', 2.2)
  key.position.set(-4, 6, 6)
  const rim = new THREE.DirectionalLight('#ffb780', 1.6)
  rim.position.set(5, 4, -5)
  scene.add(key, rim)

  const signal = buildTrafficLight({ poleHeight: 3.4, lights: true })
  const rig = new THREE.Group()
  rig.add(signal.group)
  rig.position.y = -0.4
  scene.add(rig)

  // Soft ground glow under the pole.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.4, 40),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.35, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = -0.39
  scene.add(shadow)

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  const onPointer = (e) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1
  }
  window.addEventListener('pointermove', onPointer, { passive: true })

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  let visible = true
  const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting))
  io.observe(canvas)

  const clock = new THREE.Clock()
  let t = 0
  let raf
  function frame() {
    raf = requestAnimationFrame(frame)
    if (!visible || document.hidden) {
      clock.getDelta()
      return
    }
    const dt = Math.min(clock.getDelta(), 0.1)
    if (!reduced) t += dt

    // Light cycle.
    const total = CYCLE.reduce((s, [, d]) => s + d, 0)
    let k = t % total
    let state = CYCLE[0][0]
    for (const [name, d] of CYCLE) {
      if (k < d) {
        state = name
        break
      }
      k -= d
    }
    signal.setState(reduced ? 'green' : state)

    // Pointer follow + idle sway + scroll swing.
    pointer.x += (pointer.tx - pointer.x) * 0.05
    pointer.y += (pointer.ty - pointer.y) * 0.05
    const scroll = Math.min(window.scrollY / window.innerHeight, 1.2)
    rig.rotation.y = -0.45 + pointer.x * 0.35 + Math.sin(t * 0.4) * 0.06 + scroll * 1.1
    rig.rotation.x = pointer.y * 0.06
    rig.position.y = -0.4 + Math.sin(t * 0.9) * 0.05 - scroll * 1.2
    canvas.style.opacity = String(Math.max(0, 1 - scroll * 1.1))

    renderer.render(scene, camera)
  }
  frame()

  return () => {
    cancelAnimationFrame(raf)
    window.removeEventListener('pointermove', onPointer)
    ro.disconnect()
    io.disconnect()
    disposeObject(scene)
    renderer.dispose()
  }
}

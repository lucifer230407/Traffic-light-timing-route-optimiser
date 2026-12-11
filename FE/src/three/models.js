// Procedural low-poly models shared by the landing page's 3D scenes. Everything is
// built from three.js primitives, so there are no external model files to load or license.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const LAMP_COLORS = { red: '#FF4D4D', yellow: '#FFB020', green: '#3FE06A' }
const LAMP_ORDER = ['red', 'yellow', 'green']

let glowTexture
// Soft radial sprite used as a cheap halo around lit lamps (no post-processing needed).
function getGlowTexture() {
  if (glowTexture) return glowTexture
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  glowTexture = new THREE.CanvasTexture(c)
  glowTexture.colorSpace = THREE.SRGBColorSpace
  return glowTexture
}

/**
 * A three-lamp traffic signal on a pole, with the yellow-and-black backplate common on
 * Indian signals. Lamps face +z. Returns { group, setState(state) }.
 */
export function buildTrafficLight({ poleHeight = 3.2, glow = true, lights = false } = {}) {
  const group = new THREE.Group()
  const metal = new THREE.MeshStandardMaterial({ color: '#2b2a29', metalness: 0.6, roughness: 0.45 })
  const housingMat = new THREE.MeshStandardMaterial({ color: '#161514', metalness: 0.3, roughness: 0.55 })
  const plateMat = new THREE.MeshStandardMaterial({ color: '#E3A008', metalness: 0.1, roughness: 0.6 })

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.16, 20), metal)
  base.position.y = 0.08
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, poleHeight, 16), metal)
  pole.position.y = poleHeight / 2
  group.add(base, pole)

  const head = new THREE.Group()
  head.position.set(0, poleHeight + 0.55, 0.12)
  group.add(head)

  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.82, 1.68, 0.05, 3, 0.06), plateMat)
  plate.position.z = -0.2
  const plateInner = new THREE.Mesh(new RoundedBoxGeometry(0.7, 1.56, 0.06, 3, 0.05), housingMat)
  plateInner.position.z = -0.19
  const housing = new THREE.Mesh(new RoundedBoxGeometry(0.5, 1.36, 0.36, 4, 0.08), housingMat)
  head.add(plate, plateInner, housing)

  const lamps = {}
  LAMP_ORDER.forEach((name, i) => {
    const y = 0.42 - i * 0.42
    const color = new THREE.Color(LAMP_COLORS[name])
    const lensMat = new THREE.MeshStandardMaterial({
      color: color.clone().multiplyScalar(0.18),
      emissive: color,
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0,
    })
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.15, 28, 14), lensMat)
    lens.scale.z = 0.45
    lens.position.set(0, y, 0.18)
    // Visor: open half-cylinder shading the top of the lamp.
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.24, 24, 1, true, Math.PI / 2, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#121110', roughness: 0.6, side: THREE.DoubleSide }),
    )
    visor.rotation.x = Math.PI / 2
    visor.position.set(0, y, 0.3)
    head.add(lens, visor)

    let halo = null
    if (glow) {
      halo = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: getGlowTexture(), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
      )
      halo.scale.setScalar(1.1)
      halo.position.set(0, y, 0.32)
      head.add(halo)
    }
    let light = null
    if (lights) {
      light = new THREE.PointLight(color, 0, 3.5, 2)
      light.position.set(0, y, 0.6)
      head.add(light)
    }
    lamps[name] = { lensMat, halo, light }
  })

  function setState(state) {
    for (const name of LAMP_ORDER) {
      const on = name === state
      const { lensMat, halo, light } = lamps[name]
      lensMat.emissiveIntensity = on ? 2.6 : 0.04
      if (halo) halo.material.opacity = on ? 0.85 : 0
      if (light) light.intensity = on ? 2.2 : 0
    }
  }
  setState('red')
  return { group, head, setState }
}

const CAR_COLORS = ['#E8E6E1', '#B9BCC0', '#6E7378', '#2F3236', '#9C2B23', '#E8E6E1', '#3B5A7A']

/** Simple car (or auto-rickshaw) pointing along +x. Length ~4.2 m, or ~2.6 m for an auto. */
export function buildCar(seed = 0, { accent = null } = {}) {
  const group = new THREE.Group()
  const auto = accent == null && seed % 6 === 3
  const color = accent || (auto ? '#D9C21F' : CAR_COLORS[seed % CAR_COLORS.length])
  const paint = new THREE.MeshStandardMaterial({
    color,
    metalness: 0.35,
    roughness: 0.4,
    emissive: accent ? new THREE.Color(accent) : new THREE.Color('#000000'),
    emissiveIntensity: accent ? 0.35 : 0,
  })
  const glass = new THREE.MeshStandardMaterial({ color: '#1a2026', metalness: 0.2, roughness: 0.15 })
  const tyre = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.9 })

  const length = auto ? 2.6 : 4.2
  const width = auto ? 1.4 : 1.8
  if (auto) {
    const body = new THREE.Mesh(new RoundedBoxGeometry(length, 0.7, width, 2, 0.15), paint)
    body.position.y = 0.55
    const canopy = new THREE.Mesh(new RoundedBoxGeometry(length * 0.75, 0.75, width * 0.98, 2, 0.12), new THREE.MeshStandardMaterial({ color: '#1f1f1f', roughness: 0.7 }))
    canopy.position.set(-0.15, 1.25, 0)
    group.add(body, canopy)
  } else {
    const body = new THREE.Mesh(new RoundedBoxGeometry(length, 0.7, width, 2, 0.18), paint)
    body.position.y = 0.6
    const cabin = new THREE.Mesh(new RoundedBoxGeometry(length * 0.55, 0.55, width * 0.9, 2, 0.15), glass)
    cabin.position.set(-0.2, 1.15, 0)
    group.add(body, cabin)
  }
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14)
  for (const [x, z] of [[length * 0.32, width / 2], [length * 0.32, -width / 2], [-length * 0.32, width / 2], [-length * 0.32, -width / 2]]) {
    const w = new THREE.Mesh(wheelGeo, tyre)
    w.rotation.x = Math.PI / 2
    w.position.set(x, 0.32, z)
    group.add(w)
  }
  // Brake lights glow when stopped.
  const brakeMat = new THREE.MeshStandardMaterial({ color: '#400', emissive: '#FF3030', emissiveIntensity: 0.2 })
  for (const z of [width * 0.32, -width * 0.32]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.3), brakeMat)
    b.position.set(-length / 2 - 0.01, 0.7, z)
    group.add(b)
  }
  return { group, length, brakeMat }
}

/** Instanced trees (trunk + canopy) at the given [x, z, scale] positions. */
export function buildTrees(positions) {
  const group = new THREE.Group()
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1.6, 6)
  trunkGeo.translate(0, 0.8, 0)
  const canopyGeo = new THREE.IcosahedronGeometry(1.25, 0)
  canopyGeo.translate(0, 2.4, 0)
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.9 }), positions.length)
  const canopies = new THREE.InstancedMesh(canopyGeo, new THREE.MeshStandardMaterial({ color: '#3f6b3a', roughness: 0.85, flatShading: true }), positions.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const tint = new THREE.Color()
  positions.forEach(([x, z, s], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * 1.7) % 6.28)
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s))
    trunks.setMatrixAt(i, m)
    canopies.setMatrixAt(i, m)
    canopies.setColorAt(i, tint.setHSL(0.27 + ((i * 37) % 10) / 200, 0.35, 0.28 + ((i * 13) % 10) / 100))
  })
  group.add(trunks, canopies)
  return group
}

export function disposeObject(root) {
  root.traverse((o) => {
    o.geometry?.dispose()
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
    mats.forEach((mat) => {
      mat.map?.dispose()
      mat.dispose()
    })
  })
}

export function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

export function createRenderer(canvas, { alpha = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = THREE.SRGBColorSpace
  return renderer
}

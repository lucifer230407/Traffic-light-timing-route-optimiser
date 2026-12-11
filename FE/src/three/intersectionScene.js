// Scroll-driven 3D story: a signalised Chandigarh "light point" junction with tree-lined
// roads and low-rise sector blocks. Traffic drives on the left. Scroll progress (0..1)
// moves the camera through four beats and switches the signals from fixed timers to
// adaptive timing; live stats report the average wait per car in each mode.

import * as THREE from 'three'
import { buildCar, buildTrafficLight, buildTrees, createRenderer, disposeObject, prefersReducedMotion } from './models.js'

const ROAD_HALF = 4 // two lanes, 4 m each side of the centre line
const LANE = 2 // lane centre offset from the road centre
const STOP_S = -ROAD_HALF - 1.6 // stop line, in metres along the approach (junction centre = 0)
const SPAWN_S = -46
const EXIT_S = 46
const VMAX = 10
const ACCEL = 4
const BRAKE = 7
const GAP = 1.4
const SIM_SPEED = 1.35

// Approaches: direction of travel, signal group, and arrival headway (s). East-west is busy.
const APPROACHES = [
  { dir: [1, 0], group: 'EW', headway: 2.6 },
  { dir: [-1, 0], group: 'EW', headway: 3.4 },
  { dir: [0, 1], group: 'NS', headway: 9 },
  { dir: [0, -1], group: 'NS', headway: 11 },
]

const FIXED = { green: 11, yellow: 2.5, allRed: 1 }
const ADAPTIVE = { minGreen: 4, maxGreen: 20, yellow: 2.5, allRed: 1 }

const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1)
  return t * t * (3 - 2 * t)
}

function rng(seed) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function buildWorld(scene) {
  const rand = rng(17)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshStandardMaterial({ color: '#1f2a20', roughness: 1 }))
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)

  const asphalt = new THREE.MeshStandardMaterial({ color: '#2b2b2d', roughness: 0.92 })
  const kerb = new THREE.MeshStandardMaterial({ color: '#77736c', roughness: 0.9 })
  const paint = new THREE.MeshStandardMaterial({ color: '#E9E4DA', roughness: 0.7 })
  const yellowPaint = new THREE.MeshStandardMaterial({ color: '#D9A520', roughness: 0.7 })

  for (const horizontal of [true, false]) {
    const road = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? 220 : ROAD_HALF * 2, 0.04, horizontal ? ROAD_HALF * 2 : 220), asphalt)
    road.position.y = 0.02
    scene.add(road)
    for (const side of [-1, 1]) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? 220 : 0.35, 0.18, horizontal ? 0.35 : 220), kerb)
      k.position.set(horizontal ? 0 : side * (ROAD_HALF + 0.17), 0.09, horizontal ? side * (ROAD_HALF + 0.17) : 0)
      scene.add(k)
    }
  }
  // Junction box (no kerbs inside it).
  const box = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2 + 0.8, 0.05, ROAD_HALF * 2 + 0.8), asphalt)
  box.position.y = 0.025
  scene.add(box)

  // Dashed centre lines, stop lines and zebra crossings, per approach.
  const dashGeo = new THREE.BoxGeometry(2.2, 0.01, 0.14)
  const dashes = new THREE.InstancedMesh(dashGeo, yellowPaint, 4 * 16)
  const zebraGeo = new THREE.BoxGeometry(2.2, 0.01, 0.45)
  const zebras = new THREE.InstancedMesh(zebraGeo, paint, 4 * 8)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  let di = 0
  let zi = 0
  APPROACHES.forEach(({ dir: [fx, fz] }) => {
    const yaw = Math.atan2(-fz, fx)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    for (let i = 0; i < 16; i++) {
      const s = -ROAD_HALF - 6 - i * 4.5
      m.compose(new THREE.Vector3(fx * s, 0.05, fz * s), q, new THREE.Vector3(1, 1, 1))
      dashes.setMatrixAt(di++, m)
    }
    const left = [fz, -fx]
    // Stop line across the approaching (left) half.
    const stop = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.012, ROAD_HALF), paint)
    stop.position.set(fx * STOP_S + left[0] * LANE, 0.05, fz * STOP_S + left[1] * LANE)
    stop.rotation.y = yaw
    scene.add(stop)
    // Zebra stripes between the stop line and the junction, across the full road.
    const qz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    for (let i = 0; i < 8; i++) {
      const lateral = -ROAD_HALF + 0.5 + i * 1
      const s = -ROAD_HALF - 0.8
      m.compose(new THREE.Vector3(fx * s + left[0] * lateral, 0.05, fz * s + left[1] * lateral), qz, new THREE.Vector3(0.5, 1, 1))
      zebras.setMatrixAt(zi++, m)
    }
  })
  scene.add(dashes, zebras)

  // Sector blocks: low-rise concrete and brick buildings set back behind green belts.
  const concrete = ['#9b958c', '#8f8a82', '#a8a196', '#7d6e60', '#8a5a44', '#b3aa9c']
  const bGeo = new THREE.BoxGeometry(1, 1, 1)
  bGeo.translate(0, 0.5, 0)
  const buildings = new THREE.InstancedMesh(bGeo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), 160)
  const c = new THREE.Color()
  let bi = 0
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let gx = 0; gx < 6; gx++) {
        for (let gz = 0; gz < 6; gz++) {
          if (bi >= 160 || rand() < 0.3) continue
          const w = 4 + rand() * 5
          const d = 4 + rand() * 5
          const h = 3 + rand() * (rand() < 0.15 ? 12 : 6)
          const x = sx * (14 + gx * 11 + rand() * 2)
          const z = sz * (14 + gz * 11 + rand() * 2)
          m.compose(new THREE.Vector3(x, 0, z), q.identity(), new THREE.Vector3(w, h, d))
          buildings.setMatrixAt(bi, m)
          buildings.setColorAt(bi++, c.set(concrete[Math.floor(rand() * concrete.length)]))
        }
      }
    }
  }
  buildings.count = bi
  scene.add(buildings)

  // Chandigarh's tree-lined roads: rows along every approach, plus scattered park trees.
  const trees = []
  for (let s = 8; s < 100; s += 4.2) {
    for (const side of [-1, 1]) {
      const j = () => (rand() - 0.5) * 0.8
      trees.push([s, side * (ROAD_HALF + 2.6) + j(), 0.8 + rand() * 0.5])
      trees.push([-s, side * (ROAD_HALF + 2.6) + j(), 0.8 + rand() * 0.5])
      trees.push([side * (ROAD_HALF + 2.6) + j(), s, 0.8 + rand() * 0.5])
      trees.push([side * (ROAD_HALF + 2.6) + j(), -s, 0.8 + rand() * 0.5])
    }
  }
  for (let i = 0; i < 90; i++) {
    const x = (rand() - 0.5) * 180
    const z = (rand() - 0.5) * 180
    if (Math.abs(x) > ROAD_HALF + 5 && Math.abs(z) > ROAD_HALF + 5) trees.push([x, z, 0.9 + rand() * 0.8])
  }
  scene.add(buildTrees(trees))
}

// Traffic model for one two-phase junction: cars per approach with car-following and
// stop-line behaviour, and a fixed-time or adaptive signal controller. Rendering-free so it
// can also run headless for the benchmark.
class JunctionSim {
  constructor({ rand, makeCar, releaseCar }) {
    this.rand = rand
    this.makeCar = makeCar
    this.releaseCar = releaseCar
    this.lanes = APPROACHES.map((a) => ({ ...a, cars: [], timer: 0 }))
    this.ctl = { mode: 'fixed', green: 'EW', phase: 'green', timer: 0 }
    this.done = { wait: 0, cars: 0 }
    this.hero = null
  }

  spawn(lane, s, hero = false) {
    const car = this.makeCar(lane, hero)
    Object.assign(car, { s, v: VMAX * 0.8, waited: 0, hero })
    lane.cars.push(car)
    if (hero) this.hero = car
    return car
  }

  prefill() {
    for (const lane of this.lanes) for (let s = -12; s > SPAWN_S; s -= lane.group === 'EW' ? 9 : 26) this.spawn(lane, s)
    this.spawn(this.lanes[0], SPAWN_S, true)
  }

  stateFor(group) {
    const { ctl } = this
    if (ctl.green !== group) return 'red'
    return ctl.phase === 'green' ? 'green' : ctl.phase === 'yellow' ? 'yellow' : 'red'
  }

  demand(group, range) {
    let n = 0
    for (const l of this.lanes) if (l.group === group) for (const c of l.cars) if (c.s < STOP_S + 0.5 && c.s > STOP_S - range) n++
    return n
  }

  stepController(dt) {
    const { ctl } = this
    ctl.timer += dt
    const cfg = ctl.mode === 'fixed' ? FIXED : ADAPTIVE
    if (ctl.phase === 'green') {
      let end
      if (ctl.mode === 'fixed') end = ctl.timer >= FIXED.green
      else {
        const mine = this.demand(ctl.green, 25)
        const theirs = this.demand(ctl.green === 'EW' ? 'NS' : 'EW', 25)
        end = ctl.timer >= ADAPTIVE.maxGreen || (ctl.timer >= ADAPTIVE.minGreen && theirs > 0 && mine < theirs * 0.5)
      }
      if (end) Object.assign(ctl, { phase: 'yellow', timer: 0 })
    } else if (ctl.phase === 'yellow' && ctl.timer >= cfg.yellow) Object.assign(ctl, { phase: 'allRed', timer: 0 })
    else if (ctl.phase === 'allRed' && ctl.timer >= cfg.allRed) Object.assign(ctl, { green: ctl.green === 'EW' ? 'NS' : 'EW', phase: 'green', timer: 0 })
  }

  step(dt) {
    this.stepController(dt)
    for (const lane of this.lanes) {
      lane.timer += dt
      const last = lane.cars[lane.cars.length - 1]
      if (lane.timer >= lane.headway * (0.7 + this.rand() * 0.6) && (!last || last.s - last.length > SPAWN_S + 3)) {
        lane.timer = 0
        this.spawn(lane, SPAWN_S)
      }
      const state = this.stateFor(lane.group)
      lane.cars.sort((a, b) => b.s - a.s) // front to back
      for (let i = 0; i < lane.cars.length; i++) {
        const car = lane.cars[i]
        const lead = lane.cars[i - 1]
        let limit = lead ? lead.s - lead.length - GAP : Infinity
        // Stop for red; for yellow only if there's room to stop comfortably.
        if (car.s <= STOP_S + 0.2 && (state === 'red' || (state === 'yellow' && STOP_S - car.s > ((car.v * car.v) / (2 * BRAKE)) * 0.8))) limit = Math.min(limit, STOP_S)
        car.v = Math.min(car.v + ACCEL * dt, VMAX, Math.sqrt(2 * BRAKE * Math.max(limit - car.s, 0)))
        car.s += car.v * dt
        if (car.v < 0.6) car.waited += dt
      }
      while (lane.cars.length && lane.cars[0].s > EXIT_S) {
        const car = lane.cars.shift()
        this.done.wait += car.waited
        this.done.cars += 1
        if (car.hero) this.spawn(this.lanes[0], SPAWN_S, true)
        else this.releaseCar(car)
      }
    }
  }
}

export function benchmarkWait(mode, seconds = 1200) {
  const rand = rng(2024)
  const sim = new JunctionSim({ rand, makeCar: () => ({ length: rand() < 1 / 6 ? 2.6 : 4.2 }), releaseCar() {} })
  sim.ctl.mode = mode
  sim.prefill()
  for (let t = 0; t < 120; t += 0.1) sim.step(0.1) // warm-up
  sim.done = { wait: 0, cars: 0 }
  for (let t = 0; t < seconds; t += 0.1) sim.step(0.1)
  return sim.done.cars ? sim.done.wait / sim.done.cars : 0
}

export function mountIntersection(canvas, { onStats } = {}) {
  const reduced = prefersReducedMotion()
  const renderer = createRenderer(canvas)
  const scene = new THREE.Scene()
  const bg = new THREE.Color('#121413')
  scene.background = bg
  scene.fog = new THREE.Fog(bg, 55, 140)
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 400)

  scene.add(new THREE.HemisphereLight('#ffe2c4', '#1b201c', 1.0))
  const sun = new THREE.DirectionalLight('#ffcf9a', 2.0)
  sun.position.set(-40, 50, 25)
  scene.add(sun)

  buildWorld(scene)

  // One signal per approach, on the left kerb before the junction, facing oncoming cars.
  const signals = APPROACHES.map(({ dir: [fx, fz], group }) => {
    const sig = buildTrafficLight({ poleHeight: 3.4 })
    const left = [fz, -fx]
    sig.group.position.set(fx * (STOP_S - 0.6) + left[0] * (ROAD_HALF + 0.9), 0, fz * (STOP_S - 0.6) + left[1] * (ROAD_HALF + 0.9))
    sig.group.rotation.y = Math.atan2(-fx, -fz)
    scene.add(sig.group)
    return { ...sig, group: sig.group, phaseGroup: group }
  })

  // Highlighted route (west -> east, through the junction) that fades in later in the story.
  const routeMat = new THREE.MeshBasicMaterial({ color: '#FFB780', transparent: true, opacity: 0, depthWrite: false })
  const route = new THREE.Mesh(new THREE.BoxGeometry(200, 0.02, 1.2), routeMat)
  route.position.set(0, 0.07, -LANE)
  scene.add(route)

  // Cars: meshes are pooled; the traffic model itself lives in JunctionSim.
  const pool = []
  const sim = new JunctionSim({
    rand: Math.random,
    makeCar(lane, hero) {
      let car = hero ? null : pool.pop()
      if (!car) {
        car = { ...buildCar(Math.floor(Math.random() * 1000), { accent: hero ? '#FFB780' : null }), hero }
        scene.add(car.group)
      }
      const [fx, fz] = lane.dir
      car.group.rotation.y = Math.atan2(-fz, fx)
      car.group.visible = true
      return car
    },
    releaseCar(car) {
      car.group.visible = false
      pool.push(car)
    },
  })
  sim.prefill()
  const lanes = sim.lanes
  const ctl = sim.ctl
  const stateFor = (group) => sim.stateFor(group)
  let heroCar = sim.hero

  function placeCars() {
    for (const lane of lanes) {
      const [fx, fz] = lane.dir
      const left = [fz, -fx]
      for (const car of lane.cars) {
        const centre = car.s - car.length / 2
        car.group.position.set(fx * centre + left[0] * LANE, 0, fz * centre + left[1] * LANE)
        car.brakeMat.emissiveIntensity = car.v < 3 ? 2.2 : 0.2
      }
    }
    heroCar = sim.hero
  }

  // Steady-state comparison: run the same junction headless for 20 simulated minutes
  // under each controller, with identical random arrivals.
  const benchmark = { fixed: benchmarkWait('fixed'), adaptive: benchmarkWait('adaptive') }

  // Camera beats: wide establishing shot -> the queue on the busy approach -> the whole
  // junction in sync -> chasing the highlighted car along its route.
  const beats = [
    { pos: new THREE.Vector3(46, 40, 52), look: new THREE.Vector3(0, 0, 0) },
    { pos: new THREE.Vector3(-4, 9, 22), look: new THREE.Vector3(-16, 0, -2) },
    { pos: new THREE.Vector3(-30, 30, 34), look: new THREE.Vector3(2, 0, -2) },
  ]
  const camPos = new THREE.Vector3().copy(beats[0].pos)
  const camLook = new THREE.Vector3()
  const tmpPos = new THREE.Vector3()
  const tmpLook = new THREE.Vector3()
  let progress = 0

  function cameraTarget(p, out, look) {
    const seg = Math.min(p * 3, 2.999)
    const i = Math.floor(seg)
    const f = smooth(0, 1, seg - i)
    if (i < 2) {
      out.lerpVectors(beats[i].pos, beats[i + 1].pos, f)
      look.lerpVectors(beats[i].look, beats[i + 1].look, f)
      return
    }
    // Final beat: blend from the overview into a chase camera behind the hero car.
    const hx = heroCar ? heroCar.group.position.x : 0
    const chasePos = new THREE.Vector3(hx - 12, 6.5, -LANE + 7)
    const chaseLook = new THREE.Vector3(hx + 8, 0.5, -LANE)
    out.lerpVectors(beats[2].pos, chasePos, f)
    look.lerpVectors(beats[2].look, chaseLook, f)
  }

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = w / h < 1 ? 58 : 42
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  let visible = true
  const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting))
  io.observe(canvas)

  const clock = new THREE.Clock()
  let raf
  let statsTimer = 0
  let first = true
  function frame() {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(clock.getDelta(), 0.05)
    if ((!visible || document.hidden) && !first) return

    ctl.mode = progress < 0.5 ? 'fixed' : 'adaptive'
    if (!reduced) {
      const simDt = dt * SIM_SPEED
      sim.step(simDt / 2)
      sim.step(simDt / 2)
    }
    placeCars()
    for (const s of signals) s.setState(stateFor(s.phaseGroup))
    routeMat.opacity = 0.55 * smooth(0.55, 0.75, progress)

    cameraTarget(progress, tmpPos, tmpLook)
    const ease = first || reduced ? 1 : 1 - Math.pow(0.002, dt)
    camPos.lerp(tmpPos, ease)
    camLook.lerp(tmpLook, ease)
    camera.position.copy(camPos)
    camera.lookAt(camLook)
    renderer.render(scene, camera)
    first = false

    statsTimer += dt
    if (onStats && statsTimer > 0.5) {
      statsTimer = 0
      onStats({
        mode: ctl.mode,
        benchmark,
        queued: lanes.reduce((n, l) => n + l.cars.filter((c) => c.v < 0.6).length, 0),
      })
    }
  }
  frame()

  return {
    setProgress(p) {
      progress = Math.min(Math.max(p, 0), 1)
    },
    dispose() {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      disposeObject(scene)
      renderer.dispose()
    },
  }
}

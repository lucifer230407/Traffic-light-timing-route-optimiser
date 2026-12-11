// Live signal network: wraps the Chandigarh road graph with signal overrides,
// background traffic, a simulation clock, corridor optimisation, and the save/load
// format used by the CE-2 API.

import { RoadGraph, cycleLength, defaultPlan } from './graph.js'

const VEHICLE_COUNT = 90
const STOP_LINE_M = 12
// Sector 17 (city centre): green-wave origin.
const GREEN_WAVE_ORIGIN = [30.7398, 76.7827]
// Arrive this many seconds into green so small timing drift doesn't catch the red.
const GREEN_MARGIN = 2

const samePlan = (a, b) => a.phaseOffset === b.phaseOffset && a.cycle.every((x, i) => x === b.cycle[i])

export class SignalNetwork {
  constructor(data) {
    this.graph = new RoadGraph(data)
    this.defaults = Object.fromEntries(this.graph.signals.map((s) => [s.id, defaultPlan(s)]))
    this.clock = null // seconds; set during trip playback so the map shows the trip's time
    this.vehicles = this._spawnVehicles()
  }

  now() {
    return this.clock ?? Date.now() / 1000
  }

  // Pin the network to a simulated time (trip playback / planned departure), or null for wall-clock time.
  setClock(seconds) {
    this.clock = seconds
  }

  // Current state of every signal (main-road approach), for the map and the signals list.
  snapshot(simTime = this.now()) {
    return this.graph.signals.map((s) => {
      const light = this.graph.trafficLights[s.id]
      const { state, timeRemaining } = this.graph.getCurrentState(light, simTime, 0)
      const cross = this.graph.getCurrentState(light, simTime, 1)
      return {
        id: s.id,
        name: s.name,
        kind: s.kind,
        osm: s.osm,
        lat: s.lat,
        lon: s.lon,
        state,
        timeRemaining,
        crossState: cross.state,
        isManual: light.isManual,
        changed: this.isChanged(s.id),
        greenTime: light.cycle[0],
        yellowTime: light.cycle[1],
        redTime: light.cycle[2] + light.cycle[3],
        cycleTime: cycleLength(light.cycle),
      }
    })
  }

  stateOf(id, simTime = this.now(), group = 0) {
    const light = this.graph.trafficLights[id]
    return light ? this.graph.getCurrentState(light, simTime, group).state : null
  }

  isChanged(id) {
    const light = this.graph.trafficLights[id]
    return light.isManual || !samePlan(light, this.defaults[id])
  }

  setManualState(id, state) {
    const light = this.graph.trafficLights[id]
    if (!light) return
    light.isManual = true
    light.manualState = state
  }

  // green/yellow apply to the main road; red is how long the main road waits (cross green + yellow).
  setTiming(id, { green, yellow, red }) {
    const light = this.graph.trafficLights[id]
    if (!light) return
    light.cycle = [green, yellow, Math.max(1, red - yellow), yellow]
    light.phaseOffset = (light.phaseOffset || 0) % cycleLength(light.cycle)
  }

  resetSignal(id) {
    const light = this.graph.trafficLights[id]
    if (!light) return
    light.isManual = false
    light.manualState = null
    light.cycle = [...this.defaults[id].cycle]
    light.phaseOffset = this.defaults[id].phaseOffset
  }

  randomize() {
    for (const s of this.graph.signals) {
      this.resetSignal(s.id)
      const light = this.graph.trafficLights[s.id]
      light.phaseOffset = Math.floor(Math.random() * cycleLength(light.cycle))
    }
  }

  // Offset that makes approach `group` of `light` turn green `GREEN_MARGIN` s before `arrival`.
  _offsetFor(light, group, arrival) {
    const total = cycleLength(light.cycle)
    const [greenStart] = this.graph.greenWindow(light, group)
    return Math.round(((((greenStart + GREEN_MARGIN - arrival) % total) + total) % total)) % total
  }

  // Green wave radiating out of Sector 17: each signal's offset is set so a car leaving
  // the centre reaches it just after its green starts on the approach it arrives from.
  greenWave() {
    const g = this.graph
    const origin = g.findNearestNode(...GREEN_WAVE_ORIGIN)
    const n = g.baseNodeCount
    const dist = new Float64Array(n).fill(Infinity)
    const via = new Array(n).fill(null)
    dist[origin] = 0
    const queue = [[0, origin]]
    while (queue.length) {
      queue.sort((a, b) => b[0] - a[0])
      const [d, node] = queue.pop()
      if (d > dist[node]) continue
      for (const e of g.getNeighbors(node)) {
        if (e.virtual || d + e.time >= dist[e.to]) continue
        dist[e.to] = d + e.time
        via[e.to] = e
        queue.push([dist[e.to], e.to])
      }
    }
    for (const s of g.signals) {
      this.resetSignal(s.id)
      let best = null
      for (const node of s.nodes) if (!best || dist[node] < dist[best]) best = node
      if (best == null || !Number.isFinite(dist[best])) continue
      const light = g.trafficLights[s.id]
      light.phaseOffset = this._offsetFor(light, Math.max(via[best]?.group ?? 0, 0), dist[best])
    }
  }

  // Retime the signals along one route so a car leaving at `departure` meets every one of
  // them on green. Signals are set in driving order, so each arrival time already reflects
  // the signals before it. Returns the signals changed.
  optimizeCorridor(path, departure) {
    const g = this.graph
    const end = path[path.length - 1]
    const endSignal = g.nodeSignal[end]
    const changed = []
    let t = departure
    for (let i = 0; i < path.length - 1; i++) {
      const edge = g.getEdge(path[i], path[i + 1])
      t += g.edgeTime(edge, t)
      const id = g.signalEntered(path[i], path[i + 1])
      if (!id || id === endSignal || path[i + 1] === end) continue
      const light = g.trafficLights[id]
      if (light.isManual) {
        t += g.redWait(light, t, Math.max(edge.group, 0))
        continue
      }
      light.phaseOffset = this._offsetFor(light, Math.max(edge.group, 0), t)
      changed.push(id)
    }
    return changed
  }

  resetAll() {
    for (const s of this.graph.signals) this.resetSignal(s.id)
  }

  // Only signals that differ from the default plan are saved.
  toApi() {
    return this.graph.signals
      .filter((s) => this.isChanged(s.id))
      .map((s) => {
        const light = this.graph.trafficLights[s.id]
        return {
          id: s.id,
          lat: s.lat,
          lon: s.lon,
          cycle: [...light.cycle],
          phaseOffset: light.phaseOffset || 0,
          isManual: light.isManual,
          manualState: light.isManual ? light.manualState : null,
        }
      })
  }

  // Start from the default plan, then apply the saved changes. Unknown IDs (e.g. plans
  // saved for the old 40-node demo grid) are ignored. Returns the number applied.
  applyFromApi(signals) {
    if (!Array.isArray(signals)) throw new Error('The server returned invalid signal settings.')
    this.resetAll()
    let applied = 0
    for (const s of signals) {
      const light = this.graph.trafficLights[s?.id]
      if (!light || !Array.isArray(s.cycle) || s.cycle.length !== 4) continue
      light.cycle = [...s.cycle]
      light.phaseOffset = (s.phaseOffset || 0) % cycleLength(light.cycle)
      light.isManual = Boolean(s.isManual)
      light.manualState = s.manualState ?? null
      applied++
    }
    return applied
  }

  // Background traffic: vehicles drive along real road segments and queue at reds.
  _realEdges(node) {
    return this.graph.getNeighbors(node).filter((e) => !e.virtual)
  }

  _spawnVehicles() {
    const out = []
    while (out.length < VEHICLE_COUNT) {
      const edges = this._realEdges(Math.floor(Math.random() * this.graph.baseNodeCount))
      if (!edges.length) continue
      const edge = edges[Math.floor(Math.random() * edges.length)]
      out.push({ id: `veh_${out.length}`, edge, progress: Math.random(), pace: 0.8 + Math.random() * 0.4, waiting: false })
    }
    return out
  }

  stepVehicles(dtSeconds, simTime = this.now()) {
    const g = this.graph
    for (const v of this.vehicles) {
      const { edge } = v
      const signal = g.signalEntered(edge.from, edge.to)
      const stopAt = signal ? Math.max(0, 1 - STOP_LINE_M / Math.max(edge.length, 1)) : 1
      const next = v.progress + (dtSeconds * v.pace) / Math.max(g.edgeTime(edge, simTime), 0.5)
      if (signal && v.progress <= stopAt && next > stopAt && this.stateOf(signal, simTime, Math.max(edge.group, 0)) !== 'green') {
        v.progress = stopAt
        v.waiting = true
        continue
      }
      v.waiting = false
      v.progress = next
      if (v.progress >= 1) {
        const options = this._realEdges(edge.to)
        const forward = options.filter((e) => e.to !== edge.from)
        const pool = forward.length ? forward : options
        v.edge = pool[Math.floor(Math.random() * pool.length)]
        v.progress = 0
      }
    }
  }

  vehiclePositions() {
    return this.vehicles.map((v) => {
      const [lat, lon] = this.graph.pointAlong(v.edge, v.progress)
      return { id: v.id, lat, lon, waiting: v.waiting }
    })
  }
}

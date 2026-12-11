// Live signal network: wraps the Chandigarh road graph with signal overrides,
// background traffic, a simulation clock, and the save/load format used by the CE-2 API.

import { DEFAULT_CYCLE, RoadGraph, cycleLength, defaultOffset } from './graph.js'

const VEHICLE_COUNT = 90
const STOP_LINE_M = 12
// Sector 17 (city centre): green-wave origin.
const GREEN_WAVE_ORIGIN = [30.7398, 76.7827]

export class SignalNetwork {
  constructor(data) {
    this.graph = new RoadGraph(data)
    this.clock = null // seconds; set during trip playback so the map shows the trip's time
    this.vehicles = this._spawnVehicles()
  }

  now() {
    return this.clock ?? Date.now() / 1000
  }

  // Pin the network to a simulated time (trip playback), or null for wall-clock time.
  setClock(seconds) {
    this.clock = seconds
  }

  // Current state of every signal, for the map and the signals list.
  snapshot(simTime = this.now()) {
    return this.graph.signals.map((s) => {
      const light = this.graph.trafficLights[s.id]
      const { state, timeRemaining } = this.graph.getCurrentState(light, simTime)
      return {
        id: s.id,
        name: s.name,
        kind: s.kind,
        osm: s.osm,
        lat: s.lat,
        lon: s.lon,
        state,
        timeRemaining,
        isManual: light.isManual,
        greenTime: light.cycle[0],
        yellowTime: light.cycle[1],
        redTime: light.cycle[2],
      }
    })
  }

  stateOf(id, simTime = this.now()) {
    const light = this.graph.trafficLights[id]
    return light ? this.graph.getCurrentState(light, simTime).state : null
  }

  setManualState(id, state) {
    const light = this.graph.trafficLights[id]
    if (!light) return
    light.isManual = true
    light.manualState = state
  }

  setTiming(id, { green, yellow, red }) {
    const light = this.graph.trafficLights[id]
    if (!light) return
    light.cycle = [green, yellow, red, yellow]
    light.phaseOffset = (light.phaseOffset || 0) % cycleLength(light.cycle)
  }

  resetSignal(id) {
    const light = this.graph.trafficLights[id]
    if (!light) return
    light.isManual = false
    light.manualState = null
    light.cycle = [...DEFAULT_CYCLE]
    light.phaseOffset = defaultOffset(id)
  }

  randomize() {
    const total = cycleLength(DEFAULT_CYCLE)
    for (const light of Object.values(this.graph.trafficLights)) {
      light.isManual = false
      light.manualState = null
      light.cycle = [...DEFAULT_CYCLE]
      light.phaseOffset = Math.floor(Math.random() * total)
    }
  }

  // Green wave radiating out of Sector 17: each signal's offset is set so a car leaving
  // the centre at the start of green reaches it at the start of its green.
  greenWave() {
    const g = this.graph
    const origin = g.findNearestNode(...GREEN_WAVE_ORIGIN)
    const dist = new Float64Array(g.nodes.length).fill(Infinity)
    dist[origin] = 0
    const queue = [[0, origin]]
    while (queue.length) {
      queue.sort((a, b) => b[0] - a[0])
      const [d, n] = queue.pop()
      if (d > dist[n]) continue
      for (const e of g.getNeighbors(n)) {
        if (d + e.time < dist[e.to]) {
          dist[e.to] = d + e.time
          queue.push([dist[e.to], e.to])
        }
      }
    }
    const total = cycleLength(DEFAULT_CYCLE)
    for (const s of g.signals) {
      const arrival = Math.min(...s.nodes.map((n) => dist[n]))
      const light = g.trafficLights[s.id]
      light.isManual = false
      light.manualState = null
      light.cycle = [...DEFAULT_CYCLE]
      light.phaseOffset = Number.isFinite(arrival) ? Math.round(total - (arrival % total)) % total : defaultOffset(s.id)
    }
  }

  resetAll() {
    for (const s of this.graph.signals) this.resetSignal(s.id)
  }

  toApi() {
    return this.graph.signals.map((s) => {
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

  // Unknown IDs (e.g. plans saved for the old 40-node demo grid) are ignored.
  applyFromApi(signals) {
    if (!Array.isArray(signals)) throw new Error('The server returned invalid signal settings.')
    let applied = 0
    for (const s of signals) {
      const light = this.graph.trafficLights[s?.id]
      if (!light || !Array.isArray(s.cycle) || s.cycle.length !== 4) continue
      light.cycle = [...s.cycle]
      light.phaseOffset = s.phaseOffset || 0
      light.isManual = Boolean(s.isManual)
      light.manualState = s.manualState ?? null
      applied++
    }
    return applied
  }

  // Background traffic: vehicles drive along real road segments and queue at reds.
  _spawnVehicles() {
    const g = this.graph
    const out = []
    while (out.length < VEHICLE_COUNT) {
      const from = Math.floor(Math.random() * g.nodes.length)
      const edges = g.getNeighbors(from)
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
      const next = v.progress + (dtSeconds * v.pace) / Math.max(edge.time, 0.5)
      if (signal && v.progress <= stopAt && next > stopAt && this.stateOf(signal, simTime) !== 'green') {
        v.progress = stopAt
        v.waiting = true
        continue
      }
      v.waiting = false
      v.progress = next
      if (v.progress >= 1) {
        const options = g.getNeighbors(edge.to)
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
